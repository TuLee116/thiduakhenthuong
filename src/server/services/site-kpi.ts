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
import type { Issue } from "@/server/services/periods";

export const siteKpiSetupSchema = z.object({
  templateId: z.string().nullable(),
  assignments: z.array(z.object({
    siteId: z.string().min(1),
    preparerId: z.string().min(1, "Chọn người lập (GĐDA/GĐĐH)"),
    checkerId: z.string().min(1, "Chọn người kiểm tra (BKS)"),
    finalizerId: z.string().min(1, "Chọn người chốt (BLĐ)"),
  })).max(500),
});
export type SiteKpiSetup = z.infer<typeof siteKpiSetupSchema>;

export async function listSiteKpiTemplates() {
  return prisma.siteKpiTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true } });
}

/** Lưu mẫu KPI cụm + phân công theo cụm cho đợt đang cấu hình */
export async function saveSiteKpiSetup(admin: Actor, periodId: string, input: SiteKpiSetup) {
  assertAdmin(admin);
  const data = siteKpiSetupSchema.parse(input);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt đã mở: không đổi được cấu hình KPI cụm");
  if (data.templateId && !(await prisma.siteKpiTemplate.findUnique({ where: { id: data.templateId } }))) throw invalid("Mẫu KPI cụm không tồn tại");
  const siteIds = data.assignments.map((a) => a.siteId);
  if (new Set(siteIds).size !== siteIds.length) throw invalid("Một cụm được phân công 2 lần");
  if (siteIds.length) {
    const found = await prisma.site.count({ where: { id: { in: siteIds } } });
    if (found !== siteIds.length) throw invalid("Có cụm công trình không tồn tại");
  }
  const rows = data.templateId ? data.assignments : [];
  await prisma.$transaction([
    prisma.period.update({ where: { id: periodId }, data: { siteKpiTemplateId: data.templateId, version: { increment: 1 } } }),
    prisma.siteKpiAssignment.deleteMany({ where: { periodId } }),
    prisma.siteKpiAssignment.createMany({ data: rows.map((r) => ({ ...r, periodId })) }),
  ]);
  await audit({ actorId: admin.id, action: "period.site_kpi_saved", entityType: "Period", entityId: periodId, after: { templateId: data.templateId, sites: rows.length } });
}

/** Kiểm tra cấu hình KPI cụm trước khi mở đợt (gộp vào validatePeriod) */
/** Quy trình mới: chưa phân công tay → tự lấy theo đại diện cụm (người lập) · BKS cấp 2 (kiểm tra) · Lãnh đạo cấp 3 (chốt) của đợt */
export async function autoSiteAssignments(db: Pick<Tx, "unitRep" | "site">, p: { isDemo?: boolean; code?: string; bchReviewerId?: string | null; bchApproverId?: string | null }) {
  if (!p.bchReviewerId || !p.bchApproverId) return { rows: [], noRep: [] as string[] };
  const demo = isSimPeriod({ isDemo: !!p.isDemo, code: p.code ?? "" });
  const sites = await db.site.findMany({ where: { active: true, isDemo: demo }, orderBy: { code: "asc" } });
  const reps = await db.unitRep.findMany({ where: { unit: "SITE", unitId: { in: sites.map((s) => s.id) } }, orderBy: { id: "asc" } });
  const rows: { siteId: string; preparerId: string; checkerId: string; finalizerId: string }[] = [];
  const noRep: string[] = [];
  for (const s of sites) {
    const r = reps.find((x) => x.unitId === s.id && x.userId !== p.bchReviewerId && x.userId !== p.bchApproverId);
    if (r) rows.push({ siteId: s.id, preparerId: r.userId, checkerId: p.bchReviewerId, finalizerId: p.bchApproverId });
    else noRep.push(`${s.code} – ${s.name}`);
  }
  return { rows, noRep };
}

