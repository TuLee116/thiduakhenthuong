/**
 * Phiếu TỰ LUẬN văn phòng — mẫu do quản trị tạo; quy trình 3 cấp:
 *   Cấp 1: đại diện Khối/Ban (lãnh đạo phòng ban) đề xuất & điền [entry 0] → gửi
 *   Cấp 2: BKS nhận sẵn = cấp 1, giữ nguyên hoặc điều chỉnh [entry 1] → gửi Lãnh đạo (hoặc chốt nếu đợt không có cấp 3)
 *   Cấp 3: Lãnh đạo nhận sẵn = cấp 2, được điều chỉnh như BKS [entry 2] → chốt (kết quả = cột Lãnh đạo), trả lại BKS được.
 *  Phiếu cá nhân (USER): người được phân công chấm · Phiếu tập thể (BLOCK): chính Khối/Ban đó.
 *  Kiêm nhiệm (≥ 2 người chấm): MỖI NGƯỜI 1 PHIẾU RIÊNG, điểm chung = Σ trọng số × % điểm (essay-parts.ts).
 */
import { checkWithdraw } from "./proposals";
import { EvalStatus, PeriodStatus, type EssaySheet, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { assertAdmin, canAdmin, type Actor, viewAdmin } from "@/lib/auth";
import { loginId } from "@/lib/email";
import { canSeePeriod, isSimPeriod, periodScope } from "@/lib/demo";
import { BY_ROLE, assessorWhere, flowAccess, holdsLevel, isAssessor, isLevel2, isLevel3, level1Only, levelLabel, stageView } from "@/lib/levels";
import { viewScope } from "./access";
import { applyEssayTemplate, contentMode } from "./period-content";
import { evaluatorsOf, isAssigned, sheetAssessors } from "./assignments";
import { assignedWithWeights, essayWeights, syncEssayParts } from "./essay-parts";
import { weightedScore } from "@/lib/work-parts";
import { MERGED, gateAccess, groupOf, groupsBy, isMerged, partWeight, type Grp } from "@/lib/merge-parts";
import { classifyEssay, computeEssay, essayChanged, essaySections, mergeEssayInputs, essayConfigSchema, essayInputSchema, type EssayConfig, type EssayInput, type EssayKind } from "@/server/kpi/essay";

/** Trạng thái chậm nhất đứng trước (điểm chung kiêm nhiệm theo phiếu chậm nhất) */
const ORDER: EvalStatus[] = [EvalStatus.DRAFT, EvalStatus.RETURNED, EvalStatus.IN_REVIEW, EvalStatus.PENDING_FINAL, EvalStatus.FINALIZED];
const STAGE_OF: Partial<Record<EvalStatus, number>> = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 1, PENDING_FINAL: 2 };

// ───────── Mẫu ─────────
export const essayTemplateSchema = z.object({
  code: z.string().trim().min(2).max(30).transform((x) => x.toUpperCase()),
  name: z.string().trim().min(3).max(200),
  kind: z.enum(["INDIVIDUAL", "UNIT"]),
  config: essayConfigSchema,
});


/** Mẫu đã dùng ở đợt đã mở → khóa (phiếu đã chụp cấu hình), muốn sửa: lưu thành mẫu mới */
async function lockedBy(id: string) {
  return prisma.period.count({ where: { status: { not: PeriodStatus.DRAFT }, OR: [{ essayIndividualTemplateId: id }, { essayUnitTemplateId: id }] } });
}

export async function saveEssayTemplate(admin: Actor, id: string | null, input: unknown) {
  assertAdmin(admin);
  const parsed = essayTemplateSchema.safeParse(input);
  if (!parsed.success) { const i = parsed.error.issues[0]; throw invalid(`Mẫu chưa hợp lệ: ${i?.message ?? "dữ liệu sai"}${i?.path?.length ? ` (${i.path.join(".")})` : ""}`); }
  const d = parsed.data;
  if (id) {
    const cur = await prisma.essayTemplate.findUnique({ where: { id } });
    if (!cur) throw notFound();
    if (await lockedBy(id)) throw invalid("Mẫu đã dùng ở đợt đã mở — không sửa được. Đổi mã để lưu thành mẫu mới.");
    if (cur.kind !== d.kind && (await prisma.period.count({ where: { OR: [{ essayIndividualTemplateId: id }, { essayUnitTemplateId: id }] } }))) throw invalid("Mẫu đang được chọn ở đợt — không đổi loại được");
  }
  if (await prisma.essayTemplate.findFirst({ where: { code: d.code, ...(id ? { id: { not: id } } : {}) } })) throw invalid(`Mã mẫu ${d.code} đã có`);
  const data = { code: d.code, name: d.name, kind: d.kind, config: d.config as unknown as Prisma.InputJsonValue };
  const t = id ? await prisma.essayTemplate.update({ where: { id }, data }) : await prisma.essayTemplate.create({ data });
  await audit({ actorId: admin.id, action: id ? "essay.template_updated" : "essay.template_created", entityType: "EssayTemplate", entityId: t.id, after: { code: d.code, name: d.name, kind: d.kind } });
  return { id: t.id };
}

