import { adminFinalizeRemaining } from "./evaluations";
import { isSimPeriod, SIM_PREFIX } from "@/lib/demo";
import { randomUUID } from "crypto";
import { EvalKind, EvalStatus, PeriodStatus, StepStatus, VersionStatus, type Prisma, type RouteRule } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { loginId } from "@/lib/email";
import { audit } from "@/lib/audit";
import { conflict, invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { deleteObject } from "@/lib/storage";
import { archiveDeleted } from "@/lib/archive";
import { createSiteKpiSheets, validateSiteKpi } from "@/server/services/site-kpi";
import { bchUserIds, createBchSheets, validateBch } from "@/server/services/bch-kpi";

// ───────── Kiểu cấu hình ─────────

export const gradingRulesSchema = z.array(z.object({ label: z.string().min(1), minPercent: z.number().min(0).max(100) }));
export const awardRulesSchema = z.array(
  z.object({
    title: z.string().min(1),
    kind: z.enum(["INDIVIDUAL", "DEPARTMENT"]),
    minPercent: z.number().min(0).max(100),
    classifications: z.array(z.string()).optional(),
  }),
);
export const audienceSchema = z.object({
  departmentIds: z.array(z.string()).optional(),
  locationIds: z.array(z.string()).optional(),
  positionIds: z.array(z.string()).optional(),
});
export const deptAggSchema = z.object({ individualWeight: z.number().min(0).max(1) });

export const periodInputSchema = z.object({
  code: z.string().trim().min(2).max(30),
  name: z.string().trim().min(3).max(200),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  submitDeadline: z.coerce.date(),
  individualVersionIds: z.array(z.string()).default([]),
  departmentVersionId: z.string().nullable().optional(),
  audience: audienceSchema.default({}),
  gradingRules: gradingRulesSchema.default([]),
  awardRules: awardRulesSchema.default([]),
  deptAggregation: deptAggSchema.default({ individualWeight: 0 }),
  deptFinalizerId: z.string().nullable().optional(),
  isDemo: z.boolean().default(false),
});
export type PeriodInput = z.infer<typeof periodInputSchema>;

function checkDates(p: { startDate: Date; endDate: Date; submitDeadline: Date }) {
  if (p.endDate < p.startDate) throw invalid("Ngày kết thúc phải sau ngày bắt đầu");
  if (p.submitDeadline < p.startDate) throw invalid("Hạn nộp phải sau ngày bắt đầu");
}

export async function createPeriod(admin: Actor, input: PeriodInput, opts: { simulation?: boolean } = {}) {
  assertAdmin(admin);
  checkDates(input);
  // Mã "MP-" dành riêng cho Mô phỏng đợt xét (được xóa hàng loạt) — không cho đặt tay
  if (!opts.simulation && input.code.toUpperCase().startsWith(SIM_PREFIX)) throw invalid(`Mã đợt không được bắt đầu bằng "${SIM_PREFIX}" (dành cho mô phỏng)`);
  const p = await prisma.period.create({
    data: { ...input, code: input.code.toUpperCase(), departmentVersionId: input.departmentVersionId ?? null },
  });
  await audit({ actorId: admin.id, action: "period.created", entityType: "Period", entityId: p.id, after: input });
  return p;
}

/** Cập nhật cấu hình. Khi đã mở đợt chỉ được đổi tên, thời hạn, ngưỡng xếp loại và danh hiệu. */
export async function updatePeriod(admin: Actor, id: string, version: number, input: PeriodInput, reason?: string) {
  assertAdmin(admin);
  checkDates(input);
  const p = await prisma.period.findUnique({ where: { id } });
  if (!p) throw notFound();
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố, không thể sửa");
  // Đợt mô phỏng giữ nguyên mã & cờ; đợt khác không được đổi sang mã "MP-"
  if (isSimPeriod(p) ? input.code.toUpperCase() !== p.code || !input.isDemo : input.code.toUpperCase().startsWith(SIM_PREFIX))
    throw invalid(`Mã "${SIM_PREFIX}…" và cờ minh họa của đợt mô phỏng không đổi được`);
  const data: Prisma.PeriodUpdateInput =
    p.status === PeriodStatus.DRAFT
      ? { ...input, code: input.code.toUpperCase(), departmentVersionId: input.departmentVersionId ?? null }
      : {
          name: input.name,
          endDate: input.endDate,
          submitDeadline: input.submitDeadline,
          gradingRules: input.gradingRules,
          awardRules: input.awardRules,
        };
  if (p.status !== PeriodStatus.DRAFT && !reason) throw invalid("Đợt đang mở: cần nhập lý do khi sửa cấu hình");
  const r = await prisma.period.updateMany({ where: { id, version }, data: { ...(data as object), version: { increment: 1 } } });
  if (r.count === 0) throw conflict();
  await audit({ actorId: admin.id, action: "period.updated", entityType: "Period", entityId: id, before: p, after: data, reason });
}

/**
 * Xoá đợt.
 *  - Đợt đang cấu hình, chưa có hồ sơ / phiếu bình chọn: xoá ngay.
 *  - Đợt đã mở / đã đóng / đã công bố (quản trị): XOÁ VĨNH VIỄN toàn bộ dữ liệu của đợt — hồ sơ, điểm, bước duyệt, minh chứng (cả file),
 *    KPI cụm, KPI BCH, tuyến duyệt, phân công, bình chọn. Bắt buộc gõ lại đúng mã đợt + lý do; nhật ký giữ dòng ghi nhận việc xoá.
 */
export async function deletePeriod(admin: Actor, id: string, opts: { confirmCode?: string; reason?: string } = {}) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({
    where: { id },
    include: { _count: { select: { evaluations: true, routeRules: true, deptAssignments: true, siteKpiSheets: true, bchKpiSheets: true } }, voteCampaign: { select: { id: true, _count: { select: { ballots: true } } } } },
  });
  if (!p) throw notFound();
  const simple = p.status === PeriodStatus.DRAFT && p._count.evaluations === 0 && !(p.voteCampaign && p.voteCampaign._count.ballots > 0);
  if (simple) {
    await prisma.period.delete({ where: { id } }); // tuyến duyệt, phân công, bình chọn chưa có phiếu: xoá theo (cascade)
    await audit({ actorId: admin.id, action: "period.deleted", entityType: "Period", entityId: id, before: { code: p.code, name: p.name, status: p.status } });
    return { evaluations: 0, siteKpiSheets: 0, bchKpiSheets: 0, files: 0, archive: null as string | null };
  }
  if ((opts.confirmCode ?? "").trim().toUpperCase() !== p.code.toUpperCase()) throw invalid(`Để xoá vĩnh viễn đợt đã có dữ liệu, gõ lại đúng mã đợt “${p.code}”.`);
  if (!opts.reason?.trim()) throw invalid("Cần nhập lý do xoá đợt");
  return purgePeriod(admin, id, opts.reason.trim());
}

