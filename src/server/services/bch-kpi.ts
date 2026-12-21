/**
 * KPI cá nhân theo chức danh (33 bộ, mẫu B4) — chọn mẫu cho đợt; phiếu tạo khi đại diện cụm đề xuất người (proposals.ts).
 *  - Chức danh KPI lấy theo Chức vụ (ánh xạ 1 lần: Position.bchTitleNo); cụm theo nơi làm việc (Site).
 */
import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { isSimPeriod } from "@/lib/demo";
import { fold } from "@/lib/text";
import { BY_ROLE } from "@/lib/levels";
import { bchConfigSchema, type BchConfig } from "@/server/kpi/bch-kpi";
import type { Issue } from "@/server/services/periods";
import { applyBchTemplate, contentMode } from "@/server/services/period-content";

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
  const mode = contentMode(p, "mẫu KPI cá nhân");
  if (data.templateId && !(await prisma.bchKpiTemplate.findUnique({ where: { id: data.templateId } }))) throw invalid("Mẫu KPI chức danh không tồn tại");
  await prisma.$transaction(async (tx) => {
    if (mode === "paused") await applyBchTemplate(tx, p, data.templateId);
    await tx.period.update({ where: { id: periodId }, data: { bchKpiTemplateId: data.templateId, version: { increment: 1 } } });
    await audit({ actorId: admin.id, action: "period.bch_kpi_saved", entityType: "Period", entityId: periodId, before: { templateId: p.bchKpiTemplateId }, after: { templateId: data.templateId, paused: mode === "paused" } }, tx);
  }, { timeout: 120_000 });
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

/** 1 phần phiếu: cụm · trọng số (null = 1 phiếu duy nhất) · người chấm Cấp 1 (người lập + người được phân công chấm phần này) */
export type BchPart = { siteId: string | null; weight: number | null; assessorId: string; assessorIds?: string[] };

/**
 * Tạo phiếu KPI chức danh cho 1 người (khi đại diện đề xuất). Kiêm nhiệm nhiều cụm → mỗi cụm 1 phiếu (phần) có trọng số;
 * chụp cấu hình chức danh + thông tin người + công trình của phần. Cấp 2 / Cấp 3 theo vai trò.
 */
export async function createBchSheets(tx: Tx, p: { id: string; bchKpiTemplateId: string | null }, userId: string, titleNo: number, parts: BchPart[]) {
  if (!p.bchKpiTemplateId || !parts.length) return [];
  const tpl = await tx.bchKpiTemplate.findUniqueOrThrow({ where: { id: p.bchKpiTemplateId } });
  const cfg = parseBchConfig(tpl.config);
  const t = cfg.titles.find((x) => x.no === titleNo);
  if (!t) throw invalid(`Chức danh số ${titleNo} không có trong mẫu KPI`);
  const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, include: { department: true, position: true, grade: true, location: true, projects: { orderBy: { order: "asc" } } } });
  const sites = await tx.site.findMany({ where: { id: { in: parts.map((a) => a.siteId).filter((x): x is string => !!x) } }, include: { location: true } });
  const rows: Prisma.BchKpiSheetCreateManyInput[] = parts.map((a) => {
    const s = a.siteId ? sites.find((x) => x.id === a.siteId) : null;
    return {
      id: randomUUID(), periodId: p.id, userId, titleNo, siteId: a.siteId, weight: a.weight, assessorId: a.assessorId, assessorIds: [...new Set([a.assessorId, ...(a.assessorIds ?? [])])], reviewerId: BY_ROLE, approverId: BY_ROLE,
      config: { grading: cfg.grading, fallback: cfg.fallback, dkkcCap: cfg.dkkcCap, dkkc: cfg.dkkc, ...(cfg.formula ? { formula: cfg.formula } : {}), title: t } as unknown as Prisma.InputJsonValue,
      snapshot: {
        code: u.code, fullName: u.fullName, position: u.titleText || u.position.name, grade: u.grade.code, department: u.department.name, location: u.location.name,
        site: s ? { code: s.code, name: s.name, location: s.location.name } : null,
        projects: u.projects.filter((x) => !a.siteId || x.siteId === a.siteId).map((x) => ({ code: x.code, name: x.name })), title: { no: t.no, name: t.name, section: t.section, grade: t.grade },
        template: { code: tpl.code, name: tpl.name },
      },
    };
  });
  await tx.bchKpiSheet.createMany({ data: rows });
  return rows.map((r) => r.id as string);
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

/** Bảng "Trọng số 4 nhóm tiêu chí = Điểm tối đa" theo chức danh — lấy từ mẫu KPI của đợt thật gần nhất (không có: mẫu mặc định) */
export async function bchWeightTable() {
  const p = await prisma.period.findFirst({ where: { isDemo: false, bchKpiTemplateId: { not: null } }, orderBy: { startDate: "desc" }, select: { bchKpiTemplate: { select: { code: true, name: true, config: true } } } });
  const tpl = p?.bchKpiTemplate ?? (await prisma.bchKpiTemplate.findFirst({ where: { isDefault: true }, select: { code: true, name: true, config: true } }));
  if (!tpl) return null;
  const cfg = bchConfigSchema.safeParse(tpl.config);
  if (!cfg.success) return null;
  const sections: { name: string; rows: { no: number; name: string; grade: string; w: [number, number, number, number]; total: number }[] }[] = [];
  for (const t of cfg.data.titles) {
    const g = (c: string) => Math.round(t.criteria.filter((x) => x.group === c).reduce((a, x) => a + x.weight, 0) * 100) / 100;
    const w: [number, number, number, number] = [g("I"), g("II"), g("III"), g("IV")];
    let s = sections.find((x) => x.name === t.section);
    if (!s) sections.push((s = { name: t.section, rows: [] }));
    s.rows.push({ no: t.no, name: t.name, grade: t.grade, w, total: Math.round(w.reduce((a, x) => a + x, 0) * 100) / 100 });
  }
  return { template: { code: tpl.code, name: tpl.name }, sections };
}