export async function deleteEssayTemplate(admin: Actor, id: string) {
  assertAdmin(admin);
  if (await lockedBy(id)) throw invalid("Mẫu đã dùng ở đợt đã mở — xoá đợt trước (hoặc giữ lại để tra cứu)");
  await prisma.$transaction([
    prisma.period.updateMany({ where: { essayIndividualTemplateId: id }, data: { essayIndividualTemplateId: null } }),
    prisma.period.updateMany({ where: { essayUnitTemplateId: id }, data: { essayUnitTemplateId: null } }),
    prisma.essayTemplate.delete({ where: { id } }),
  ]);
  await audit({ actorId: admin.id, action: "essay.template_deleted", entityType: "EssayTemplate", entityId: id });
}

/** Chọn mẫu tự luận cho đợt (đang cấu hình) */
export async function savePeriodEssay(admin: Actor, periodId: string, input: { individualId: string | null; unitId: string | null }) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  const mode = contentMode(p, "mẫu tự luận");
  for (const [id, kind] of [[input.individualId, "INDIVIDUAL"], [input.unitId, "UNIT"]] as const)
    if (id && (await prisma.essayTemplate.findUnique({ where: { id } }))?.kind !== kind) throw invalid("Mẫu tự luận không đúng loại");
  await prisma.$transaction(async (tx) => {
    if (mode === "paused") {
      if (input.individualId !== p.essayIndividualTemplateId) await applyEssayTemplate(tx, p, "USER", input.individualId);
      if (input.unitId !== p.essayUnitTemplateId) await applyEssayTemplate(tx, p, "BLOCK", input.unitId);
    }
    await tx.period.update({ where: { id: periodId }, data: { essayIndividualTemplateId: input.individualId, essayUnitTemplateId: input.unitId, version: { increment: 1 } } });
    await audit({ actorId: admin.id, action: "period.essay_saved", entityType: "Period", entityId: periodId, before: { individualId: p.essayIndividualTemplateId, unitId: p.essayUnitTemplateId }, after: { ...input, paused: mode === "paused" } }, tx);
  }, { timeout: 120_000 });
}


// ───────── Phiếu ─────────
type Loaded = EssaySheet & { entries: { stage: number; input: Prisma.JsonValue; byUserId: string | null }[]; period: { id: string; name: string; status: PeriodStatus; paused: boolean; isDemo: boolean; code: string } };
type Snap = { name: string; code?: string; position?: string; department?: string; block: string; template: { code: string; name: string; kind: EssayKind } };