/** Xoá sạch 1 đợt + lưu bản sao kết quả vào kho GitHub riêng (đã kiểm quyền/xác nhận ở nơi gọi) */
export async function purgePeriod(admin: Actor, id: string, reason: string) {
  const p = await prisma.period.findUniqueOrThrow({ where: { id } });
  const evs = await prisma.evaluation.findMany({ where: { periodId: id }, select: { kind: true, status: true, snapshot: true, selfScore: true, finalScore: true, finalPercent: true, classification: true, items: { select: { criterion: { select: { code: true } }, scores: { select: { stage: true, input: true, score: true, note: true } } } }, steps: { select: { level: true, status: true, score: true, comment: true, actedAt: true, approver: { select: { fullName: true, email: true } } } } } });
  const kpi = await prisma.siteKpiSheet.findMany({ where: { periodId: id }, include: { entries: true } });
  const bch = await prisma.bchKpiSheet.findMany({ where: { periodId: id }, include: { entries: true } });
  const archive = await archiveDeleted("dot-xet", p.code, { period: p, evaluations: evs, siteKpi: kpi, bchKpi: bch });
  const opts = { reason };
  const files = (await prisma.evidence.findMany({ where: { evaluation: { periodId: id } }, select: { objectKey: true } })).map((e) => e.objectKey);
  const counts = await prisma.$transaction(async (tx) => {
    const c: Record<string, number> = {};
    c.voteCampaigns = (await tx.voteCampaign.deleteMany({ where: { periodId: id } })).count; // phiếu bình chọn xoá theo
    c.siteKpiSheets = (await tx.siteKpiSheet.deleteMany({ where: { periodId: id } })).count;
    c.bchKpiSheets = (await tx.bchKpiSheet.deleteMany({ where: { periodId: id } })).count;
    c.evaluations = (await tx.evaluation.deleteMany({ where: { periodId: id } })).count; // tiêu chí, điểm, bước duyệt, minh chứng xoá theo
    await tx.period.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "period.deleted_permanently", entityType: "Period", entityId: id, before: { code: p.code, name: p.name, status: p.status }, after: { ...c, files: files.length, archive: archive ?? "chưa cấu hình kho GitHub" }, reason: opts.reason }, tx);
    return c;
  }, { timeout: 180_000 });
  // File minh chứng trên kho lưu trữ: xoá sau khi CSDL đã xoá (lỗi từng file không chặn kết quả)
  for (const k of files) await deleteObject(k).catch(() => {});
  // Bộ tiêu chí đã "ẩn" theo cách xoá cũ mà nay không còn đợt nào dùng → xoá sạch luôn
  for (const cs of await prisma.criteriaSet.findMany({ where: { deletedAt: { not: null } }, select: { id: true } })) await deleteCriteria(admin, { setId: cs.id }, { confirmCode: "*", reason: "Dọn bộ tiêu chí đã xoá" }).catch(() => {});
  return { evaluations: counts.evaluations ?? 0, siteKpiSheets: counts.siteKpiSheets ?? 0, bchKpiSheets: counts.bchKpiSheets ?? 0, files: files.length, archive };
}

export const routeRuleSchema = z.object({
  name: z.string().trim().min(1),
  priority: z.number().int().default(0),
  employeeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  locationId: z.string().nullable().optional(),
  siteId: z.string().nullable().optional(),
  positionId: z.string().nullable().optional(),
  reviewerIds: z.array(z.string()).max(5),
  finalizerId: z.string().min(1),
});

