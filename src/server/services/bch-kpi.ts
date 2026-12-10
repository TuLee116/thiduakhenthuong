/**
 * KPI cá nhân Ban chỉ huy công trường (33 chức danh) — cấu hình theo đợt và tạo phiếu khi mở đợt.
 *  - Chức danh KPI lấy theo Chức vụ (ánh xạ 1 lần: Position.bchTitleNo); cụm theo nơi làm việc (Site).
 *  - Người đánh giá cấp 1 gợi ý theo quy chế của chức danh (ưu tiên cùng cụm → cùng khu vực → duy nhất), sửa được.
 *  - Người có phiếu KPI BCH KHÔNG làm hồ sơ cá nhân thường của đợt (thay thế).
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
import { bchConfigSchema, type BchConfig, type BchTitle } from "@/server/kpi/bch-kpi";
import type { Issue } from "@/server/services/periods";

export const bchSetupSchema = z.object({
  templateId: z.string().nullable(),
  /** Mặc định của đợt: BKS (cấp 2) và Lãnh đạo xác nhận (cấp 3) — dùng cho phiếu đại diện cụm tự đề xuất */
  reviewerId: z.string().nullable().optional(),
  approverId: z.string().nullable().optional(),
  assignments: z.array(z.object({
    userId: z.string().min(1),
    titleNo: z.number().int().min(1),
    siteId: z.string().nullable(),
    assessorId: z.string().min(1, "Chọn người đánh giá cấp 1"),
    reviewerId: z.string().min(1, "Chọn người BKS duyệt"),
    approverId: z.string().nullable().optional(),
  })).max(3000),
});
export type BchSetup = z.infer<typeof bchSetupSchema>;

export async function listBchTemplates() {
  return prisma.bchKpiTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true, config: true } });
}
export const parseBchConfig = (v: unknown) => bchConfigSchema.parse(v);

/** Ánh xạ Chức vụ → chức danh KPI BCH (dùng chung mọi đợt) */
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

/** Tách mô tả người đánh giá cấp 1 thành [chức danh chính, chức danh thay thế khi BCH không có] */
function assessorTitles(cfg: BchConfig, t: BchTitle): number[][] {
  const text = t.assessor ?? "";
  const main = text.split("(")[0].trim();
  const alt = /không có[^:]*:\s*([^)]+)\)/i.exec(text)?.[1]?.trim();
  const find = (phrase: string) => cfg.titles.filter((x) => fold(x.name).startsWith(fold(phrase))).map((x) => x.no);
  return [find(main), ...(alt ? [find(alt)] : [])].filter((x) => x.length);
}

type Cand = { id: string; titleNo: number; siteId: string | null; locationId: string };
/** Người đánh giá cấp 1 gợi ý: theo thứ tự chức danh quy định; cùng cụm → cùng khu vực → duy nhất toàn công ty */
export function pickAssessor(cfg: BchConfig, me: Cand, all: Cand[]): string | null {
  const t = cfg.titles.find((x) => x.no === me.titleNo);
  if (!t) return null;
  for (const nos of assessorTitles(cfg, t)) {
    for (const no of nos) {
      const pool = all.filter((u) => u.titleNo === no && u.id !== me.id);
      const bySite = me.siteId ? pool.filter((u) => u.siteId === me.siteId) : [];
      if (bySite.length === 1) return bySite[0].id;
      const byLoc = pool.filter((u) => u.locationId === me.locationId);
      if (bySite.length === 0 && byLoc.length === 1) return byLoc[0].id;
      if (bySite.length === 0 && byLoc.length === 0 && pool.length === 1) return pool[0].id;
    }
  }
  return null;
}