async function load(id: string): Promise<Loaded & { grp: Grp | null }> {
  const s = await prisma.essaySheet.findUnique({ where: { id }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  if (!s) throw notFound("Không tìm thấy phiếu tự luận");
  return { ...s, grp: s.subjectType === "USER" ? groupOf(await prisma.essaySheet.findMany({ where: { periodId: s.periodId, subjectType: "USER", subjectId: s.subjectId }, select: { id: true, status: true, createdAt: true } })) : null };
}
type Db = Pick<Prisma.TransactionClient, "essaySheet" | "essayEntry" | "user">;
const keyOf = (x: { periodId: string; subjectType: string; subjectId: string }) => `${x.periodId}|${x.subjectType}|${x.subjectId}`;
/** Nhóm kiêm nhiệm của các phiếu cá nhân (theo người + đợt) */
async function groupsFor(rows: { periodId: string; subjectType: string; subjectId: string }[]) {
  const users = rows.filter((x) => x.subjectType === "USER");
  if (!users.length) return new Map<string, Grp | null>();
  const sibs = await prisma.essaySheet.findMany({ where: { subjectType: "USER", periodId: { in: [...new Set(users.map((x) => x.periodId))] }, subjectId: { in: [...new Set(users.map((x) => x.subjectId))] } }, select: { id: true, status: true, createdAt: true, periodId: true, subjectType: true, subjectId: true } });
  return groupsBy(sibs, keyOf);
}
/** Số liệu Cấp 1 gộp của nhóm kiêm nhiệm + ghi chú ai chấm bao nhiêu */
async function mergedL1(db: Db, s: { periodId: string; subjectId: string; config: Prisma.JsonValue }) {
  const sibs = await db.essaySheet.findMany({ where: { periodId: s.periodId, subjectType: "USER", subjectId: s.subjectId }, select: { id: true, weight: true, assessorId: true, entries: { where: { stage: 0 }, select: { input: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const names = new Map((await db.user.findMany({ where: { id: { in: sibs.map((x) => x.assessorId) } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
  return mergeEssayInputs(cfgOf(s), sibs.map((x) => ({ name: names.get(x.assessorId) ?? "—", weight: partWeight(x, sibs.length), input: x.entries[0] ? essayInputSchema.parse(x.entries[0].input) : null })));
}
async function writeMerged(db: Db, primaryId: string, s: { periodId: string; subjectId: string; config: Prisma.JsonValue }) {
  const { input } = await mergedL1(db, s);
  const data = { ...input, [MERGED]: true } as Prisma.InputJsonValue;
  await db.essayEntry.upsert({ where: { sheetId_stage: { sheetId: primaryId, stage: 1 } }, create: { sheetId: primaryId, stage: 1, input: data }, update: { input: data, byUserId: null } });
  await db.essaySheet.update({ where: { id: primaryId }, data: { version: { increment: 1 } } });
}
const cfgOf = (s: { config: Prisma.JsonValue }) => s.config as unknown as EssayConfig;
const entryOf = (s: Loaded, stage: number): EssayInput | null => { const e = s.entries.find((x) => x.stage === stage); return e ? essayInputSchema.parse(e.input) : null; };
const canViewAll = (a: Actor) => !!a.seesAllResults || a.isOwner || canAdmin(a, "any");

export function essayAccess(a: Actor, s: Pick<EssaySheet, "id" | "status" | "assessorId" | "assessorIds" | "reviewerId" | "approverId" | "subjectType" | "subjectId"> & { period: { status: PeriodStatus; isDemo: boolean; code: string; paused?: boolean } }, grp?: Grp | null) {
  const live = (s.period.status === PeriodStatus.OPEN || s.period.status === PeriodStatus.CLOSED) && !s.period.paused;
  const f = flowAccess(a, s, { live, isSubject: s.subjectType === "USER" && s.subjectId === a.id });
  // Kiêm nhiệm: Cấp 2/3 chỉ thao tác trên phiếu chính (đã gộp), khi đủ phiếu Cấp 1
  return gateAccess({ ...f, view: canSeePeriod(a, s.period) && stageView(a, s, { l1: isAssessor(a, s), admin: viewAdmin(a), wide: canViewAll(a) }), canReopen: s.status === EvalStatus.FINALIZED && live && canAdmin(a, "dot-xet") }, grp, s.id);
}

export async function getEssayView(actor: Actor, id: string, opts: { part?: boolean } = {}) {
  let s = await load(id);
  // Kiêm nhiệm đã gộp: phiếu của người chấm khác (hoặc ?ban=cap1) = BẢN CHẤM CẤP 1 ĐỘC LẬP, chỉ xem
  const partMode = !!s.grp?.ready && (opts.part || (s.id !== s.grp.primaryId && !isAssessor(actor, s)));
  // Nhóm đã đủ phiếu Cấp 1 nhưng phiếu chính chưa gộp (dữ liệu cũ) → gộp ngay cho BKS
  if (!partMode && s.grp?.ready && s.grp.primaryId === s.id && s.status === EvalStatus.IN_REVIEW && !isMerged(s.entries.find((e) => e.stage === 1)?.input)) {
    await prisma.$transaction((tx) => writeMerged(tx, s.id, s));
    s = await load(id);
  }
  const acc0 = essayAccess(actor, s, s.grp);
  const acc = partMode ? { ...acc0, myTurn: false, edit: false, editStage: null, canSubmit: false, canForward: false, canFinalize: false, canReturn: false, canReopen: false } : acc0;
  if (!acc.view) throw forbidden("Bạn không có quyền xem phiếu này");
  const cfg = cfgOf(s);
  // Cấp 1 không thấy cột / điểm BKS duyệt
  const l1 = partMode || level1Only(actor, s, canViewAll(actor) && canSeePeriod(actor, s.period));
  // Cột Lãnh đạo: phiếu đã tới / qua bước Lãnh đạo mà chưa có cột này (gửi trước khi Lãnh đạo được chấm) → lấy điểm BKS
  const e2 = entryOf(s, 2) ?? (s.approverId !== null && (s.status === EvalStatus.PENDING_FINAL || s.status === EvalStatus.FINALIZED) ? entryOf(s, 1) : null);
  const inputs = [entryOf(s, 0), l1 ? null : entryOf(s, 1), l1 ? null : e2];
  // Phiếu gộp (BKS / Lãnh đạo): cột Cấp 1 = số liệu gộp; rê chuột xem ai chấm bao nhiêu
  const merged = !!s.grp && s.grp.primaryId === s.id && s.grp.ready && !l1;
  let l1By: Record<string, string> | null = null;
  if (merged) { const m = await mergedL1(prisma, s); inputs[0] = m.input; l1By = m.by; }
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set([s.assessorId, ...s.assessorIds]), s.reviewerId, ...(s.approverId ? [s.approverId] : [])] } }, select: { id: true, fullName: true, email: true, code: true } });
  const who = (uid: string, level?: 2 | 3) => { if (uid === BY_ROLE && level) return levelLabel(level); const u = people.find((x) => x.id === uid); return u ? `${u.fullName}${u.email ? ` (${loginId(u.email)})` : ""}` : "—"; };
  return {
    id: s.id, version: s.version, status: s.status, stage: STAGE_OF[s.status] ?? 1, returnReason: s.returnReason, period: s.period, subjectType: s.subjectType,
    snapshot: s.snapshot as unknown as Snap, config: cfg, stages: [0, 1, 2].map((k) => ({ stage: k, input: inputs[k], result: inputs[k] ? computeEssay(cfg, inputs[k]) : null })),
    changed: essayChanged(cfg, inputs[0], inputs[1]), changed3: essayChanged(cfg, inputs[1], inputs[2]), access: acc, visibleStages: l1 ? [0] : s.approverId !== null ? [0, 1, 2] : [0, 1],
    group: await essayGroup(actor, s, merged, acc.waiting, partMode), l1By, merged,
    people: { assessor: [...new Set([s.assessorId, ...s.assessorIds])].map((x) => who(x)).join(" · "), reviewer: who(s.reviewerId, 2), approver: s.approverId !== null ? who(s.approverId, 3) : null },
  };
}

/** Kiêm nhiệm: các phiếu cùng người cùng đợt (mỗi người chấm 1 phiếu) + điểm chung có trọng số */
async function essayGroup(actor: Actor, s: Loaded & { grp: Grp | null }, merged: boolean, waiting: boolean, part = false) {
  if (s.subjectType !== "USER") return null;
  const sibs = await prisma.essaySheet.findMany({ where: { periodId: s.periodId, subjectType: "USER", subjectId: s.subjectId }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  if (sibs.length < 2 && s.weight === null) return null;
  const w = (x: { weight: Prisma.Decimal | null }) => Math.round((x.weight === null ? 100 / sibs.length : Number(x.weight)) * 100) / 100;
  const names = new Map((await prisma.user.findMany({ where: { id: { in: sibs.map((x) => x.assessorId) } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
  const viewerL1 = level1Only(actor, s, canViewAll(actor) && canSeePeriod(actor, s.period));
  // Điểm Cấp 1 từng người chấm
  const parts = sibs.map((x) => ({ id: x.id, current: x.id === s.id, assessor: names.get(x.assessorId) ?? "—", weight: w(x), status: x.status, percent: entryOf(x, 0) ? computeEssay(cfgOf(x), entryOf(x, 0)).percent : null, canOpen: essayAccess(actor, x, s.grp).view }));
  const coverage = Math.round(parts.reduce((t, x) => t + x.weight, 0) * 100) / 100;
  // Đã gộp: điểm chung = phiếu gộp (BKS) · chưa gộp / Cấp 1: Σ trọng số × % Cấp 1 từng phiếu
  const prim = s.grp ? sibs.find((x) => x.id === s.grp!.primaryId) : null;
  // Người chấm Cấp 1 (kiêm nhiệm): chỉ thấy phiếu mình chấm — không thấy điểm / tên người chấm khác, không có điểm chung
  if (viewerL1) {
    const mine = parts.filter((x) => isAssessor(actor, sibs.find((y) => y.id === x.id)!));
    return { parts: mine, coverage, percent: null, classification: null, weight: w(s), primaryId: s.grp?.primaryId ?? s.id, ready: s.grp?.ready ?? false, merged, waiting, part, hidden: parts.length - mine.length };
  }
  const pm = prim && isMerged(prim.entries.find((e) => e.stage === 1)?.input) ? computeEssay(cfgOf(prim), entryOf(prim, 2) ?? entryOf(prim, 1)).percent : null;
  const percent = pm ?? (coverage >= 99.9 ? weightedScore(parts.map((x) => ({ weight: x.weight, a: x.percent }))) : null);
  return { parts, coverage, percent, classification: classifyEssay(cfgOf(s), percent), weight: w(s), primaryId: s.grp?.primaryId ?? s.id, ready: s.grp?.ready ?? false, merged, waiting, part, hidden: 0 };
}

export async function saveEssaySheet(actor: Actor, id: string, version: number, input: unknown) {
  const s = await load(id);
  const acc = essayAccess(actor, s, s.grp);
  if (!acc.edit || acc.editStage === null) throw forbidden("Phiếu không ở bước của bạn hoặc đợt đã đóng");
  const data = { ...essayInputSchema.parse(input), ...(s.grp && acc.editStage === 1 ? { [MERGED]: true } : {}) };
  const cfg = cfgOf(s);
  for (const q of cfg.sections.flatMap((x) => x.questions)) {
    const sc = data.answers[q.id]?.score;
    if (sc !== null && sc !== undefined && (q.type === "TEXT" || sc > (q.max ?? 0))) throw invalid(`Câu ${q.id}: điểm không hợp lệ (tối đa ${q.max ?? 0})`);
  }
  await prisma.$transaction(async (tx) => {
    const r = await tx.essaySheet.updateMany({ where: { id, version }, data: { version: { increment: 1 } } });
    if (!r.count) throw conflict();
    await tx.essayEntry.upsert({
      where: { sheetId_stage: { sheetId: id, stage: acc.editStage! } },
      create: { sheetId: id, stage: acc.editStage!, input: data as Prisma.InputJsonValue, byUserId: actor.id },
      update: { input: data as Prisma.InputJsonValue, byUserId: actor.id },
    });
  });
  return { version: version + 1 };
}

async function move(actor: Actor, id: string, version: number, fn: (s: Loaded, acc: ReturnType<typeof essayAccess>) => { to: EvalStatus; copy?: boolean; copy12?: boolean; data?: Prisma.EssaySheetUpdateManyMutationInput; action: string; reason?: string }) {
  const s = await load(id);
  const m = fn(s, essayAccess(actor, s, s.grp));
  await prisma.$transaction(async (tx) => {
    const r = await tx.essaySheet.updateMany({ where: { id, version, status: s.status }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    if (!r.count) throw conflict();
    if (m.copy12) {
      // BKS gửi Lãnh đạo: cột Lãnh đạo nhận sẵn điểm BKS (Lãnh đạo chỉnh như BKS)
      const from = (entryOf(s, 1) ?? { answers: {} }) as Prisma.InputJsonValue;
      await tx.essayEntry.upsert({ where: { sheetId_stage: { sheetId: id, stage: 2 } }, create: { sheetId: id, stage: 2, input: from }, update: { input: from, byUserId: null } });
    }
    if (s.grp && !m.copy) {
      // Cấp 2/3 trên phiếu gộp → áp cho mọi phiếu của nhóm
      await tx.essaySheet.updateMany({ where: { id: { in: s.grp.ids.filter((x) => x !== id) } }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    } else if (s.grp) {
      // Cấp 1 gửi phiếu của mình: đủ mọi phiếu → gộp vào phiếu chính cho BKS
      const left = await tx.essaySheet.count({ where: { id: { in: s.grp.ids }, status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] } } });
      if (!left) await writeMerged(tx, s.grp.primaryId, s);
    } else if (m.copy) {
      const from = (entryOf(s, 0) ?? { answers: {} }) as Prisma.InputJsonValue;
      await tx.essayEntry.upsert({ where: { sheetId_stage: { sheetId: id, stage: 1 } }, create: { sheetId: id, stage: 1, input: from }, update: { input: from, byUserId: null } });
    }
    await audit({ actorId: actor.id, action: m.action, entityType: "EssaySheet", entityId: id, before: { status: s.status }, after: { status: m.to }, reason: m.reason }, tx);
  });
}

export const submitEssay = (a: Actor, id: string, v: number) => move(a, id, v, (s, acc) => {
  if (!acc.canSubmit) throw forbidden();
  const miss = computeEssay(cfgOf(s), entryOf(s, 0)).missing;
  if (miss.length) throw invalid(`Còn ${miss.length} câu chưa điền: ${miss.slice(0, 12).join(", ")}${miss.length > 12 ? "…" : ""}`);
  return { to: EvalStatus.IN_REVIEW, copy: true, data: { stage: 1, submittedAt: new Date(), returnReason: null }, action: "essay.submitted" };
});
export const forwardEssay = (a: Actor, id: string, v: number, comment?: string) => move(a, id, v, (s, acc) => {
  if (!acc.canForward) throw forbidden();
  const miss = computeEssay(cfgOf(s), entryOf(s, 1)).missing;
  if (miss.length) throw invalid(`Cấp 2 còn ${miss.length} câu trống: ${miss.slice(0, 12).join(", ")}`);
  return { to: EvalStatus.PENDING_FINAL, copy12: true, data: { stage: 2 }, action: "essay.forwarded", reason: comment };
});
export const finalizeEssay = (a: Actor, id: string, v: number, comment?: string) => move(a, id, v, (_s, acc) => {
  if (!acc.canFinalize) throw forbidden();
  return { to: EvalStatus.FINALIZED, data: { finalizedAt: new Date() }, action: "essay.finalized", reason: comment };
});
export const returnEssay = (a: Actor, id: string, v: number, reason: string) => move(a, id, v, (s, acc) => {
  if (!acc.canReturn) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do trả lại");
  if (s.status === EvalStatus.PENDING_FINAL) return { to: EvalStatus.IN_REVIEW, data: { stage: 1, returnReason: reason.trim() }, action: "essay.returned_to_bks", reason };
  return { to: EvalStatus.RETURNED, data: { stage: 0, returnReason: reason.trim() }, action: "essay.returned", reason };
});
export const reopenEssay = (a: Actor, id: string, v: number, reason: string) => move(a, id, v, (_s, acc) => {
  if (!acc.canReopen) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do mở lại");
  return { to: EvalStatus.IN_REVIEW, data: { stage: 1, finalizedAt: null }, action: "essay.reopened", reason };
});

// ───────── Đề xuất (đại diện Khối/Ban) ─────────
async function assertBlockRep(actor: Actor, blockId: string) {
  if (!(await prisma.unitRep.findFirst({ where: { unit: "BLOCK", unitId: blockId, userId: actor.id } }))) throw forbidden("Bạn không phải đại diện của Khối/Ban này");
}

export async function proposeEssay(actor: Actor, periodId: string, subjectType: "USER" | "BLOCK", subjectId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN || p.paused) throw invalid("Đợt không mở để đề xuất");
  const tplId = subjectType === "USER" ? p.essayIndividualTemplateId : p.essayUnitTemplateId;
  if (!tplId) throw invalid(subjectType === "USER" ? "Đợt không dùng phiếu tự luận cá nhân" : "Đợt không dùng phiếu tập thể phòng ban");
  const tpl = await prisma.essayTemplate.findUniqueOrThrow({ where: { id: tplId } });
  let blockId: string, snapshot: Snap, assessorIds = [actor.id], evs: string[] = [];
  if (subjectType === "USER") {
    // Cá nhân: chỉ người được PHÂN CÔNG chấm người này (kiêm nhiệm: 2–3 người chấm chung 1 phiếu)
    if (!(await isAssigned(actor.id, subjectId))) throw forbidden("Bạn không được phân công chấm người này");
    assessorIds = await sheetAssessors(subjectId, actor.id);
    evs = (await evaluatorsOf([subjectId])).get(subjectId) ?? [];
    const u = await prisma.user.findUnique({ where: { id: subjectId }, include: { department: { include: { block: true } }, position: true, location: { select: { type: true } }, _count: { select: { projects: true } } } });
    if (!u || !u.active || u.isDemo !== isSimPeriod(p)) throw notFound();
    if ((u.siteId || u._count.projects > 0 || u.location.type === "CLUSTER") && p.bchKpiTemplateId) throw invalid("Người này làm ở công trường — đợt này chấm bằng KPI cá nhân theo chức danh");
    if (await prisma.bchKpiSheet.findFirst({ where: { periodId, userId: subjectId } })) throw conflict("Người này đã có phiếu KPI chức danh trong đợt");
    blockId = u.department.blockId;
    snapshot = { name: u.fullName, code: u.code, position: u.titleText || u.position.name, department: u.department.isDirect ? `Trực thuộc ${u.department.block.name}` : u.department.name, block: u.department.block.name, template: { code: tpl.code, name: tpl.name, kind: "INDIVIDUAL" } };
  } else {
    const b = await prisma.block.findUnique({ where: { id: subjectId } });
    if (!b) throw notFound();
    blockId = b.id;
    snapshot = { name: b.name, code: b.code, block: b.name, template: { code: tpl.code, name: tpl.name, kind: "UNIT" } };
  }
  if (subjectType === "BLOCK") await assertBlockRep(actor, blockId); // tập thể phòng ban: đại diện Khối/Ban
  const config = essayConfigSchema.parse(tpl.config);
  const base = { periodId, subjectType, subjectId, blockId, config: config as unknown as Prisma.InputJsonValue, snapshot: snapshot as unknown as Prisma.InputJsonValue, reviewerId: BY_ROLE, approverId: BY_ROLE }; // cấp 2/3 theo vai trò
  const ids = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`essay:${periodId}:${subjectType}:${subjectId}`}))`; // chống đề xuất trùng cùng lúc
    if (subjectType === "USER" && evs.length > 1) {
      // Kiêm nhiệm: mỗi người chấm 1 phiếu riêng — tách phiếu chấm chung cũ, tạo phiếu cho người còn thiếu
      await syncEssayParts(tx, [subjectId], { assessors: true });
      const have = await tx.essaySheet.findMany({ where: { periodId, subjectType, subjectId }, select: { assessorIds: true } });
      const ws = essayWeights(evs.length, (await assignedWithWeights(tx, [subjectId])).get(subjectId)?.ws);
      const todo = evs.map((e, i) => ({ e, w: ws[i] })).filter((x) => !have.some((h) => h.assessorIds.includes(x.e)));
      if (!todo.length) throw conflict("Người này đã có phiếu tự luận trong đợt");
      const out = [];
      for (const x of todo) out.push((await tx.essaySheet.create({ data: { ...base, assessorId: x.e, assessorIds: [x.e], weight: x.w } })).id);
      return out;
    }
    if (await tx.essaySheet.findFirst({ where: { periodId, subjectType, subjectId } })) throw conflict("Đã có phiếu trong đợt");
    return [(await tx.essaySheet.create({ data: { ...base, assessorId: actor.id, assessorIds } })).id];
  });
  const mine = (await prisma.essaySheet.findFirst({ where: { periodId, subjectType, subjectId, assessorIds: { has: actor.id } }, select: { id: true } }))?.id ?? ids[0];
  await audit({ actorId: actor.id, action: "proposal.essay_created", entityType: "EssaySheet", entityId: mine, after: { subjectType, subjectId, parts: ids.length } });
  return { id: mine, parts: ids.length };
}

export async function withdrawEssay(actor: Actor, id: string, force = false) {
  const s = await load(id);
  if (!isAssessor(actor, s)) throw forbidden();
  // Kiêm nhiệm: bỏ đề xuất = bỏ mọi phiếu của người này (cùng quy tắc phiếu KPI cá nhân)
  const all = await prisma.essaySheet.findMany({ where: { periodId: s.periodId, subjectType: s.subjectType, subjectId: s.subjectId }, include: { entries: { select: { id: true } } } });
  checkWithdraw(actor, all, force);
  await prisma.essaySheet.deleteMany({ where: { id: { in: all.map((x) => x.id) } } });
  await audit({ actorId: actor.id, action: "proposal.essay_withdrawn", entityType: "EssaySheet", entityId: id, before: { parts: all.length, hadData: all.some((x) => x.entries.length > 0) } });
}

// ───────── Danh sách ─────────
export async function listEssaySheets(actor: Actor, periodId?: string) {
  const all = canViewAll(actor);
  const sheets = await prisma.essaySheet.findMany({
    where: { ...(periodId ? { periodId } : {}), ...(all ? { period: periodScope(actor) } : { OR: [assessorWhere(actor.id), { reviewerId: actor.id }, { approverId: actor.id }, ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE }] : [])] }) },
    include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } },
    orderBy: [{ period: { startDate: "desc" } }, { subjectType: "desc" }, { createdAt: "asc" }],
  });
  const groups = await groupsFor(sheets);
  // Kiêm nhiệm: người chấm thấy phiếu của mình; BKS / Lãnh đạo / người xem chỉ thấy 1 dòng = phiếu gộp
  return sheets.filter((s) => { const g = groups.get(keyOf(s)); return (!g || g.primaryId === s.id || isAssessor(actor, s)) && essayAccess(actor, s, g ?? null).view; }).map((s) => {
    const g = groups.get(keyOf(s)) ?? null;
    const acc = essayAccess(actor, s, g);
    const cfg = cfgOf(s);
    const l1 = level1Only(actor, s, all && canSeePeriod(actor, s.period));
    const r0 = computeEssay(cfg, (l1 ? null : entryOf(s, 2) ?? entryOf(s, 1)) ?? entryOf(s, 0)); // Cấp 1 chỉ thấy điểm cột của mình
    const waitMerge = !!g && !l1 && !isMerged(s.entries.find((e) => e.stage === 1)?.input); // dòng gộp chưa đủ phiếu
    const r = waitMerge ? { ...r0, total: null, percent: null, classification: null } : r0;
    return { merge: g ? { n: g.n, merged: !l1, waiting: !g.ready } : null, id: s.id, period: s.period, status: s.status, stage: STAGE_OF[s.status] ?? 1, subjectType: s.subjectType, snapshot: s.snapshot as unknown as Snap, total: r.total, max: r.max, percent: r.percent, classification: r.classification, official: s.status === EvalStatus.FINALIZED, myTurn: acc.myTurn,
      role: isAssessor(actor, s) ? "Cấp 1" : holdsLevel(actor, s.reviewerId, 2) ? "Cấp 2 – BKS" : holdsLevel(actor, s.approverId, 3) ? "Cấp 3 – Lãnh đạo" : null };
  });
}

/** Phiếu tự luận đến lượt mình (cấp 1 điền / cấp 2 duyệt / cấp 3 xác nhận) */
export async function myEssayTasks(actor: Actor) {
  const rows0 = await prisma.essaySheet.findMany({ select: { id: true, status: true, snapshot: true, subjectType: true, subjectId: true, periodId: true }, where: { OR: [{ ...assessorWhere(actor.id), status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] } }, { NOT: { subjectType: "USER", subjectId: actor.id }, OR: [{ reviewerId: actor.id, status: EvalStatus.IN_REVIEW }, { approverId: actor.id, status: EvalStatus.PENDING_FINAL },
    ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE, status: EvalStatus.IN_REVIEW }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE, status: EvalStatus.PENDING_FINAL }] : [])] }], period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } } });
  // Kiêm nhiệm: việc Cấp 2/3 chỉ có ở phiếu chính khi đủ phiếu Cấp 1
  const groups = await groupsFor(rows0);
  const rows = rows0.filter((r) => { const g = groups.get(keyOf(r)); return !g || r.status === EvalStatus.DRAFT || r.status === EvalStatus.RETURNED || (g.primaryId === r.id && g.ready); });
  return rows.map((r) => ({ id: r.id, status: r.status, name: (r.snapshot as unknown as Snap).name, unit: r.subjectType === "BLOCK" }));
}
export async function hasEssayAccess(actor: Actor) {
  if (canViewAll(actor)) return (await prisma.essaySheet.count({ where: { period: periodScope(actor) } })) > 0;
  return (await prisma.essaySheet.count({ where: { OR: [assessorWhere(actor.id), { reviewerId: actor.id }, { approverId: actor.id }, ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE }] : [])] } })) > 0;
}

/** Tổng hợp phiếu tự luận của đợt (theo phạm vi xem): % điểm, xếp loại, xếp hạng trong từng loại (cá nhân / tập thể) */
export async function essaySummary(actor: Actor, periodId: string) {
  const vs = await viewScope(actor);
  if (!vs.all && !vs.blockIds.length && !vs.assigned) return { rows: [], totals: { sheets: 0, finalized: 0 }, sectionMeta: { USER: [] as { title: string; max: number }[], BLOCK: [] as { title: string; max: number }[] } };
  // Xếp hạng trên toàn công ty (như KPI cụm / KPI chức danh), rồi mới lọc theo đơn vị được giao
  const sheets = await prisma.essaySheet.findMany({ where: { periodId }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  const wide = vs.all || canViewAll(actor);
  const names = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(sheets.map((x) => x.assessorId))] } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
  const one = sheets.map((s) => {
    const l1 = !wide && !holdsLevel(actor, s.reviewerId, 2) && !holdsLevel(actor, s.approverId, 3); // Cấp 1 chỉ thấy điểm cột Cấp 1
    const inp = (l1 ? null : entryOf(s, 2) ?? entryOf(s, 1)) ?? entryOf(s, 0);
    const r = computeEssay(cfgOf(s), inp);
    const sec = essaySections(cfgOf(s), s.entries.length ? inp : null).map((x) => x.score);
    return { s, sec, r: s.entries.length ? r : { ...r, total: null, percent: null, classification: null } }; // chưa điền → chưa có điểm
  });
  // Gộp theo người: kiêm nhiệm (mỗi người chấm 1 phiếu) → % điểm chung = Σ trọng số × % từng phiếu
  const groups = new Map<string, typeof one>();
  one.forEach((x) => { const k = `${x.s.subjectType}|${x.s.subjectId}`; groups.set(k, [...(groups.get(k) ?? []), x]); });
  const rows = [...groups.values()].map((list) => {
    const n = list.length;
    const grp = groupOf(list.map((x) => x.s));
    const main = (grp && list.find((x) => x.s.id === grp.primaryId)) || list[0];
    const w = (x: (typeof list)[number]) => Math.round((x.s.weight === null ? 100 / n : Number(x.s.weight)) * 100) / 100;
    const coverage = Math.round(list.reduce((t, x) => t + w(x), 0) * 100) / 100;
    const complete = coverage >= 99.9, multi = n > 1 || !complete;
    const mineSheet = list.find((x) => isAssessor(actor, x.s));
    // Đã gộp (đủ phiếu Cấp 1, BKS duyệt phiếu gộp): kết quả = phiếu gộp
    const mergedR = grp && isMerged(main.s.entries.find((e) => e.stage === 1)?.input) && (wide || !mineSheet || !level1Only(actor, mineSheet.s, false)) ? computeEssay(cfgOf(main.s), entryOf(main.s, 2) ?? entryOf(main.s, 1)) : null;
    // Người chấm (không xem toàn bộ): chỉ thấy điểm phiếu mình chấm — không lộ điểm của người chấm khác
    const own = !wide && multi && mineSheet && !mergedR ? mineSheet : null;
    const percent = mergedR ? mergedR.percent : own ? own.r.percent : !multi ? main.r.percent : complete ? weightedScore(list.map((x) => ({ weight: w(x), a: x.r.percent }))) : null;
    const total = mergedR ? mergedR.total : own ? own.r.total : !multi ? main.r.total : complete ? weightedScore(list.map((x) => ({ weight: w(x), a: x.r.total }))) : null;
    const status = own ? own.s.status : list.map((x) => x.s.status).sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y))[0];
    return {
      id: (mineSheet ?? main).s.id, subjectType: main.s.subjectType, blockId: main.s.blockId, mineAssessor: !!mineSheet, status, official: complete && list.every((x) => x.s.status === EvalStatus.FINALIZED),
      snapshot: main.s.snapshot as unknown as Snap, total, max: main.r.max, percent, classification: mergedR ? mergedR.classification : own ? own.r.classification : !multi ? main.r.classification : classifyEssay(cfgOf(main.s), percent), rank: 0,
      /** Kiêm nhiệm: từng phiếu theo người chấm (rỗng khi 1 phiếu) */
      parts: multi && !own ? list.map((x) => ({ id: x.s.id, assessor: names.get(x.s.assessorId) ?? "—", weight: w(x), percent: entryOf(x.s, 0) ? computeEssay(cfgOf(x.s), entryOf(x.s, 0)).percent : null, status: x.s.status })) : [],
      merged: !!mergedR,
      coverage,
      /** Điểm theo từng phần của phiếu (cùng thứ tự sectionMeta) */
      sections: mergedR ? essaySections(cfgOf(main.s), entryOf(main.s, 2) ?? entryOf(main.s, 1)).map((x) => x.score) : own ? own.sec : !multi ? main.sec
        : complete ? main.sec.map((_, i) => weightedScore(list.map((x) => ({ weight: w(x), a: x.sec[i] ?? null })))) : main.sec.map(() => null),
    };
  });
  for (const t of ["USER", "BLOCK"]) {
    const list = rows.filter((r) => r.subjectType === t).sort((x, y) => (y.percent ?? -1) - (x.percent ?? -1));
    list.forEach((r, i) => { r.rank = i > 0 && list[i - 1].percent === r.percent ? list[i - 1].rank : i + 1; });
  }
  // Cá nhân: CHỈ CBNV mình chấm · Tập thể: Khối/Ban mình làm đại diện
  // Người chấm Cấp 1: chỉ phiếu mình chấm / Khối được giao và đã gửi Cấp 2 (phiếu nháp không tính)
  const mine = rows.filter((r) => vs.all || ((r.subjectType === "USER" ? r.mineAssessor : vs.blockIds.includes(r.blockId)) && (wide || r.status !== EvalStatus.DRAFT))).map((r) => { const { mineAssessor, ...rest } = r; void mineAssessor; return wide ? rest : { ...rest, rank: 0 }; }); // người chấm: không lộ hạng
  // Tên phần + điểm tối đa (theo mẫu của đợt) cho cá nhân / tập thể
  const meta = (t: string) => { const x = sheets.find((y) => y.subjectType === t); return x ? essaySections(cfgOf(x), null).map(({ title, max }) => ({ title, max })) : []; };
  return { rows: mine.sort((x, y) => x.subjectType.localeCompare(y.subjectType) || x.rank - y.rank), totals: { sheets: mine.length, finalized: mine.filter((r) => r.official).length }, sectionMeta: { USER: meta("USER"), BLOCK: meta("BLOCK") } };
}