export async function saveRouteRules(admin: Actor, periodId: string, rules: z.infer<typeof routeRuleSchema>[]) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId }, include: { routeRules: true } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt đã mở: dùng chức năng chuyển người duyệt cho từng hồ sơ");
  await prisma.$transaction([
    prisma.routeRule.deleteMany({ where: { periodId } }),
    prisma.routeRule.createMany({
      data: rules.map((r) => ({
        periodId,
        name: r.name,
        priority: r.priority,
        employeeId: r.employeeId || null,
        departmentId: r.departmentId || null,
        locationId: r.locationId || null,
        siteId: r.siteId || null,
        positionId: r.positionId || null,
        reviewerIds: r.reviewerIds,
        finalizerId: r.finalizerId,
      })),
    }),
  ]);
  await audit({ actorId: admin.id, action: "period.routes_saved", entityType: "Period", entityId: periodId, before: p.routeRules, after: rules });
}

export const deptAssignmentSchema = z.object({ departmentId: z.string(), evaluatorId: z.string(), finalizerId: z.string() });

export async function saveDeptAssignments(admin: Actor, periodId: string, rows: z.infer<typeof deptAssignmentSchema>[]) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId }, include: { deptAssignments: true } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt đã mở: không thể thay phân công tổng thể");
  await prisma.$transaction([
    prisma.deptAssignment.deleteMany({ where: { periodId } }),
    prisma.deptAssignment.createMany({ data: rows.map((r) => ({ ...r, periodId })) }),
  ]);
  await audit({ actorId: admin.id, action: "period.dept_assignments_saved", entityType: "Period", entityId: periodId, before: p.deptAssignments, after: rows });
}

// ───────── Khớp tuyến & bộ tiêu chí ─────────

type Emp = { id: string; departmentId: string; locationId: string; siteId: string | null; positionId: string; gradeId: string };

