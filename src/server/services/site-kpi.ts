import { isSimPeriod } from "@/lib/demo";
/**
 * KPI tập thể Cụm công trình — cấu hình theo đợt (mẫu KPI + phân công) và tạo phiếu khi mở đợt.
 * Phiếu cụm lưu ở bảng riêng (SiteKpiSheet) nên không ảnh hưởng hồ sơ cá nhân / phiếu phòng ban.
 */
import { randomUUID } from "crypto";
import { PeriodStatus, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { siteKpiConfigSchema } from "@/server/kpi/site-kpi";
import { BY_ROLE } from "@/lib/levels";
import type { Issue } from "@/server/services/periods";
import { applySiteTemplate, contentMode } from "@/server/services/period-content";

export const siteKpiSetupSchema = z.object({ templateId: z.string().nullable() });
export type SiteKpiSetup = z.infer<typeof siteKpiSetupSchema>;

export async function listSiteKpiTemplates() {
  return prisma.siteKpiTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true } });
}

/** Chọn mẫu KPI cụm cho đợt đang cấu hình (phân công tự động theo đại diện cụm khi mở đợt) */
export async function saveSiteKpiSetup(admin: Actor, periodId: string, input: SiteKpiSetup) {
  assertAdmin(admin);
  const data = siteKpiSetupSchema.parse(input);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  const mode = contentMode(p, "mẫu KPI cụm");
  if (data.templateId && !(await prisma.siteKpiTemplate.findUnique({ where: { id: data.templateId } }))) throw invalid("Mẫu KPI cụm không tồn tại");
  await prisma.$transaction(async (tx) => {
    if (mode === "paused") await applySiteTemplate(tx, p, data.templateId);
    await tx.period.update({ where: { id: periodId }, data: { siteKpiTemplateId: data.templateId, version: { increment: 1 } } });
    await audit({ actorId: admin.id, action: "period.site_kpi_saved", entityType: "Period", entityId: periodId, before: { templateId: p.siteKpiTemplateId }, after: { templateId: data.templateId, paused: mode === "paused" } }, tx);
  }, { timeout: 120_000 });
}

/** Kiểm tra cấu hình KPI cụm trước khi mở đợt (gộp vào validatePeriod) */
/** Quy trình mới: chưa phân công tay → tự lấy theo đại diện cụm (người lập) · BKS cấp 2 (kiểm tra) · Lãnh đạo cấp 3 (chốt) của đợt */
export async function autoSiteAssignments(db: Pick<Tx, "unitRep" | "site">, p: { isDemo?: boolean; code?: string }) {
  const demo = isSimPeriod({ isDemo: !!p.isDemo, code: p.code ?? "" });
  const sites = await db.site.findMany({ where: { active: true, isDemo: demo, clusterKpi: true }, orderBy: { code: "asc" } }); // cụm chỉ đánh giá cá nhân: không có phiếu KPI cụm
  const reps = await db.unitRep.findMany({ where: { unit: "SITE", unitId: { in: sites.map((s) => s.id) } }, orderBy: { id: "asc" } });
  const rows: { siteId: string; preparerId: string; checkerId: string; finalizerId: string }[] = [];
  const noRep: string[] = [];
  for (const s of sites) {
    const r = reps.find((x) => x.unitId === s.id);
    // Cấp 2 / Cấp 3 theo vai trò (Ban Kiểm soát / Ban Lãnh đạo)
    if (r) rows.push({ siteId: s.id, preparerId: r.userId, checkerId: BY_ROLE, finalizerId: BY_ROLE });
    else noRep.push(`${s.code} – ${s.name}`);
  }
  return { rows, noRep };
}

export async function validateSiteKpi(p: { siteKpiTemplateId: string | null; id: string; isDemo?: boolean; code?: string }): Promise<Issue[]> {
  if (!p.siteKpiTemplateId) return [];
  const issues: Issue[] = [];
  const tpl = await prisma.siteKpiTemplate.findUnique({ where: { id: p.siteKpiTemplateId } });
  if (!tpl) return [{ severity: "error", message: "Mẫu KPI cụm không tồn tại" }];
  const cfg = siteKpiConfigSchema.safeParse(tpl.config);
  if (!cfg.success) issues.push({ severity: "error", message: `Mẫu KPI cụm "${tpl.name}" chưa hợp lệ: ${cfg.error.issues[0]?.message}` });
  const auto = await autoSiteAssignments(prisma, p);
  if (!auto.rows.length) issues.push({ severity: "error", message: "KPI cụm: chưa cụm nào có đại diện — chọn đại diện ở Tổ chức → Cụm công trình" });
  if (auto.noRep.length) issues.push({ severity: "warning", message: `KPI cụm: ${auto.noRep.length} cụm chưa có đại diện nên chưa có phiếu`, ref: auto.noRep.join("; ") });
  // Đại diện cụm phải còn hoạt động (cụm đã lọc theo đang hoạt động + đúng loại dữ liệu của đợt)
  const reps = await prisma.user.findMany({ where: { id: { in: auto.rows.map((a) => a.preparerId) } }, select: { id: true, fullName: true, active: true } });
  const off = reps.filter((u) => !u.active);
  if (off.length) issues.push({ severity: "error", message: "KPI cụm: đại diện cụm đã bị khoá — chọn đại diện khác ở Tổ chức", ref: off.map((u) => u.fullName).join("; ") });
  return issues;
}

/** Tạo phiếu KPI cho từng cụm khi mở đợt (trong cùng giao dịch mở đợt); chụp lại cấu hình mẫu */
export async function createSiteKpiSheets(tx: Tx, p: { id: string; siteKpiTemplateId: string | null; isDemo?: boolean; code?: string }) {
  if (!p.siteKpiTemplateId) return 0;
  const tpl = await tx.siteKpiTemplate.findUniqueOrThrow({ where: { id: p.siteKpiTemplateId } });
  const config = siteKpiConfigSchema.parse(tpl.config);
  // Tự phân công theo đại diện cụm (cấp 2, cấp 3 theo vai trò)
  await tx.siteKpiAssignment.deleteMany({ where: { periodId: p.id } });
  const asg = (await autoSiteAssignments(tx, p)).rows;
  if (asg.length) await tx.siteKpiAssignment.createMany({ data: asg.map((a) => ({ ...a, periodId: p.id })) });
  const sites = await tx.site.findMany({ where: { id: { in: asg.map((a) => a.siteId) } }, include: { location: true } });
  const rows: Prisma.SiteKpiSheetCreateManyInput[] = asg.map((a) => {
    const s = sites.find((x) => x.id === a.siteId)!;
    return {
      id: randomUUID(), periodId: p.id, siteId: a.siteId, config, preparerId: a.preparerId, checkerId: a.checkerId, finalizerId: a.finalizerId,
      snapshot: { code: s.code, name: s.name, location: s.location.name, template: { code: tpl.code, name: tpl.name } },
    };
  });
  if (rows.length) await tx.siteKpiSheet.createMany({ data: rows });
  return rows.length;
}