export async function validateSiteKpi(p: { siteKpiTemplateId: string | null; id: string; isDemo?: boolean; code?: string; bchReviewerId?: string | null; bchApproverId?: string | null }): Promise<Issue[]> {
  if (!p.siteKpiTemplateId) return [];
  const issues: Issue[] = [];
  const tpl = await prisma.siteKpiTemplate.findUnique({ where: { id: p.siteKpiTemplateId } });
  if (!tpl) return [{ severity: "error", message: "Mẫu KPI cụm không tồn tại" }];
  const cfg = siteKpiConfigSchema.safeParse(tpl.config);
  if (!cfg.success) issues.push({ severity: "error", message: `Mẫu KPI cụm "${tpl.name}" chưa hợp lệ: ${cfg.error.issues[0]?.message}` });
  let asg: { siteId: string; preparerId: string; checkerId: string; finalizerId: string }[] = await prisma.siteKpiAssignment.findMany({ where: { periodId: p.id } });
  if (!asg.length) {
    const auto = await autoSiteAssignments(prisma, p);
    if (!p.bchReviewerId || !p.bchApproverId) issues.push({ severity: "error", message: "KPI cụm: chọn BKS (cấp 2) và Lãnh đạo (cấp 3) của đợt để tự phân công theo đại diện cụm, hoặc phân công tay ở bước Tuyến duyệt" });
    else if (!auto.rows.length) issues.push({ severity: "error", message: "KPI cụm: chưa cụm nào có đại diện — chọn đại diện ở Tổ chức → Cụm công trình" });
    if (auto.noRep.length) issues.push({ severity: "warning", message: `KPI cụm: ${auto.noRep.length} cụm chưa có đại diện nên chưa có phiếu: ${auto.noRep.join("; ")}` });
    asg = auto.rows;
  }
  const sites = await prisma.site.findMany({ where: { id: { in: asg.map((a) => a.siteId) } }, select: { id: true, code: true, name: true, active: true, isDemo: true } });
  const users = new Map((await prisma.user.findMany({ where: { id: { in: asg.flatMap((a) => [a.preparerId, a.checkerId, a.finalizerId]) } }, select: { id: true, active: true, isDemo: true } })).map((u) => [u.id, u]));
  // Không trộn dữ liệu mô phỏng với dữ liệu thật
  const demo = isSimPeriod({ isDemo: !!p.isDemo, code: p.code ?? "" });
  if (sites.some((x) => x.isDemo !== demo) || [...users.values()].some((u) => u.isDemo !== demo))
    issues.push({ severity: "error", message: `KPI cụm: có cụm / người phụ trách không thuộc dữ liệu ${demo ? "mô phỏng" : "thật"} của đợt` });
  for (const a of asg) {
    const s = sites.find((x) => x.id === a.siteId);
    const ref = s ? `Cụm ${s.code} – ${s.name}` : "Cụm (đã xoá)";
    if (!s || !s.active) issues.push({ severity: "error", message: "KPI cụm: cụm công trình không còn hoạt động", ref });
    for (const [uid, what] of [[a.preparerId, "Người lập (GĐDA/GĐĐH)"], [a.checkerId, "Người kiểm tra (BKS)"], [a.finalizerId, "Người chốt (BLĐ)"]] as const) {
      if (!users.get(uid)?.active) issues.push({ severity: "error", message: `KPI cụm: ${what} không tồn tại hoặc đã bị khoá`, ref });
    }
    if (a.preparerId === a.checkerId || a.preparerId === a.finalizerId) issues.push({ severity: "error", message: "KPI cụm: xung đột quyền — người lập đồng thời kiểm tra/chốt", ref });
    if (a.checkerId === a.finalizerId) issues.push({ severity: "warning", message: "KPI cụm: người kiểm tra (BKS) đồng thời là người chốt (BLĐ)", ref });
  }
  return issues;
}

/** Tạo phiếu KPI cho từng cụm khi mở đợt (trong cùng giao dịch mở đợt); chụp lại cấu hình mẫu */
export async function createSiteKpiSheets(tx: Tx, p: { id: string; siteKpiTemplateId: string | null; isDemo?: boolean; code?: string; bchReviewerId?: string | null; bchApproverId?: string | null }) {
  if (!p.siteKpiTemplateId) return 0;
  const tpl = await tx.siteKpiTemplate.findUniqueOrThrow({ where: { id: p.siteKpiTemplateId } });
  const config = siteKpiConfigSchema.parse(tpl.config);
  let asg: { siteId: string; preparerId: string; checkerId: string; finalizerId: string }[] = await tx.siteKpiAssignment.findMany({ where: { periodId: p.id } });
  if (!asg.length) {
    asg = (await autoSiteAssignments(tx, p)).rows; // tự phân công theo đại diện cụm
    if (asg.length) await tx.siteKpiAssignment.createMany({ data: asg.map((a) => ({ ...a, periodId: p.id })) });
  }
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