/** Quy tắc cụ thể nhất thắng: cá nhân > công trình > nơi bố trí > phòng ban > chức danh; hòa → priority cao hơn */
export function resolveRoute(rules: RouteRule[], e: Emp): RouteRule | null {
  let best: RouteRule | null = null;
  let bestScore = -1;
  for (const r of rules) {
    if (r.employeeId && r.employeeId !== e.id) continue;
    if (r.siteId && r.siteId !== e.siteId) continue;
    if (r.locationId && r.locationId !== e.locationId) continue;
    if (r.departmentId && r.departmentId !== e.departmentId) continue;
    if (r.positionId && r.positionId !== e.positionId) continue;
    const s = (r.employeeId ? 16 : 0) + (r.siteId ? 8 : 0) + (r.locationId ? 4 : 0) + (r.departmentId ? 2 : 0) + (r.positionId ? 1 : 0);
    const score = s * 1000 + r.priority;
    if (score > bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return best;
}

type AppliesTo = { positionIds?: string[]; gradeIds?: string[] };
export function versionMatches(appliesTo: AppliesTo, e: Pick<Emp, "positionId" | "gradeId">) {
  return (!appliesTo.positionIds?.length || appliesTo.positionIds.includes(e.positionId)) && (!appliesTo.gradeIds?.length || appliesTo.gradeIds.includes(e.gradeId));
}

export type Issue = { severity: "error" | "warning"; message: string; ref?: string };

/** Điều kiện lọc CBNV theo đối tượng đợt: các nhóm kết hợp VÀ, trong nhóm là HOẶC, nhóm để trống = tất cả */
function audienceWhere(a: z.infer<typeof audienceSchema>, demo = false): Prisma.UserWhereInput {
  return {
    active: true,
    isDemo: demo, // đợt mô phỏng chỉ lấy người mô phỏng; đợt khác chỉ lấy người thật
    ...(a.departmentIds?.length ? { departmentId: { in: a.departmentIds } } : {}),
    ...(a.locationIds?.length ? { locationId: { in: a.locationIds } } : {}),
    ...(a.positionIds?.length ? { positionId: { in: a.positionIds } } : {}),
  };
}

/** Đếm nhanh số CBNV thuộc đối tượng (xem trước khi cấu hình, chưa cần lưu) */
export async function countAudience(admin: Actor, input: unknown) {
  assertAdmin(admin);
  const a = audienceSchema.parse(input ?? {});
  return { count: await prisma.user.count({ where: audienceWhere(a) }) };
}

async function loadAudience(p: { id: string; audience: Prisma.JsonValue; isDemo: boolean; code: string; bchKpiTemplateId: string | null; individualVersionIds: string[] }) {
  // Quy trình mới: không chọn bộ tiêu chí CBNV thường = không có hồ sơ tự đánh giá (đại diện đơn vị đề xuất & chấm)
  if (!p.individualVersionIds.length) return [];
  const a = (p.audience ?? {}) as z.infer<typeof audienceSchema>;
  // Người có phiếu KPI cá nhân BCH không làm hồ sơ cá nhân thường (thay thế)
  const bch = [...(await bchUserIds(p))];
  return prisma.user.findMany({
    // Đợt có KPI cá nhân theo chức danh: người giữ chức vụ đã gắn chức danh chấm theo bộ KPI chức danh, không làm hồ sơ thường
    where: { ...audienceWhere(a, isSimPeriod(p)), ...(bch.length ? { id: { notIn: bch } } : {}), ...(p.bchKpiTemplateId ? { NOT: { position: { bchTitleNo: { not: null } } } } : {}) },
    include: { department: { include: { block: true } }, location: true, site: true, position: true, grade: true },
  });
}

/** Kiểm tra trước khi mở đợt: thiếu bộ tiêu chí, thiếu tuyến/người duyệt, người duyệt bị khóa, tự duyệt/tự chốt */
export async function validatePeriod(periodId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId }, include: { routeRules: true, deptAssignments: true } });
  if (!p) throw notFound();
  const issues: Issue[] = [];
  const emps = await loadAudience(p);
  const versions = await prisma.criteriaVersion.findMany({ where: { id: { in: p.individualVersionIds } } });
  const activeUsers = new Set((await prisma.user.findMany({ where: { active: true }, select: { id: true } })).map((u) => u.id));

  const bchSet = await bchUserIds(p);
  const bchCount = bchSet.size;
  if (p.bchKpiTemplateId && !p.bchReviewerId) {
    // Phân công trước (không có chế độ đại diện đề xuất): người thuộc đối tượng, giữ chức vụ đã gắn chức danh KPI, nhưng chưa phân công người đánh giá → không có phiếu nào
    const a = (p.audience ?? {}) as z.infer<typeof audienceSchema>;
    const lost = await prisma.user.findMany({ where: { ...audienceWhere(a, isSimPeriod(p)), position: { bchTitleNo: { not: null } }, id: { notIn: [...bchSet] } }, select: { fullName: true, code: true }, take: 500 });
    if (lost.length) issues.push({ severity: "error", message: `KPI cá nhân theo chức danh: ${lost.length} người chưa phân công người đánh giá (vd ${lost.slice(0, 3).map((u) => u.fullName).join(", ")}) — Bước 3 → KPI cá nhân theo chức danh → “Gợi ý phân công” rồi Lưu` });
  }
  const newFlow = !!(p.bchKpiTemplateId || p.siteKpiTemplateId || p.essayIndividualTemplateId || p.essayUnitTemplateId);
  if (!emps.length && !bchCount && !newFlow) issues.push({ severity: "error", message: "Đợt chưa có nội dung đánh giá: chọn KPI cá nhân theo chức danh / KPI cụm / phiếu tự luận văn phòng, hoặc bộ tiêu chí CBNV thường" });
  // Không trộn dữ liệu mô phỏng với dữ liệu thật
  const sim = isSimPeriod(p);
  const kind = sim ? "mô phỏng" : "thật";
  const mixUsers = await prisma.user.count({ where: { isDemo: !sim, id: { in: [...p.routeRules.flatMap((r) => [...r.reviewerIds, r.finalizerId]), ...p.deptAssignments.flatMap((d) => [d.evaluatorId, d.finalizerId])] } } });
  if (mixUsers) issues.push({ severity: "error", message: `Tuyến duyệt / phân công có ${mixUsers} người không thuộc dữ liệu ${kind} của đợt` });
  const mixDepts = await prisma.department.count({ where: { isDemo: !sim, id: { in: p.deptAssignments.map((d) => d.departmentId) } } });
  if (mixDepts) issues.push({ severity: "error", message: `Phiếu phòng ban có ${mixDepts} phòng không thuộc dữ liệu ${kind} của đợt` });
  // Bộ tiêu chí cá nhân chỉ cần khi đợt còn CBNV làm hồ sơ cá nhân thường (người có phiếu KPI BCH dùng mẫu BCH)
  if (!p.individualVersionIds.length && emps.length) issues.push({ severity: "error", message: `Chưa chọn bộ tiêu chí cá nhân (${emps.length} CBNV thuộc đối tượng làm hồ sơ cá nhân thường${bchCount ? "; người có phiếu KPI BCH không cần" : ""}) — hoặc thu hẹp Đối tượng nếu đợt chỉ chấm KPI BCH / KPI cụm` });
  for (const v of versions) if (v.status === VersionStatus.DRAFT) issues.push({ severity: "error", message: `Bộ tiêu chí phiên bản ${v.version} chưa ban hành` });
  if (!(p.gradingRules as unknown[]).length) issues.push({ severity: "warning", message: "Chưa thiết lập ngưỡng xếp loại" });
  if (p.submitDeadline > p.endDate) issues.push({ severity: "warning", message: "Hạn nộp sau ngày kết thúc đợt" });

  const checkUser = (uid: string, what: string, ref: string) => {
    if (!activeUsers.has(uid)) issues.push({ severity: "error", message: `${what} không tồn tại hoặc đã bị khóa`, ref });
  };

  for (const e of emps) {
    const ref = e.email ? `${e.fullName} (${loginId(e.email)})` : e.fullName;
    const matched = versions.filter((v) => versionMatches(v.appliesTo as AppliesTo, e));
    if (matched.length === 0) issues.push({ severity: "error", message: "Không có bộ tiêu chí áp dụng cho chức danh/cấp bậc", ref });
    if (matched.length > 1) issues.push({ severity: "error", message: "Khớp nhiều bộ tiêu chí — cần thu hẹp đối tượng áp dụng", ref });
    const rule = resolveRoute(p.routeRules, e);
    if (!rule) {
      issues.push({ severity: "error", message: "Thiếu tuyến duyệt (không có quy tắc nào khớp)", ref });
      continue;
    }
    if (rule.reviewerIds.includes(e.id)) issues.push({ severity: "error", message: `Xung đột quyền: tự duyệt hồ sơ của mình (quy tắc "${rule.name}")`, ref });
    if (rule.finalizerId === e.id) issues.push({ severity: "error", message: `Xung đột quyền: tự chốt hồ sơ của mình (quy tắc "${rule.name}")`, ref });
    rule.reviewerIds.forEach((r, i) => checkUser(r, `Người duyệt cấp ${i + 1} (quy tắc "${rule.name}")`, ref));
    checkUser(rule.finalizerId, `Người chốt (quy tắc "${rule.name}")`, ref);
    if (new Set(rule.reviewerIds).size !== rule.reviewerIds.length) issues.push({ severity: "warning", message: `Một người xuất hiện ở nhiều cấp (quy tắc "${rule.name}")`, ref });
  }

  if (p.departmentVersionId) {
    const a = (p.audience ?? {}) as z.infer<typeof audienceSchema>;
    const depts = await prisma.department.findMany({ where: { active: true, isDemo: isSimPeriod(p), ...(a.departmentIds?.length ? { id: { in: a.departmentIds } } : {}) } });
    const dv = await prisma.criteriaVersion.findUnique({ where: { id: p.departmentVersionId } });
    if (!dv || dv.status === VersionStatus.DRAFT) issues.push({ severity: "error", message: "Bộ tiêu chí tập thể chưa ban hành" });
    const scopes = await prisma.userScope.findMany({ where: { role: "FUNCTIONAL_BOARD" } });
    for (const d of depts) {
      const asg = p.deptAssignments.find((x) => x.departmentId === d.id);
      const ref = `${d.code} – ${d.name}`;
      if (!asg) {
        issues.push({ severity: "error", message: "Phòng ban chưa phân công BĐH chấm / người chốt", ref });
        continue;
      }
      checkUser(asg.evaluatorId, "BĐH chấm", ref);
      checkUser(asg.finalizerId, "Người chốt phiếu tập thể", ref);
      if (asg.evaluatorId === asg.finalizerId) issues.push({ severity: "error", message: "Xung đột quyền: người chấm đồng thời là người chốt", ref });
      const inScope = scopes.some((s) => s.userId === asg.evaluatorId && (s.allDepartments || s.departmentId === d.id));
      if (!inScope) issues.push({ severity: "warning", message: "BĐH được phân công nhưng phòng ban không thuộc phạm vi chức năng", ref });
    }
  }
  issues.push(...(await validateSiteKpi(p)));
  issues.push(...(await validateBch(p)));
  // Phiếu tự luận văn phòng: cần BKS cấp 2; Khối/Ban chưa có đại diện → cảnh báo
  if (p.essayIndividualTemplateId || p.essayUnitTemplateId) {
    if (!p.bchReviewerId) issues.push({ severity: "error", message: "Phiếu tự luận văn phòng: chọn BKS (cấp 2) của đợt ở Bước 3 → Quy trình 3 cấp" });
    const blocks = await prisma.block.findMany({ where: { active: true, isDemo: isSimPeriod(p) } });
    const reps = new Set((await prisma.unitRep.findMany({ where: { unit: "BLOCK", unitId: { in: blocks.map((b) => b.id) } } })).map((r) => r.unitId));
    const noRep = blocks.filter((b) => !reps.has(b.id)).map((b) => b.name);
    if (noRep.length) issues.push({ severity: "warning", message: `Phiếu tự luận văn phòng: ${noRep.length} Khối/Ban chưa có đại diện (Cấp 1): ${noRep.join("; ")}` });
  }
  if (p.bchKpiTemplateId && p.bchReviewerId) {
    const sites = await prisma.site.findMany({ where: { active: true, isDemo: isSimPeriod(p) } });
    const reps = new Set((await prisma.unitRep.findMany({ where: { unit: "SITE", unitId: { in: sites.map((x) => x.id) } } })).map((r) => r.unitId));
    const noRep = sites.filter((x) => !reps.has(x.id)).map((x) => `${x.code} – ${x.name}`);
    if (noRep.length) issues.push({ severity: "warning", message: `KPI cá nhân theo chức danh: ${noRep.length} cụm chưa có đại diện (Cấp 1): ${noRep.join("; ")}` });
  }
  return { issues, employeeCount: emps.length, ok: !issues.some((i) => i.severity === "error") };
}