/** Danh sách gợi ý phân công cho đợt (chưa lưu): người có chức vụ đã ánh xạ, đang hoạt động, cùng loại dữ liệu với đợt */
export async function suggestBchAssignments(admin: Actor, periodId: string, opts: { templateId: string; reviewerId?: string | null }) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  const tpl = await prisma.bchKpiTemplate.findUnique({ where: { id: opts.templateId } });
  if (!tpl) throw invalid("Mẫu KPI BCH không tồn tại");
  const cfg = parseBchConfig(tpl.config);
  const users = await prisma.user.findMany({
    where: { active: true, isDemo: isSimPeriod(p), position: { bchTitleNo: { not: null } } },
    select: { id: true, code: true, email: true, fullName: true, siteId: true, locationId: true, position: { select: { bchTitleNo: true, name: true } } },
    orderBy: [{ position: { bchTitleNo: "asc" } }, { fullName: "asc" }],
  });
  const cands: Cand[] = users.filter((u) => cfg.titles.some((t) => t.no === u.position.bchTitleNo)).map((u) => ({ id: u.id, titleNo: u.position.bchTitleNo!, siteId: u.siteId, locationId: u.locationId }));
  const rows = cands.map((c) => ({ userId: c.id, titleNo: c.titleNo, siteId: c.siteId, assessorId: pickAssessor(cfg, c, cands) ?? "", reviewerId: opts.reviewerId ?? "" }));
  const labels = await userLabels([...rows.flatMap((r) => [r.userId, r.assessorId, r.reviewerId])].filter(Boolean));
  return { rows, labels };
}

/** Nhãn hiển thị người dùng: "Họ tên (ID)" */
export async function userLabels(ids: string[]) {
  const us = await prisma.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, code: true, email: true, fullName: true } });
  return Object.fromEntries(us.map((u) => [u.id, `${u.fullName} (${u.email ? u.email.split("@")[0] : u.code})`]));
}

/** Lưu mẫu + phân công cho đợt đang cấu hình */
export async function saveBchSetup(admin: Actor, periodId: string, input: BchSetup) {
  assertAdmin(admin);
  const data = bchSetupSchema.parse(input);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt đã mở: không đổi được cấu hình KPI BCH");
  if (data.templateId && !(await prisma.bchKpiTemplate.findUnique({ where: { id: data.templateId } }))) throw invalid("Mẫu KPI BCH không tồn tại");
  const ids = data.assignments.map((a) => a.userId);
  if (new Set(ids).size !== ids.length) throw invalid("Một người được phân công 2 lần");
  const rows = (data.templateId ? data.assignments : []).map((r) => ({ ...r, approverId: r.approverId ?? data.approverId ?? null }));
  for (const uid of [data.reviewerId, data.approverId].filter((x): x is string => !!x))
    if (!(await prisma.user.findFirst({ where: { id: uid, active: true } }))) throw invalid("Người duyệt (BKS / Lãnh đạo) không tồn tại hoặc đang khóa");
  if (data.reviewerId && data.reviewerId === data.approverId) throw invalid("BKS (cấp 2) và Lãnh đạo (cấp 3) phải là 2 người khác nhau");
  await prisma.$transaction([
    prisma.period.update({ where: { id: periodId }, data: { bchKpiTemplateId: data.templateId, ...(data.reviewerId !== undefined ? { bchReviewerId: data.reviewerId } : {}), ...(data.approverId !== undefined ? { bchApproverId: data.approverId } : {}), version: { increment: 1 } } }),
    // người duyệt mặc định được đăng nhập
    prisma.user.updateMany({ where: { id: { in: [data.reviewerId, data.approverId, ...rows.flatMap((r) => [r.assessorId, r.reviewerId, r.approverId])].filter((x): x is string => !!x) } }, data: { evaluator: true } }),
    prisma.bchKpiAssignment.deleteMany({ where: { periodId } }),
    prisma.bchKpiAssignment.createMany({ data: rows.map((r) => ({ ...r, periodId })) }),
  ]);
  await audit({ actorId: admin.id, action: "period.bch_kpi_saved", entityType: "Period", entityId: periodId, after: { templateId: data.templateId, people: rows.length } });
}

/** Người có phiếu KPI BCH trong đợt (loại khỏi hồ sơ cá nhân thường) */
export async function bchUserIds(p: { id: string; bchKpiTemplateId: string | null }) {
  if (!p.bchKpiTemplateId) return new Set<string>();
  return new Set((await prisma.bchKpiAssignment.findMany({ where: { periodId: p.id }, select: { userId: true } })).map((a) => a.userId));
}

