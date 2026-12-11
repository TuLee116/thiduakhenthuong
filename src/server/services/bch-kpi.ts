/**
 * KPI cá nhân theo chức danh (33 bộ, mẫu B4) — chọn mẫu cho đợt; phiếu tạo khi đại diện cụm đề xuất người (proposals.ts).
 *  - Chức danh KPI lấy theo Chức vụ (ánh xạ 1 lần: Position.bchTitleNo); cụm theo nơi làm việc (Site).
 */
import { randomUUID } from "crypto";
import { PeriodStatus, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { isSimPeriod } from "@/lib/demo";
import { fold } from "@/lib/text";
import { bchConfigSchema, type BchConfig } from "@/server/kpi/bch-kpi";
import type { Issue } from "@/server/services/periods";
import { evaluatorsOf } from "./assignments";

export const bchSetupSchema = z.object({ templateId: z.string().nullable() });
export type BchSetup = z.infer<typeof bchSetupSchema>;

export async function listBchTemplates() {
  return prisma.bchKpiTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true, config: true } });
}
export const parseBchConfig = (v: unknown) => bchConfigSchema.parse(v);

/** Ánh xạ Chức vụ → chức danh KPI chức danh (dùng chung mọi đợt) */
export async function savePositionTitles(admin: Actor, rows: { positionId: string; titleNo: number | null }[]) {
  assertAdmin(admin);
  await prisma.$transaction(rows.map((r) => prisma.position.update({ where: { id: r.positionId }, data: { bchTitleNo: r.titleNo } })));
  await audit({ actorId: admin.id, action: "bch.titles_mapped", entityType: "Position", entityId: null, after: { rows: rows.length } });
}

/** Gợi ý ánh xạ theo tên: chức vụ trùng tên chức danh (không dấu, không phân biệt hoa thường) */
export function suggestTitleNo(cfg: BchConfig, positionName: string): number | null {
  const n = fold(positionName).replace(/\s*\(.*\)\s*/g, " ").trim();
  const exact = cfg.titles.find((t) => fold(t.name) === fold(positionName) || fold(t.name).replace(/\s*\(.*\)\s*/g, " ").trim() === n);
  return exact?.no ?? null;
}

/** Chọn mẫu KPI chức danh cho đợt đang cấu hình */
export async function saveBchSetup(admin: Actor, periodId: string, input: BchSetup) {
  assertAdmin(admin);
  const data = bchSetupSchema.parse(input);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt đã mở: không đổi được mẫu KPI chức danh");
  if (data.templateId && !(await prisma.bchKpiTemplate.findUnique({ where: { id: data.templateId } }))) throw invalid("Mẫu KPI chức danh không tồn tại");
  await prisma.period.update({ where: { id: periodId }, data: { bchKpiTemplateId: data.templateId, version: { increment: 1 } } });
  await audit({ actorId: admin.id, action: "period.bch_kpi_saved", entityType: "Period", entityId: periodId, after: { templateId: data.templateId } });
}

/** Kiểm tra mẫu KPI chức danh trước khi mở đợt; cảnh báo chức danh chưa gắn chức vụ (đại diện không đề xuất được người đó) */
export async function validateBch(p: { bchKpiTemplateId: string | null; isDemo: boolean; code: string }): Promise<Issue[]> {
  if (!p.bchKpiTemplateId) return [];
  const tpl = await prisma.bchKpiTemplate.findUnique({ where: { id: p.bchKpiTemplateId } });
  if (!tpl) return [{ severity: "error", message: "Mẫu KPI chức danh không tồn tại" }];
  const cfg = bchConfigSchema.safeParse(tpl.config);
  if (!cfg.success) return [{ severity: "error", message: `Mẫu KPI chức danh chưa hợp lệ: ${cfg.error.issues[0]?.message}` }];
  const mapped = new Set((await prisma.position.findMany({ where: { active: true, isDemo: isSimPeriod(p), bchTitleNo: { not: null } }, select: { bchTitleNo: true } })).map((x) => x.bchTitleNo));
  const missing = cfg.data.titles.filter((t) => !mapped.has(t.no));
  return missing.length ? [{ severity: "warning", message: `KPI chức danh: ${missing.length} chức danh chưa gắn chức vụ — người giữ các chức vụ đó chưa đề xuất được (Hệ quy chiếu → Gắn chức vụ)`, ref: missing.map((t) => `${t.no}. ${t.name}`).join("; ") }] : [];
}