/** Mở đợt: khóa phiên bản tiêu chí, chụp lại đơn vị/nơi làm/chức danh/tuyến của từng hồ sơ */
export async function openPeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const v = await validatePeriod(periodId);
  if (!v.ok) throw invalid("Cấu hình đợt còn lỗi, chưa thể mở", v.issues.filter((i) => i.severity === "error").slice(0, 200));
  const p = await prisma.period.findUniqueOrThrow({ where: { id: periodId }, include: { routeRules: true, deptAssignments: true } });
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt không ở trạng thái cấu hình");
  const emps = await loadAudience(p);
  const versions = await prisma.criteriaVersion.findMany({ where: { id: { in: p.individualVersionIds } }, include: { criteria: true } });

  const evals: Prisma.EvaluationCreateManyInput[] = [];
  const steps: Prisma.EvaluationStepCreateManyInput[] = [];
  const items: Prisma.EvaluationItemCreateManyInput[] = [];

  for (const e of emps) {
    const ver = versions.find((x) => versionMatches(x.appliesTo as AppliesTo, e))!;
    const rule = resolveRoute(p.routeRules, e)!;
    const id = randomUUID();
    evals.push({
      id,
      periodId,
      kind: EvalKind.INDIVIDUAL,
      subjectUserId: e.id,
      snapBlockId: e.department.blockId,
      snapDepartmentId: e.departmentId,
      snapLocationId: e.locationId,
      snapSiteId: e.siteId,
      snapPositionId: e.positionId,
      snapGradeId: e.gradeId,
      snapshot: {
        code: e.code,
        fullName: e.fullName,
        block: e.department.block.name,
        department: e.department.name,
        location: e.location.name,
        site: e.site?.name ?? null,
        position: e.position.name,
        grade: e.grade.name,
        routeRule: rule.name,
      },
      criteriaVersionId: ver.id,
    });
    rule.reviewerIds.forEach((r, i) => steps.push({ id: randomUUID(), evaluationId: id, level: i + 1, approverId: r }));
    steps.push({ id: randomUUID(), evaluationId: id, level: rule.reviewerIds.length + 1, approverId: rule.finalizerId, isFinal: true });
    for (const c of ver.criteria) items.push({ id: randomUUID(), evaluationId: id, criterionId: c.id });
  }

  if (p.departmentVersionId) {
    const dv = await prisma.criteriaVersion.findUniqueOrThrow({ where: { id: p.departmentVersionId }, include: { criteria: true } });
    const depts = await prisma.department.findMany({ where: { id: { in: p.deptAssignments.map((a) => a.departmentId) } }, include: { block: true } });
    for (const d of depts) {
      const a = p.deptAssignments.find((x) => x.departmentId === d.id)!;
      const id = randomUUID();
      evals.push({
        id,
        periodId,
        kind: EvalKind.DEPARTMENT,
        subjectDeptId: d.id,
        snapBlockId: d.blockId,
        snapDepartmentId: d.id,
        snapshot: { code: d.code, fullName: d.name, block: d.block.name, department: d.name },
        criteriaVersionId: dv.id,
      });
      steps.push({ id: randomUUID(), evaluationId: id, level: 0, approverId: a.evaluatorId, status: StepStatus.PENDING });
      steps.push({ id: randomUUID(), evaluationId: id, level: 1, approverId: a.finalizerId, isFinal: true });
      for (const c of dv.criteria) items.push({ id: randomUUID(), evaluationId: id, criterionId: c.id });
    }
  }

  let siteSheets = 0, bchSheets = 0;
  await prisma.$transaction(
    async (tx) => {
      const r = await tx.period.updateMany({
        where: { id: periodId, status: PeriodStatus.DRAFT },
        data: { status: PeriodStatus.OPEN, openedAt: new Date(), version: { increment: 1 } },
      });
      if (r.count === 0) throw conflict("Đợt đã được mở bởi thao tác khác");
      const vids = [...p.individualVersionIds, ...(p.departmentVersionId ? [p.departmentVersionId] : [])];
      await tx.criteriaVersion.updateMany({ where: { id: { in: vids } }, data: { status: VersionStatus.LOCKED, lockedAt: new Date() } });
      for (let i = 0; i < evals.length; i += 1000) await tx.evaluation.createMany({ data: evals.slice(i, i + 1000) });
      for (let i = 0; i < steps.length; i += 2000) await tx.evaluationStep.createMany({ data: steps.slice(i, i + 2000) });
      for (let i = 0; i < items.length; i += 5000) await tx.evaluationItem.createMany({ data: items.slice(i, i + 5000) });
      siteSheets = await createSiteKpiSheets(tx, p);
      bchSheets = await createBchSheets(tx, p);
      await audit({ actorId: admin.id, action: "period.opened", entityType: "Period", entityId: periodId, after: { evaluations: evals.length, siteKpiSheets: siteSheets, bchKpiSheets: bchSheets } }, tx);
    },
    { timeout: 180_000 },
  );
  return { evaluations: evals.length, siteKpiSheets: siteSheets, bchKpiSheets: bchSheets };
}