export async function validateBch(p: { id: string; bchKpiTemplateId: string | null; bchReviewerId?: string | null; isDemo: boolean; code: string }): Promise<Issue[]> {
  if (!p.bchKpiTemplateId) return [];
  const issues: Issue[] = [];
  const tpl = await prisma.bchKpiTemplate.findUnique({ where: { id: p.bchKpiTemplateId } });
  if (!tpl) return [{ severity: "error", message: "Mẫu KPI BCH không tồn tại" }];
  const cfg = bchConfigSchema.safeParse(tpl.config);
  if (!cfg.success) return [{ severity: "error", message: `Mẫu KPI BCH chưa hợp lệ: ${cfg.error.issues[0]?.message}` }];
  const asg = await prisma.bchKpiAssignment.findMany({ where: { periodId: p.id } });
  // Đại diện cụm tự đề xuất trong đợt: không cần phân công trước, nhưng phải có BKS (cấp 2) mặc định
  if (!asg.length && !p.bchReviewerId) issues.push({ severity: "error", message: "KPI cá nhân theo chức danh: chọn BKS (cấp 2) mặc định để đại diện cụm đề xuất trong đợt, hoặc phân công trước" });
  const ids = [...new Set(asg.flatMap((a) => [a.userId, a.assessorId, a.reviewerId]))];
  const users = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, fullName: true, active: true, isDemo: true } })).map((u) => [u.id, u]));
  const sim = isSimPeriod(p);
  for (const a of asg) {
    const u = users.get(a.userId);
    const ref = u ? `${u.fullName} (${u.code})` : "Người đã xoá";
    if (!u?.active) issues.push({ severity: "error", message: "KPI BCH: người được đánh giá không tồn tại hoặc đã khoá", ref });
    if (!cfg.data.titles.some((t) => t.no === a.titleNo)) issues.push({ severity: "error", message: `KPI BCH: chức danh số ${a.titleNo} không có trong mẫu`, ref });
    for (const [uid, what] of [[a.assessorId, "Người đánh giá cấp 1"], [a.reviewerId, "Người BKS duyệt"]] as const) {
      const x = users.get(uid);
      if (!x?.active) issues.push({ severity: "error", message: `KPI BCH: ${what} không tồn tại hoặc đã khoá`, ref });
      if (uid === a.userId) issues.push({ severity: "error", message: `KPI BCH: ${what} trùng người được đánh giá`, ref });
    }
    if ([a.userId, a.assessorId, a.reviewerId].some((id) => users.get(id) && users.get(id)!.isDemo !== sim))
      issues.push({ severity: "error", message: `KPI BCH: có người không thuộc dữ liệu ${sim ? "mô phỏng" : "thật"} của đợt`, ref });
    if (a.assessorId === a.reviewerId) issues.push({ severity: "warning", message: "KPI BCH: người đánh giá cấp 1 đồng thời là BKS duyệt", ref });
  }
  return issues;
}

/** Tạo phiếu KPI BCH khi mở đợt (trong giao dịch mở đợt); chụp cấu hình chức danh + thông tin người */
export async function createBchSheets(tx: Tx, p: { id: string; bchKpiTemplateId: string | null }, onlyUserIds?: string[]) {
  if (!p.bchKpiTemplateId) return 0;
  const tpl = await tx.bchKpiTemplate.findUniqueOrThrow({ where: { id: p.bchKpiTemplateId } });
  const cfg = parseBchConfig(tpl.config);
  const asg = await tx.bchKpiAssignment.findMany({ where: { periodId: p.id, ...(onlyUserIds ? { userId: { in: onlyUserIds } } : {}) } });
  const users = await tx.user.findMany({ where: { id: { in: asg.map((a) => a.userId) } }, include: { department: true, position: true, grade: true, location: true, site: true, projects: { orderBy: { order: "asc" } } } });
  const sites = await tx.site.findMany({ where: { id: { in: asg.map((a) => a.siteId).filter((x): x is string => !!x) } }, include: { location: true } });
  const rows: Prisma.BchKpiSheetCreateManyInput[] = asg.map((a) => {
    const u = users.find((x) => x.id === a.userId)!;
    const t = cfg.titles.find((x) => x.no === a.titleNo)!;
    const s = a.siteId ? sites.find((x) => x.id === a.siteId) : null;
    return {
      id: randomUUID(), periodId: p.id, userId: a.userId, titleNo: a.titleNo, siteId: a.siteId, assessorId: a.assessorId, reviewerId: a.reviewerId, approverId: a.approverId,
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
