import { canSeePeriod } from "@/lib/demo";
import { EvalKind, EvalStatus, LocationType, PeriodStatus, Role, StepStatus, type Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { assertAdmin, deptScope, type Actor } from "@/lib/auth";
import {
  classify,
  compositeDeptPercent,
  scoreTotal,
  toCriterionDef,
  type AwardRule,
  type GradingRule,
  type ItemInput,
  proposeAwards,
} from "@/lib/scoring";

const include = {
  period: true,
  steps: { orderBy: { level: "asc" as const }, include: { approver: { select: { id: true, code: true, fullName: true } } } },
  items: { include: { criterion: true, scores: true }, orderBy: { criterion: { order: "asc" as const } } },
  evidences: { where: { deletedAt: null }, orderBy: { createdAt: "asc" as const } },
  subjectUser: { select: { id: true, code: true, fullName: true } },
} satisfies Prisma.EvaluationInclude;

export type LoadedEval = Prisma.EvaluationGetPayload<{ include: typeof include }>;

async function load(id: string, tx: Tx = prisma): Promise<LoadedEval> {
  const ev = await tx.evaluation.findUnique({ where: { id }, include });
  if (!ev) throw notFound("Không tìm thấy hồ sơ");
  return ev;
}

const finalLevel = (ev: LoadedEval) => Math.max(...ev.steps.map((s) => s.level));
const stepAt = (ev: LoadedEval, level: number) => ev.steps.find((s) => s.level === level);

// ───────── Phân quyền trên từng hồ sơ ─────────

export type Access = {
  canView: boolean;
  isSubject: boolean;
  isApprover: boolean;
  isScopedViewer: boolean;
  canSeeReviewScores: boolean;
  editStage: number | null;
  canSubmit: boolean;
  canApprove: boolean;
  canReturn: boolean;
  canFinalize: boolean;
  canReopen: boolean;
  canManageEvidence: boolean;
};

function submissionOpen(ev: LoadedEval) {
  if (ev.period.paused) return false; // quản trị tạm dừng đợt
  if (ev.kind === EvalKind.DEPARTMENT) return ev.period.status === PeriodStatus.OPEN || ev.period.status === PeriodStatus.CLOSED;
  return ev.period.status === PeriodStatus.OPEN && new Date() <= ev.period.submitDeadline;
}

export function accessFor(actor: Actor, ev: LoadedEval): Access {
  const isSubject = ev.kind === EvalKind.INDIVIDUAL && ev.subjectUserId === actor.id;
  const isApprover = ev.steps.some((s) => s.approverId === actor.id);
  const scope = deptScope(actor, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER);
  // Người xem theo phạm vi không xem chéo dữ liệu thật ↔ mô phỏng
  const isScopedViewer = (scope === "ALL" || scope.has(ev.snapDepartmentId)) && canSeePeriod(actor, ev.period);
  const canView = isSubject || isApprover || isScopedViewer;
  const fl = finalLevel(ev);
  const periodActive = (ev.period.status === PeriodStatus.OPEN || ev.period.status === PeriodStatus.CLOSED) && !ev.period.paused;

  let editStage: number | null = null;
  // Người lập (stage 0): CBNV với phiếu cá nhân, BĐH được phân công với phiếu phòng ban
  const isStage0Editor = ev.kind === EvalKind.INDIVIDUAL ? isSubject : stepAt(ev, 0)?.approverId === actor.id;
  if (isStage0Editor && (ev.status === EvalStatus.DRAFT || ev.status === EvalStatus.RETURNED) && submissionOpen(ev)) editStage = 0;
  const cur = stepAt(ev, ev.currentLevel);
  const isCurrentApprover =
    !isSubject && cur?.approverId === actor.id && cur.status === StepStatus.PENDING && periodActive &&
    (ev.status === EvalStatus.IN_REVIEW || ev.status === EvalStatus.PENDING_FINAL) && ev.currentLevel > 0;
  if (isCurrentApprover) editStage = ev.currentLevel;

  const finalStep = stepAt(ev, fl)!;
  return {
    canView,
    isSubject,
    isApprover,
    isScopedViewer,
    canSeeReviewScores: isApprover || isScopedViewer || (isSubject && ev.published),
    editStage,
    canSubmit: editStage === 0,
    canApprove: isCurrentApprover && ev.status === EvalStatus.IN_REVIEW,
    canReturn: isCurrentApprover,
    canFinalize: isCurrentApprover && ev.status === EvalStatus.PENDING_FINAL,
    canReopen: ev.status === EvalStatus.FINALIZED && !ev.published && finalStep.approverId === actor.id && !isSubject && periodActive,
    canManageEvidence: editStage === 0,
  };
}

// ───────── Điểm ─────────

/** Đầu vào hiệu lực tại một stage: dùng điểm của stage gần nhất ≤ stage */
function effectiveInputs(ev: LoadedEval, stage: number) {
  const out: Record<string, ItemInput | null> = {};
  for (const it of ev.items) {
    const s = it.scores.filter((x) => x.stage <= stage).sort((a, b) => b.stage - a.stage)[0];
    out[it.criterionId] = s ? (s.input as ItemInput) : null;
  }
  return out;
}

function compute(ev: LoadedEval, stage: number) {
  return scoreTotal(ev.items.map((i) => toCriterionDef(i.criterion)), effectiveInputs(ev, stage));
}

/** Ghi điểm của stage cho mọi tiêu chí còn thiếu (người duyệt “xác nhận” = giữ nguyên số liệu cấp trước) */
async function materializeStage(tx: Tx, ev: LoadedEval, stage: number, byUserId: string) {
  const eff = effectiveInputs(ev, stage);
  const r = compute(ev, stage);
  for (const it of ev.items) {
    if (it.scores.some((s) => s.stage === stage)) continue;
    const input = eff[it.criterionId];
    if (!input) continue;
    const ir = r.items[it.criterionId];
    await tx.itemScore.create({
      data: {
        itemId: it.id,
        stage,
        input: input as Prisma.InputJsonValue,
        na: ir.ok ? ir.na : false,
        score: ir.ok && ir.score ? ir.score.toString() : null,
        byUserId,
      },
    });
  }
}

/** Khóa lạc quan: tăng version, thất bại nếu người khác đã thay đổi */
async function bump(tx: Tx, id: string, version: number, data: Prisma.EvaluationUpdateManyMutationInput = {}) {
  const r = await tx.evaluation.updateMany({ where: { id, version }, data: { ...data, version: { increment: 1 } } });
  if (r.count === 0) throw conflict();
}

async function requireEvidenceOk(ev: LoadedEval) {
  const eff = effectiveInputs(ev, 0);
  const missing = ev.items.filter(
    (i) => i.criterion.requireEvidence && !eff[i.criterionId]?.na && !ev.evidences.some((e) => e.criterionId === i.criterionId),
  );
  if (missing.length) throw invalid("Thiếu minh chứng cho tiêu chí: " + missing.map((m) => m.criterion.code).join(", "));
}

function assertComplete(ev: LoadedEval, stage: number) {
  const r = compute(ev, stage);
  if (!r.complete) {
    const names = ev.items.filter((i) => r.errors[i.criterionId]).map((i) => `${i.criterion.code}: ${r.errors[i.criterionId]}`);
    throw invalid("Chưa chấm đủ tiêu chí", names);
  }
  return r;
}

// ───────── Thao tác ─────────

export type SaveItem = { criterionId: string; input: ItemInput; note?: string | null };

export async function saveScores(actor: Actor, id: string, version: number, stage: number, items: SaveItem[]) {
  return prisma.$transaction(async (tx) => {
    const ev = await load(id, tx);
    const acc = accessFor(actor, ev);
    if (!acc.canView) throw notFound("Không tìm thấy hồ sơ");
    if (acc.editStage === null || acc.editStage !== stage) throw forbidden("Hồ sơ không ở bước bạn được phép chấm");
    await bump(tx, id, version);
    const defs = new Map(ev.items.map((i) => [i.criterionId, i]));
    const changes: unknown[] = [];
    for (const s of items) {
      const it = defs.get(s.criterionId);
      if (!it) throw invalid("Tiêu chí không thuộc hồ sơ");
      const r = scoreTotal([toCriterionDef(it.criterion)], { [it.criterionId]: s.input }).items[it.criterionId];
      // Cho phép lưu nháp dữ liệu chưa đầy đủ, nhưng chặn dữ liệu sai kiểu/miền giá trị
      if (!r.ok && !/Chưa nhập/.test(r.error)) throw invalid(`${it.criterion.code}: ${r.error}`);
      const before = it.scores.find((x) => x.stage === stage);
      const data = {
        input: s.input as Prisma.InputJsonValue,
        na: r.ok ? r.na : false,
        score: r.ok && r.score ? r.score.toString() : null,
        note: s.note ?? null,
        byUserId: actor.id,
      };
      await tx.itemScore.upsert({ where: { itemId_stage: { itemId: it.id, stage } }, create: { itemId: it.id, stage, ...data }, update: data });
      if (JSON.stringify(before?.input) !== JSON.stringify(s.input) || (before?.note ?? null) !== (s.note ?? null))
        changes.push({ criterion: it.criterion.code, before: before ? { input: before.input, score: before.score, note: before.note } : null, after: { input: s.input, score: data.score, note: data.note } });
    }
    if (stage === 0) {
      // Tính lại điểm tự chấm trong bộ nhớ (không đọc lại hồ sơ)
      const merged = { ...effectiveInputs(ev, 0), ...Object.fromEntries(items.map((s) => [s.criterionId, s.input])) };
      const r = scoreTotal(ev.items.map((i) => toCriterionDef(i.criterion)), merged);
      await tx.evaluation.update({ where: { id }, data: { selfScore: r.total?.toString() ?? null } });
    }
    if (changes.length) await audit({ actorId: actor.id, action: "evaluation.scores_saved", entityType: "Evaluation", entityId: id, after: { stage, changes } }, tx);
    return { version: version + 1 };
  });
}

export async function submit(actor: Actor, id: string, version: number) {
  return prisma.$transaction(async (tx) => {
    const ev = await load(id, tx);
    const acc = accessFor(actor, ev);
    if (!acc.canSubmit) throw forbidden("Không thể gửi hồ sơ ở trạng thái hiện tại");
    const r = assertComplete(ev, 0);
    await requireEvidenceOk(ev);
    const fl = finalLevel(ev);
    const isDept = ev.kind === EvalKind.DEPARTMENT;
    const firstLevel = isDept ? fl : ev.steps.find((s) => s.level >= 1)!.level;
    // Gửi lại sau khi trả: lưu lịch sử điểm các cấp trước vào nhật ký rồi làm mới
    const oldReview = ev.items.flatMap((i) => i.scores.filter((s) => s.stage >= 1).map((s) => ({ criterion: i.criterion.code, stage: s.stage, input: s.input, score: s.score, by: s.byUserId })));
    if (oldReview.length) {
      await audit({ actorId: actor.id, action: "evaluation.review_scores_archived", entityType: "Evaluation", entityId: id, before: oldReview, reason: "Gửi lại sau khi trả bổ sung" }, tx);
      await tx.itemScore.deleteMany({ where: { item: { evaluationId: id }, stage: { gte: 1 } } });
    }
    await bump(tx, id, version, {
      status: firstLevel === fl ? EvalStatus.PENDING_FINAL : EvalStatus.IN_REVIEW,
      currentLevel: firstLevel,
      submittedAt: new Date(),
      selfScore: r.total?.toString() ?? null,
      returnReason: null,
    });
    await tx.evaluationStep.updateMany({ where: { evaluationId: id, level: { gte: 1 } }, data: { status: StepStatus.WAITING, score: null, actedAt: null, comment: null } });
    await tx.evaluationStep.updateMany({ where: { evaluationId: id, level: firstLevel }, data: { status: StepStatus.PENDING } });
    if (isDept) await tx.evaluationStep.updateMany({ where: { evaluationId: id, level: 0 }, data: { status: StepStatus.APPROVED, actedAt: new Date(), score: r.total?.toString() ?? null } });
    await audit({ actorId: actor.id, action: "evaluation.submitted", entityType: "Evaluation", entityId: id, before: { status: ev.status }, after: { status: "SUBMITTED", selfScore: r.total?.toString(), percent: r.percent?.toString() } }, tx);
  });
}

export async function approve(actor: Actor, id: string, version: number, comment?: string) {
  return prisma.$transaction(async (tx) => {
    const ev = await load(id, tx);
    const acc = accessFor(actor, ev);
    if (!acc.canApprove) throw forbidden("Không thể xác nhận hồ sơ ở bước hiện tại");
    const L = ev.currentLevel;
    await materializeStage(tx, ev, L, actor.id);
    const fresh = await load(id, tx);
    const r = assertComplete(fresh, L);
    const next = fresh.steps.find((s) => s.level > L)!;
    const fl = finalLevel(fresh);
    await bump(tx, id, version, { status: next.level === fl ? EvalStatus.PENDING_FINAL : EvalStatus.IN_REVIEW, currentLevel: next.level });
    await tx.evaluationStep.update({ where: { id: stepAt(fresh, L)!.id }, data: { status: StepStatus.APPROVED, score: r.total?.toString() ?? null, comment: comment ?? null, actedAt: new Date() } });
    await tx.evaluationStep.update({ where: { id: next.id }, data: { status: StepStatus.PENDING } });
    await audit({ actorId: actor.id, action: "evaluation.approved", entityType: "Evaluation", entityId: id, after: { level: L, score: r.total?.toString(), comment } }, tx);
  });
}

export async function returnForRevision(actor: Actor, id: string, version: number, reason: string) {
  if (!reason?.trim()) throw invalid("Cần nhập lý do trả bổ sung");
  return prisma.$transaction(async (tx) => {
    const ev = await load(id, tx);
    const acc = accessFor(actor, ev);
    if (!acc.canReturn) throw forbidden("Không thể trả hồ sơ ở bước hiện tại");
    const L = ev.currentLevel;
    await bump(tx, id, version, { status: EvalStatus.RETURNED, currentLevel: 0, returnReason: reason.trim() });
    await tx.evaluationStep.update({ where: { id: stepAt(ev, L)!.id }, data: { status: StepStatus.RETURNED, comment: reason.trim(), actedAt: new Date() } });
    if (ev.kind === EvalKind.DEPARTMENT) await tx.evaluationStep.updateMany({ where: { evaluationId: id, level: 0 }, data: { status: StepStatus.PENDING } });
    await audit({ actorId: actor.id, action: "evaluation.returned", entityType: "Evaluation", entityId: id, before: { status: ev.status, level: L }, after: { status: "RETURNED" }, reason }, tx);
  });
}

async function deptIndividualAvg(tx: Tx, periodId: string, deptId: string) {
  const agg = await tx.evaluation.aggregate({
    where: { periodId, kind: EvalKind.INDIVIDUAL, snapDepartmentId: deptId, status: EvalStatus.FINALIZED, finalPercent: { not: null } },
    _avg: { finalPercent: true },
    _count: true,
  });
  return { avg: agg._avg.finalPercent ? new Decimal(agg._avg.finalPercent.toString()).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : null, count: agg._count };
}

export async function finalize(actor: Actor, id: string, version: number, comment?: string) {
  return prisma.$transaction(async (tx) => {
    const ev = await load(id, tx);
    const acc = accessFor(actor, ev);
    if (!acc.canFinalize) throw forbidden("Không thể chốt hồ sơ ở bước hiện tại");
    const L = ev.currentLevel;
    await materializeStage(tx, ev, L, actor.id);
    const fresh = await load(id, tx);
    const r = assertComplete(fresh, L);
    const rules = (ev.period.gradingRules ?? []) as GradingRule[];
    let percent = r.percent;
    let extra: Prisma.EvaluationUpdateManyMutationInput = {};
    if (ev.kind === EvalKind.DEPARTMENT) {
      const w = ((ev.period.deptAggregation ?? {}) as { individualWeight?: number }).individualWeight ?? 0;
      const ind = await deptIndividualAvg(tx, ev.periodId, ev.snapDepartmentId);
      percent = compositeDeptPercent(r.percent, ind.avg, w);
      extra = { collectivePercent: r.percent?.toString() ?? null, individualAvgPercent: ind.avg?.toString() ?? null };
    }
    const classification = classify(percent, rules);
    await bump(tx, id, version, {
      ...extra,
      status: EvalStatus.FINALIZED,
      finalScore: r.total?.toString() ?? null,
      finalPercent: percent?.toString() ?? null,
      classification,
      finalizedAt: new Date(),
      finalizedById: actor.id,
    });
    await tx.evaluationStep.update({ where: { id: stepAt(fresh, L)!.id }, data: { status: StepStatus.APPROVED, score: r.total?.toString() ?? null, comment: comment ?? null, actedAt: new Date() } });
    await audit({ actorId: actor.id, action: "evaluation.finalized", entityType: "Evaluation", entityId: id, after: { finalScore: r.total?.toString(), percent: percent?.toString(), classification, comment } }, tx);
  });
}

export async function reopen(actor: Actor, id: string, version: number, reason: string) {
  if (!reason?.trim()) throw invalid("Cần nhập lý do mở lại");
  return prisma.$transaction(async (tx) => {
    const ev = await load(id, tx);
    const acc = accessFor(actor, ev);
    if (!acc.canReopen) throw forbidden("Bạn không có quyền mở lại hồ sơ này");
    const fl = finalLevel(ev);
    await bump(tx, id, version, {
      status: EvalStatus.PENDING_FINAL,
      currentLevel: fl,
      finalScore: null,
      finalPercent: null,
      classification: null,
      collectivePercent: null,
      individualAvgPercent: null,
      finalizedAt: null,
      finalizedById: null,
    });
    await tx.evaluationStep.update({ where: { id: stepAt(ev, fl)!.id }, data: { status: StepStatus.PENDING, actedAt: null } });
    await audit({
      actorId: actor.id,
      action: "evaluation.reopened",
      entityType: "Evaluation",
      entityId: id,
      before: { status: ev.status, finalScore: ev.finalScore, finalPercent: ev.finalPercent, classification: ev.classification },
      after: { status: "PENDING_FINAL" },
      reason,
    }, tx);
  });
}

/** Chuyển người duyệt giữa đợt (quản trị): chỉ bước chưa thực hiện, giữ lịch sử và lý do */
export async function reassignStep(admin: Actor, evaluationId: string, level: number, newApproverId: string, reason: string) {
  assertAdmin(admin);
  if (!reason?.trim()) throw invalid("Cần nhập lý do chuyển người duyệt");
  return prisma.$transaction(async (tx) => {
    const ev = await load(evaluationId, tx);
    const st = stepAt(ev, level);
    if (!st) throw notFound("Không có bước duyệt này");
    if (st.status === StepStatus.APPROVED && ev.status !== EvalStatus.RETURNED) throw invalid("Bước đã thực hiện, không thể chuyển");
    if (ev.status === EvalStatus.FINALIZED) throw invalid("Hồ sơ đã chốt");
    if (ev.subjectUserId === newApproverId) throw invalid("Xung đột quyền: không thể giao người duyệt chính là người được đánh giá");
    const u = await tx.user.findUnique({ where: { id: newApproverId } });
    if (!u || !u.active) throw invalid("Người duyệt mới không tồn tại hoặc đã bị khóa");
    await tx.evaluationStep.update({ where: { id: st.id }, data: { approverId: newApproverId } });
    await bump(tx, evaluationId, ev.version);
    await audit({ actorId: admin.id, action: "evaluation.step_reassigned", entityType: "Evaluation", entityId: evaluationId, before: { level, approverId: st.approverId, approver: st.approver.code }, after: { level, approverId: newApproverId, approver: u.code }, reason }, tx);
  });
}

// ───────── Xem chi tiết ─────────

export async function getEvaluationView(actor: Actor, id: string) {
  const ev = await load(id);
  const acc = accessFor(actor, ev);
  if (!acc.canView) throw notFound("Không tìm thấy hồ sơ"); // không tiết lộ sự tồn tại
  const fl = finalLevel(ev);
  const stages = acc.canSeeReviewScores ? [...new Set([0, ...ev.items.flatMap((i) => i.scores.map((s) => s.stage))])].sort((a, b) => a - b) : [0];
  const totals = stages.map((s) => ({ stage: s, ...pick(compute(ev, s)) }));
  const editTotals = acc.editStage !== null ? pick(compute(ev, acc.editStage)) : null;
  const awards = (ev.period.awardRules ?? []) as AwardRule[];
  let deptContext: { individualAvg: string | null; count: number; weight: number } | null = null;
  if (ev.kind === EvalKind.DEPARTMENT) {
    const ind = await deptIndividualAvg(prisma, ev.periodId, ev.snapDepartmentId);
    deptContext = { individualAvg: ind.avg?.toString() ?? null, count: ind.count, weight: ((ev.period.deptAggregation ?? {}) as { individualWeight?: number }).individualWeight ?? 0 };
  }
  const showFinal = acc.canSeeReviewScores;
  return {
    id: ev.id,
    kind: ev.kind,
    version: ev.version,
    status: ev.status,
    currentLevel: ev.currentLevel,
    finalLevel: fl,
    published: ev.published,
    returnReason: ev.returnReason,
    snapshot: ev.snapshot as Record<string, string | null>,
    period: { id: ev.period.id, name: ev.period.name, status: ev.period.status, submitDeadline: ev.period.submitDeadline },
    steps: ev.steps.map((s) => ({
      level: s.level,
      isFinal: s.isFinal,
      approver: s.approver,
      status: s.status,
      score: showFinal ? s.score?.toString() ?? null : null,
      comment: showFinal || s.status === StepStatus.RETURNED ? s.comment : null,
      actedAt: s.actedAt,
    })),
    items: ev.items.map((i) => ({
      criterionId: i.criterionId,
      code: i.criterion.code,
      name: i.criterion.name,
      description: i.criterion.description,
      evidenceSource: i.criterion.evidenceSource,
      maxScore: i.criterion.maxScore.toString(),
      weight: i.criterion.weight.toString(),
      method: i.criterion.method,
      params: i.criterion.params,
      allowNa: i.criterion.allowNa,
      decimals: i.criterion.decimals,
      naPolicy: i.criterion.naPolicy,
      requireEvidence: i.criterion.requireEvidence,
      scores: i.scores
        .filter((s) => stages.includes(s.stage))
        .map((s) => ({ stage: s.stage, input: s.input as ItemInput, score: s.score?.toString() ?? null, na: s.na, note: s.note })),
      editInput: acc.editStage !== null ? effectiveInputs(ev, acc.editStage)[i.criterionId] : null,
      editNote: acc.editStage !== null ? i.scores.find((s) => s.stage === acc.editStage)?.note ?? null : null,
    })),
    totals,
    editTotals,
    result: showFinal
      ? {
          selfScore: ev.selfScore?.toString() ?? null,
          finalScore: ev.finalScore?.toString() ?? null,
          finalPercent: ev.finalPercent?.toString() ?? null,
          collectivePercent: ev.collectivePercent?.toString() ?? null,
          individualAvgPercent: ev.individualAvgPercent?.toString() ?? null,
          classification: ev.classification,
          awards: ev.status === EvalStatus.FINALIZED ? proposeAwards(ev.kind, ev.finalPercent ? new Decimal(ev.finalPercent.toString()) : null, ev.classification, awards) : [],
        }
      : { selfScore: ev.selfScore?.toString() ?? null, finalScore: null, finalPercent: null, collectivePercent: null, individualAvgPercent: null, classification: null, awards: [] },
    deptContext,
    evidences: ev.evidences.map((e) => ({ id: e.id, criterionId: e.criterionId, fileName: e.fileName, size: e.size, createdAt: e.createdAt })),
    access: acc,
  };
}

function pick(r: ReturnType<typeof compute>) {
  return { total: r.total?.toString() ?? null, percent: r.percent?.toString() ?? null, totalMax: r.totalMax.toString(), complete: r.complete, errors: r.errors };
}

export type EvaluationView = Awaited<ReturnType<typeof getEvaluationView>>;

// ───────── Danh sách công việc ─────────

export type Place = "OFFICE" | "CLUSTER";

/**
 * Điều kiện lọc hồ sơ theo nơi làm việc (ảnh chụp lúc mở đợt):
 *  - CLUSTER (BCH — ngoài công trình): hồ sơ cá nhân bố trí tại Cụm công trình.
 *  - OFFICE (VP — văn phòng): hồ sơ cá nhân tại Văn phòng + mọi phiếu phòng ban.
 */
export async function placeWhere(place: Place): Promise<Prisma.EvaluationWhereInput> {
  const locs = await prisma.location.findMany({ where: { type: place === "CLUSTER" ? LocationType.CLUSTER : LocationType.OFFICE }, select: { id: true } });
  const ids = locs.map((l) => l.id);
  if (place === "CLUSTER") return { kind: EvalKind.INDIVIDUAL, snapLocationId: { in: ids } };
  return { OR: [{ kind: EvalKind.DEPARTMENT }, { kind: EvalKind.INDIVIDUAL, snapLocationId: { in: ids } }] };
}

/**
 * Quyền vào màn hình theo khối:
 *  - HĐQT: cả hai khối.
 *  - Mọi người: khối đúng nơi làm việc của mình (Văn phòng ↔ OFFICE, Khu vực/Cụm công trình ↔ CLUSTER).
 *  - Người duyệt/chốt/chấm: thêm khối kia khi đang được phân công ít nhất một hồ sơ/phiếu thuộc khối đó.
 */
export async function placeAccess(actor: Actor, place: Place): Promise<{ allowed: boolean; ownPlace: Place | null; reason: "board" | "own" | "assigned" | "denied" }> {
  const me = await prisma.user.findUnique({ where: { id: actor.id }, select: { location: { select: { type: true } } } });
  const ownPlace: Place | null = me ? (me.location.type === LocationType.CLUSTER ? "CLUSTER" : "OFFICE") : null;
  if (actor.roles.has(Role.BOARD)) return { allowed: true, ownPlace, reason: "board" };
  if (ownPlace === place) return { allowed: true, ownPlace, reason: "own" };
  const step = await prisma.evaluationStep.findFirst({ where: { approverId: actor.id, evaluation: { AND: [await placeWhere(place)] } }, select: { id: true } });
  return step ? { allowed: true, ownPlace, reason: "assigned" } : { allowed: false, ownPlace, reason: "denied" };
}

export async function myEvaluations(actor: Actor, place?: Place) {
  return prisma.evaluation.findMany({
    where: { subjectUserId: actor.id, kind: EvalKind.INDIVIDUAL, ...(place ? { AND: [await placeWhere(place)] } : {}) },
    include: { period: true },
    orderBy: { createdAt: "desc" },
  });
}

/** Hàng chờ theo bước: reviewer (cấp 1..n), final (chốt), dept (BĐH chấm phiếu phòng ban) */
export async function queue(actor: Actor, kind: "review" | "final" | "dept", opts: { all?: boolean; periodId?: string; place?: Place } = {}) {
  const stepWhere: Prisma.EvaluationStepWhereInput = { approverId: actor.id };
  if (kind === "review") Object.assign(stepWhere, { isFinal: false, level: { gte: 1 } });
  if (kind === "final") Object.assign(stepWhere, { isFinal: true });
  if (kind === "dept") Object.assign(stepWhere, { level: 0 });
  if (!opts.all) stepWhere.status = StepStatus.PENDING;
  const steps = await prisma.evaluationStep.findMany({
    where: {
      ...stepWhere,
      evaluation: {
        ...(kind === "dept" ? { kind: EvalKind.DEPARTMENT } : {}),
        ...(kind === "review" ? { kind: EvalKind.INDIVIDUAL } : {}),
        ...(opts.periodId ? { periodId: opts.periodId } : {}),
        period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED, PeriodStatus.PUBLISHED] } },
        // Trạng thái hồ sơ phải khớp bước đang chờ
        ...(!opts.all && kind !== "dept" ? { status: { in: [EvalStatus.IN_REVIEW, EvalStatus.PENDING_FINAL] } } : {}),
        ...(opts.place ? { AND: [await placeWhere(opts.place)] } : {}),
      },
    },
    include: { evaluation: { include: { period: true } } },
    orderBy: { evaluation: { submittedAt: "asc" } },
    take: 500,
  });
  return steps
    .filter((s) => opts.all || kind === "dept" || s.evaluation.currentLevel === s.level)
    .map((s) => ({
      evaluationId: s.evaluationId,
      level: s.level,
      stepStatus: s.status,
      status: s.evaluation.status,
      kind: s.evaluation.kind,
      period: s.evaluation.period.name,
      snapshot: s.evaluation.snapshot as Record<string, string | null>,
      selfScore: s.evaluation.selfScore?.toString() ?? null,
      submittedAt: s.evaluation.submittedAt,
    }));
}