export async function closePeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const r = await prisma.period.updateMany({ where: { id: periodId, status: PeriodStatus.OPEN }, data: { status: PeriodStatus.CLOSED, version: { increment: 1 } } });
  if (!r.count) throw invalid("Chỉ đóng được đợt đang mở");
  await audit({ actorId: admin.id, action: "period.closed", entityType: "Period", entityId: periodId });
}

/** Tạm dừng đợt: chặn mọi thao tác chấm/duyệt/chốt/bình chọn (vẫn xem được) */
export async function pausePeriod(admin: Actor, periodId: string, reason: string) {
  assertAdmin(admin);
  if (!reason?.trim()) throw invalid("Cần nhập lý do tạm dừng");
  const r = await prisma.period.updateMany({ where: { id: periodId, status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, paused: false }, data: { paused: true, pausedAt: new Date(), pausedReason: reason.trim(), version: { increment: 1 } } });
  if (!r.count) throw invalid("Chỉ tạm dừng được đợt đang mở hoặc đã đóng nộp (chưa công bố) và chưa tạm dừng");
  await audit({ actorId: admin.id, action: "period.paused", entityType: "Period", entityId: periodId, reason });
}

export async function resumePeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const r = await prisma.period.updateMany({ where: { id: periodId, paused: true }, data: { paused: false, pausedAt: null, pausedReason: null, version: { increment: 1 } } });
  if (!r.count) throw invalid("Đợt không ở trạng thái tạm dừng");
  await audit({ actorId: admin.id, action: "period.resumed", entityType: "Period", entityId: periodId });
}

/**
 * Quản trị CHỐT ĐỢT: đóng nộp (nếu đang mở) → chốt thay mọi hồ sơ/phiếu chưa chốt
 * (đã gửi: điểm cấp gần nhất; chưa gửi: "Không nộp hồ sơ"), chốt các phiếu KPI cụm / KPI BCH theo số liệu mới nhất.
 * Sau đó công bố được ngay. Bắt buộc lý do, ghi nhật ký từng hồ sơ.
 */