/** Tạo phiếu KPI chức danh khi mở đợt (trong giao dịch mở đợt); chụp cấu hình chức danh + thông tin người */
export async function createBchSheets(tx: Tx, p: { id: string; bchKpiTemplateId: string | null }, onlyUserIds?: string[]) {
  if (!p.bchKpiTemplateId) return 0;
  const tpl = await tx.bchKpiTemplate.findUniqueOrThrow({ where: { id: p.bchKpiTemplateId } });
  const cfg = parseBchConfig(tpl.config);
  const asg = await tx.bchKpiAssignment.findMany({ where: { periodId: p.id, ...(onlyUserIds ? { userId: { in: onlyUserIds } } : {}) } });
  const users = await tx.user.findMany({ where: { id: { in: asg.map((a) => a.userId) } }, include: { department: true, position: true, grade: true, location: true, site: true, projects: { orderBy: { order: "asc" } } } });
  const sites = await tx.site.findMany({ where: { id: { in: asg.map((a) => a.siteId).filter((x): x is string => !!x) } }, include: { location: true } });
  const assigned = await evaluatorsOf(asg.map((a) => a.userId), tx); // người chấm theo phân công (kiêm nhiệm: chấm chung)
  const rows: Prisma.BchKpiSheetCreateManyInput[] = asg.map((a) => {
    const u = users.find((x) => x.id === a.userId)!;
    const t = cfg.titles.find((x) => x.no === a.titleNo)!;
    const s = a.siteId ? sites.find((x) => x.id === a.siteId) : null;
    return {
      id: randomUUID(), periodId: p.id, userId: a.userId, titleNo: a.titleNo, siteId: a.siteId, assessorId: a.assessorId, assessorIds: [...new Set([a.assessorId, ...(assigned.get(a.userId) ?? [])])], reviewerId: a.reviewerId, approverId: a.approverId,
      config: { grading: cfg.grading, fallback: cfg.fallback, dkkcCap: cfg.dkkcCap, dkkc: cfg.dkkc, title: t } as unknown as Prisma.InputJsonValue,
      snapshot: {
        code: u.code, fullName: u.fullName, position: u.position.name, grade: u.grade.code, department: u.department.name, location: u.location.name,
        site: s ? { code: s.code, name: s.name, location: s.location.name } : null,
        projects: u.projects.filter((x) => !a.siteId || x.siteId === a.siteId).map((x) => ({ code: x.code, name: x.name })), title: { no: t.no, name: t.name, section: t.section, grade: t.grade },
        template: { code: tpl.code, name: tpl.name },
      },
    };
  });
  for (let i = 0; i < rows.length; i += 500) await tx.bchKpiSheet.createMany({ data: rows.slice(i, i + 500) });
  return rows.length;
}

/**
 * Gắn chức vụ cho 33 chức danh KPI (mỗi chức danh = 1 bộ KPI riêng):
 *  - auto: chức vụ chưa gắn, trùng tên chức danh → gắn.
 *  - create: chức danh chưa có chức vụ nào → tạo chức vụ cùng tên (cấp mặc định theo cấp của chức danh) và gắn.
 */
export async function bindTitlesToPositions(admin: Actor, templateId: string, mode: "auto" | "create") {
  assertAdmin(admin);
  const tpl = await prisma.bchKpiTemplate.findUnique({ where: { id: templateId } });
  if (!tpl) throw notFound();
  const cfg = parseBchConfig(tpl.config);
  const positions = await prisma.position.findMany({ where: { isDemo: false } });
  let auto = 0, created = 0;
  const skipped: string[] = [];
  await prisma.$transaction(async (tx) => {
    for (const p of positions) {
      if (p.bchTitleNo || !p.active) continue;
      const no = suggestTitleNo(cfg, p.name);
      if (no) { await tx.position.update({ where: { id: p.id }, data: { bchTitleNo: no } }); p.bchTitleNo = no; auto++; }
    }
    if (mode === "create") {
      const grades = await tx.grade.findMany({ where: { isDemo: false } });
      const codes = new Set((await tx.position.findMany({ select: { code: true } })).map((x) => x.code));
      for (const t of cfg.titles) {
        if (positions.some((p) => p.active && p.bchTitleNo === t.no)) continue;
        // Đã có chức vụ cùng tên (kể cả khác hoa/thường, dấu) → KHÔNG tạo trùng: gắn nếu đang trống, không thì bỏ qua
        const same = positions.find((p) => fold(p.name) === fold(t.name));
        if (same) {
          if (!same.bchTitleNo) { await tx.position.update({ where: { id: same.id }, data: { bchTitleNo: t.no, active: true } }); same.bchTitleNo = t.no; auto++; }
          else skipped.push(`${t.no}. ${t.name} (chức vụ “${same.name}” đang gắn chức danh ${same.bchTitleNo})`);
          continue;
        }
        let code = `CD${String(t.no).padStart(2, "0")}`;
        for (let i = 2; codes.has(code); i++) code = `CD${String(t.no).padStart(2, "0")}-${i}`;
        codes.add(code);
        await tx.position.create({ data: { code, name: t.name, bchTitleNo: t.no, defaultGradeId: grades.find((g) => g.code.toUpperCase() === t.grade.toUpperCase())?.id ?? null } });
        created++;
      }
    }
  });
  await audit({ actorId: admin.id, action: "bch.titles_bound", entityType: "BchKpiTemplate", entityId: templateId, after: { mode, auto, created, skipped } });
  return { auto, created, skipped };
}