// ───────── Quản trị chốt đợt (chốt thay các hồ sơ chưa xong) ─────────

export const NOT_SUBMITTED = "Không nộp hồ sơ";

/**
 * Chốt mọi hồ sơ/phiếu chưa chốt của đợt (quản trị, bắt buộc lý do, ghi nhật ký):
 *  - đã gửi (đang duyệt / chờ chốt): chốt theo điểm của cấp gần nhất (giữ nguyên số liệu cấp trước);
 *  - chưa gửi (nháp / bị trả): ghi "Không nộp hồ sơ", không điểm, không xếp loại.
 * Phiếu cá nhân trước, phiếu phòng ban sau (phiếu phòng ban dùng bình quân cá nhân đã chốt).
 */
export async function adminFinalizeRemaining(admin: Actor, periodId: string, reason: string) {
  const evs = await prisma.evaluation.findMany({
    where: { periodId, status: { not: EvalStatus.FINALIZED } },
    select: { id: true, kind: true },
    orderBy: { kind: "desc" }, // INDIVIDUAL trước DEPARTMENT
  });
  const out = { scored: 0, notSubmitted: 0 };
  const note = `[Quản trị chốt thay] ${reason}`;
  for (const { id } of [...evs.filter((e) => e.kind === EvalKind.INDIVIDUAL), ...evs.filter((e) => e.kind === EvalKind.DEPARTMENT)]) {
    await prisma.$transaction(async (tx) => {
      const ev = await load(id, tx);
      const now = new Date();
      if (ev.status === EvalStatus.DRAFT || ev.status === EvalStatus.RETURNED) {
        await bump(tx, id, ev.version, { status: EvalStatus.FINALIZED, finalScore: null, finalPercent: null, classification: NOT_SUBMITTED, finalizedAt: now, finalizedById: admin.id });
        await audit({ actorId: admin.id, action: "evaluation.admin_finalized", entityType: "Evaluation", entityId: id, after: { result: NOT_SUBMITTED }, reason }, tx);
        out.notSubmitted++;
        return;
      }
      const L = ev.currentLevel;
      await materializeStage(tx, ev, L, admin.id);
      const fresh = await load(id, tx);
      const r = compute(fresh, L);
      const rules = (ev.period.gradingRules ?? []) as GradingRule[];
      let percent = r.complete ? r.percent : null;
      let extra: Prisma.EvaluationUpdateManyMutationInput = {};
      if (ev.kind === EvalKind.DEPARTMENT) {
        const w = ((ev.period.deptAggregation ?? {}) as { individualWeight?: number }).individualWeight ?? 0;
        const ind = await deptIndividualAvg(tx, ev.periodId, ev.snapDepartmentId);
        percent = compositeDeptPercent(percent, ind.avg, w);
        extra = { collectivePercent: r.percent?.toString() ?? null, individualAvgPercent: ind.avg?.toString() ?? null };
      }
      const classification = percent === null ? NOT_SUBMITTED : classify(percent, rules);
      await bump(tx, id, fresh.version, {
        ...extra, status: EvalStatus.FINALIZED, finalScore: r.complete ? r.total?.toString() ?? null : null, finalPercent: percent?.toString() ?? null,
        classification, finalizedAt: now, finalizedById: admin.id,
      });
      const step = stepAt(fresh, L);
      if (step) await tx.evaluationStep.update({ where: { id: step.id }, data: { status: StepStatus.APPROVED, score: r.total?.toString() ?? null, comment: note, actedAt: now } });
      await audit({ actorId: admin.id, action: "evaluation.admin_finalized", entityType: "Evaluation", entityId: id, after: { level: L, percent: percent?.toString() ?? null, classification }, reason }, tx);
      out.scored++;
    });
  }
  return out;
}