export async function adminFinalizePeriod(admin: Actor, periodId: string, reason: string) {
  assertAdmin(admin);
  if (!reason?.trim()) throw invalid("Cần nhập lý do chốt đợt");
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN && p.status !== PeriodStatus.CLOSED) throw invalid("Chỉ chốt được đợt đang mở hoặc đã đóng nộp");
  if (p.status === PeriodStatus.OPEN) await closePeriod(admin, periodId);
  const ev = await adminFinalizeRemaining(admin, periodId, reason.trim());
  const now = new Date();
  const site = await prisma.siteKpiSheet.updateMany({ where: { periodId, status: { not: EvalStatus.FINALIZED } }, data: { status: EvalStatus.FINALIZED, finalizedAt: now, version: { increment: 1 } } });
  const bch = await prisma.bchKpiSheet.updateMany({ where: { periodId, status: { not: EvalStatus.FINALIZED } }, data: { status: EvalStatus.FINALIZED, finalizedAt: now, version: { increment: 1 } } });
  const essay = await prisma.essaySheet.updateMany({ where: { periodId, status: { not: EvalStatus.FINALIZED } }, data: { status: EvalStatus.FINALIZED, finalizedAt: now, version: { increment: 1 } } });
  // Đợt đang tạm dừng thì bỏ tạm dừng (đã chốt xong)
  await prisma.period.update({ where: { id: periodId }, data: { paused: false, pausedAt: null, pausedReason: null, version: { increment: 1 } } });
  const summary = { ...ev, siteKpi: site.count, bchKpi: bch.count, essay: essay.count };
  await audit({ actorId: admin.id, action: "period.admin_finalized", entityType: "Period", entityId: periodId, after: summary, reason });
  return summary;
}

/** Công bố: chỉ khi mọi hồ sơ đã chốt */
export async function publishPeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.CLOSED) throw invalid("Cần đóng đợt trước khi công bố");
  const pending = await prisma.evaluation.count({ where: { periodId, status: { not: "FINALIZED" } } });
  if (pending) throw invalid(`Còn ${pending} hồ sơ/phiếu chưa chốt`);
  const sitePending = await prisma.siteKpiSheet.count({ where: { periodId, status: { not: "FINALIZED" } } });
  if (sitePending) throw invalid(`Còn ${sitePending} phiếu KPI cụm công trình chưa chốt`);
  const bchPending = await prisma.bchKpiSheet.count({ where: { periodId, status: { not: "FINALIZED" } } });
  if (bchPending) throw invalid(`Còn ${bchPending} phiếu KPI cá nhân theo chức danh chưa chốt`);
  const essayPending = await prisma.essaySheet.count({ where: { periodId, status: { not: "FINALIZED" } } });
  if (essayPending) throw invalid(`Còn ${essayPending} phiếu tự luận văn phòng chưa chốt`);
  await prisma.$transaction(async (tx) => {
    await tx.evaluation.updateMany({ where: { periodId }, data: { published: true } });
    await tx.period.update({ where: { id: periodId }, data: { status: PeriodStatus.PUBLISHED, publishedAt: new Date(), version: { increment: 1 } } });
    await audit({ actorId: admin.id, action: "period.published", entityType: "Period", entityId: periodId }, tx);
  });
}

// ───────── Bộ tiêu chí ─────────

export const criterionSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(300),
  description: z.string().max(2000).optional().nullable(),
  evidenceSource: z.string().max(500).optional().nullable(),
  maxScore: z.number().positive().max(1000),
  weight: z.number().positive().max(100).default(1),
  method: z.enum(["MANUAL", "RATIO", "TIERS"]),
  params: z.record(z.unknown()).default({}),
  decimals: z.number().int().min(0).max(2).default(2),
  naPolicy: z.enum(["EXCLUDE", "FULL", "ZERO"]).default("EXCLUDE"),
  allowNa: z.boolean().default(false),
  requireEvidence: z.boolean().default(false),
});

function checkCriterionParams(c: z.infer<typeof criterionSchema>) {
  if (c.method === "RATIO") {
    const z0 = (c.params as { zeroDenominator?: string }).zeroDenominator;
    if (!["FULL", "ZERO", "NA"].includes(z0 ?? "")) throw invalid(`Tiêu chí ${c.code}: cần quy tắc khi mẫu số = 0 (FULL/ZERO/NA)`);
  }
  if (c.method === "TIERS") {
    const t = (c.params as { tiers?: { min: number; score: number }[] }).tiers;
    if (!Array.isArray(t) || !t.length) throw invalid(`Tiêu chí ${c.code}: cần ít nhất 1 mốc quy đổi`);
    for (const x of t) if (typeof x.min !== "number" || typeof x.score !== "number" || x.score > c.maxScore || x.score < 0) throw invalid(`Tiêu chí ${c.code}: mốc quy đổi không hợp lệ`);
  }
}

export async function saveCriteriaVersion(
  admin: Actor,
  input: { setId: string; versionId?: string; appliesTo: AppliesTo; note?: string; criteria: z.infer<typeof criterionSchema>[] },
) {
  assertAdmin(admin);
  const codes = new Set<string>();
  for (const c of input.criteria) {
    if (codes.has(c.code)) throw invalid(`Mã tiêu chí trùng: ${c.code}`);
    codes.add(c.code);
    checkCriterionParams(c);
  }
  return prisma.$transaction(async (tx) => {
    let versionId = input.versionId;
    if (versionId) {
      const v = await tx.criteriaVersion.findUnique({ where: { id: versionId } });
      if (!v) throw notFound();
      if (v.status !== VersionStatus.DRAFT) throw invalid("Phiên bản đã ban hành/khóa, hãy tạo phiên bản mới");
      await tx.criterion.deleteMany({ where: { versionId } });
      await tx.criteriaVersion.update({ where: { id: versionId }, data: { appliesTo: input.appliesTo, note: input.note } });
    } else {
      const last = await tx.criteriaVersion.findFirst({ where: { setId: input.setId }, orderBy: { version: "desc" } });
      const v = await tx.criteriaVersion.create({ data: { setId: input.setId, version: (last?.version ?? 0) + 1, appliesTo: input.appliesTo, note: input.note } });
      versionId = v.id;
    }
    await tx.criterion.createMany({
      data: input.criteria.map((c, i) => ({ ...c, params: c.params as Prisma.InputJsonValue, versionId: versionId!, order: i + 1 })),
    });
    await audit({ actorId: admin.id, action: "criteria.saved", entityType: "CriteriaVersion", entityId: versionId, after: input }, tx);
    return versionId!;
  });
}

export async function publishCriteriaVersion(admin: Actor, versionId: string) {
  assertAdmin(admin);
  const n = await prisma.criterion.count({ where: { versionId } });
  if (!n) throw invalid("Phiên bản chưa có tiêu chí nào");
  const r = await prisma.criteriaVersion.updateMany({ where: { id: versionId, status: VersionStatus.DRAFT }, data: { status: VersionStatus.PUBLISHED } });
  if (!r.count) throw invalid("Chỉ ban hành được phiên bản nháp");
  await audit({ actorId: admin.id, action: "criteria.published", entityType: "CriteriaVersion", entityId: versionId });
}

// ───────── Xoá bộ tiêu chí / phiên bản ─────────

/**
 * XOÁ SẠCH bộ tiêu chí (kèm mọi phiên bản) hoặc 1 phiên bản.
 * Đã có đợt dùng → phải gõ lại mã bộ để xác nhận: các đợt đó bị xoá sạch theo (kết quả không còn bộ tiêu chí để tồn tại).
 * Chỉ giữ nhật ký + bản sao trong kho GitHub riêng.
 */
export async function deleteCriteria(admin: Actor, target: { setId?: string; versionId?: string }, opts: { confirmCode?: string; reason?: string } = {}) {
  assertAdmin(admin);
  const versions = target.versionId
    ? await prisma.criteriaVersion.findMany({ where: { id: target.versionId }, include: { set: true, criteria: true } })
    : await prisma.criteriaVersion.findMany({ where: { setId: target.setId }, include: { set: true, criteria: true } });
  const set = target.setId ? await prisma.criteriaSet.findUnique({ where: { id: target.setId } }) : versions[0]?.set;
  if (!set || (target.versionId && !versions.length)) throw notFound();
  const ids = versions.map((v) => v.id);
  const usedBy = ids.length ? await prisma.period.findMany({ where: { OR: [{ individualVersionIds: { hasSome: ids } }, { departmentVersionId: { in: ids } }, { evaluations: { some: { items: { some: { criterion: { versionId: { in: ids } } } } } } }] }, select: { id: true, code: true, name: true } }) : [];
  if (usedBy.length && opts.confirmCode !== "*" && (opts.confirmCode ?? "").trim().toUpperCase() !== set.code.toUpperCase())
    throw invalid(`Bộ tiêu chí đang dùng trong ${usedBy.length} đợt: ${usedBy.map((p) => `${p.name} (${p.code})`).join(", ")}. Xoá sạch sẽ XOÁ LUÔN các đợt này. Gõ lại mã bộ “${set.code}” để xác nhận.`, { needConfirm: set.code, periods: usedBy.map((p) => p.code) });
  if (usedBy.length && opts.confirmCode === "*") return { deleted: false }; // dọn tự động: còn dùng thì bỏ qua
  const reason = opts.reason?.trim() || "Xoá bộ tiêu chí";
  for (const p of usedBy) await purgePeriod(admin, p.id, `${reason} (xoá kèm bộ tiêu chí ${set.code})`);
  const archive = await archiveDeleted("bo-tieu-chi", set.code + (target.versionId ? `-v${versions[0].version}` : ""), { set, versions });
  await prisma.$transaction(async (tx) => {
    await tx.criteriaVersion.deleteMany({ where: { id: { in: ids } } }); // tiêu chí xoá theo (cascade)
    if (!target.versionId) await tx.criteriaSet.delete({ where: { id: set.id } });
    await audit({ actorId: admin.id, action: target.versionId ? "criteria_version.deleted" : "criteria_set.deleted", entityType: target.versionId ? "CriteriaVersion" : "CriteriaSet", entityId: target.versionId ?? set.id, reason,
      before: { code: set.code, name: set.name, versions: versions.map((v) => v.version) }, after: { periodsDeleted: usedBy.map((p) => p.code), archive: archive ?? "chưa cấu hình kho GitHub" } }, tx);
  });
  return { deleted: true, periodsDeleted: usedBy.length };
}
