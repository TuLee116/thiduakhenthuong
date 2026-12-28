/**
 * Phiếu KPI tập thể Khối / Phòng / Ban văn phòng — nhập liệu và luồng xử lý:
 *   Khối tự đánh giá [cột 0] → gửi → BKS đánh giá [cột 1] → gửi → Ban lãnh đạo chốt [cột 2, điểm chính thức].
 *   Ban Kiểm soát: tự đánh giá → Ban lãnh đạo (không qua cột BKS).
 *   Bên sau nhận sẵn số bên trước, chỉ gõ đè khi có căn cứ (ô sửa chữ đỏ). Chỉ BKS / Ban lãnh đạo ghi N/A.
 *   Trả lại: BKS → Khối; Ban lãnh đạo → BKS (Ban Kiểm soát: → Khối). Mọi thao tác ghi nhật ký.
 */
import { EvalStatus, PeriodStatus, type BlockKpiSheet, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { canAdmin, type Actor, viewAdmin } from "@/lib/auth";
import { loginId } from "@/lib/email";
import { assertSeePeriod, canSeePeriod, periodScope } from "@/lib/demo";
import { BY_ROLE, holdsLevel, isLevel2, isLevel3, levelLabel, stageView } from "@/lib/levels";
import { viewScope } from "./access";
import { blockVoteCounts } from "./votes";
import {
  blockChanged, blockKpiConfigSchema, blockKpiInputSchema, computeBlock, emptyBlockInput, voteRatio,
  type BlockKpiConfig, type BlockKpiInput, type BlockUnit,
} from "@/server/kpi/block-kpi";

const STAGE_OF: Partial<Record<EvalStatus, number>> = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 1, PENDING_FINAL: 2 };
type SheetCfg = Pick<BlockKpiConfig, "params" | "labels" | "parts"> & { unit: BlockUnit };
type Snap = { code: string; name: string; key: string; template: { code: string; name: string } };
type Loaded = BlockKpiSheet & { entries: { stage: number; input: Prisma.JsonValue; byUserId: string | null; updatedAt: Date }[]; period: { id: string; name: string; status: PeriodStatus; paused: boolean; isDemo: boolean; code: string } };
const PERIOD_SEL = { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } as const;

async function load(id: string): Promise<Loaded> {
  const s = await prisma.blockKpiSheet.findUnique({ where: { id }, include: { entries: true, period: PERIOD_SEL } });
  if (!s) throw notFound("Không tìm thấy phiếu KPI Khối");
  return s;
}
const cfgOf = (s: { config: Prisma.JsonValue }): SheetCfg => {
  const c = s.config as unknown as SheetCfg;
  const full = blockKpiConfigSchema.parse({ code: "-", name: "-", params: c.params, labels: c.labels, parts: c.parts, units: [c.unit] });
  return { params: full.params, labels: full.labels, parts: full.parts, unit: full.units[0] };
};
const fullCfg = (c: SheetCfg): BlockKpiConfig => ({ code: "-", name: "-", params: c.params, labels: c.labels, parts: c.parts, units: [c.unit] });
const planOf = (s: { plan: Prisma.Decimal | null }) => (s.plan === null ? null : Number(s.plan));
const entryOf = (s: Pick<Loaded, "entries">, stage: number): BlockKpiInput | null => {
  const e = s.entries.find((x) => x.stage === stage);
  return e ? blockKpiInputSchema.parse(e.input) : null;
};
const skipBks = (c: SheetCfg) => !!c.unit.skipBks;
/** V08 — điểm phiếu bình chọn (ô Tiêu chí 02) mới nhất của mọi Khối trong đợt, để xếp hạng */
function votePointsOf(sheets: Pick<Loaded, "entries" | "config">[]) {
  return sheets.map((x) => {
    const c = cfgOf(x);
    if ((c.params.version ?? 3) < 8) return null;
    const bc = c.unit.criteria.find((y) => y.method === "BC");
    const e = [2, 1, 0].map((k) => entryOf(x, k)).find(Boolean);
    const v = bc && e ? e.values[bc.code] : null;
    return typeof v === "number" ? v : null;
  });
}
async function periodVotePoints(periodId: string, exceptId?: string) {
  const rows = await prisma.blockKpiSheet.findMany({ where: { periodId, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { entries: true, config: true } });
  return votePointsOf(rows as Pick<Loaded, "entries" | "config">[]);
}

/** Xem toàn bộ phiếu KPI Khối: quản trị, HĐQT, người xem báo cáo toàn công ty */
export function canViewAllBlockKpi(a: Actor) {
  return !!a.seesAllResults || canAdmin(a, "any");
}

export function blockAccess(a: Actor, s: Pick<BlockKpiSheet, "status" | "preparerId" | "checkerId" | "finalizerId"> & { period: { status: PeriodStatus; isDemo?: boolean; code?: string; paused?: boolean } }) {
  const involved = s.preparerId === a.id || holdsLevel(a, s.checkerId, 2) || holdsLevel(a, s.finalizerId, 3);
  void involved;
  const view = canSeePeriod(a, { isDemo: !!s.period.isDemo, code: s.period.code ?? "" }) && stageView(a, { status: s.status, reviewerId: s.checkerId, approverId: s.finalizerId }, { l1: s.preparerId === a.id, admin: viewAdmin(a), wide: canViewAllBlockKpi(a) });
  const stage = STAGE_OF[s.status] ?? null;
  const mine = stage === 0 ? s.preparerId === a.id : stage === 1 ? holdsLevel(a, s.checkerId, 2) : stage === 2 ? holdsLevel(a, s.finalizerId, 3) : false;
  const live = (s.period.status === PeriodStatus.OPEN || s.period.status === PeriodStatus.CLOSED) && !s.period.paused;
  // Khối chỉ nhập / gửi khi đợt đang mở (phiếu bị trả lại: đến khi công bố); BKS / Ban lãnh đạo xử lý đến khi công bố
  const edit = stage !== null && mine && live && (stage > 0 || s.period.status === PeriodStatus.OPEN || s.status === EvalStatus.RETURNED);
  return {
    view, involved, edit, editStage: edit ? stage : null, myTurn: edit,
    canSubmit: edit && stage === 0, canForward: edit && stage === 1, canFinalize: edit && stage === 2, canReturn: edit && (stage === 1 || stage === 2),
    canReopen: s.status === EvalStatus.FINALIZED && canAdmin(a, "dot-xet") && s.period.status !== PeriodStatus.PUBLISHED,
  };
}
/** Cấp 1 (đại diện Khối) không thấy cột BKS / Ban lãnh đạo */
const level1 = (a: Actor, s: Pick<BlockKpiSheet, "preparerId" | "checkerId" | "finalizerId">, wide: boolean) =>
  s.preparerId === a.id && !holdsLevel(a, s.checkerId, 2) && !holdsLevel(a, s.finalizerId, 3) && (void wide, true);

export async function getBlockView(actor: Actor, id: string) {
  const s = await load(id);
  const acc = blockAccess(actor, s);
  if (!acc.view) throw forbidden("Bạn không có quyền xem phiếu KPI Khối này");
  const cfg = cfgOf(s), full = fullCfg(cfg), plan = planOf(s);
  const l1 = level1(actor, s, canViewAllBlockKpi(actor) && canSeePeriod(actor, s.period));
  const visibleStages = l1 ? [0] : skipBks(cfg) ? [0, 2] : [0, 1, 2];
  const inputs = [0, 1, 2].map((k) => (visibleStages.includes(k) ? entryOf(s, k) : null));
  // V08: điểm phiếu các Khối khác (xếp hạng Tiêu chí 02); cột nào cũng so với điểm phiếu của chính cột đó
  const otherPoints = (cfg.params.version ?? 3) >= 8 ? await periodVotePoints(s.periodId, s.id) : null;
  const bcCode = cfg.unit.criteria.find((c) => c.method === "BC")?.code;
  const ctxOf = (inp: BlockKpiInput) => (otherPoints && bcCode ? { votePoints: [...otherPoints, typeof inp.values[bcCode] === "number" ? (inp.values[bcCode] as number) : null] } : {});
  const stages = [0, 1, 2].map((k) => ({ stage: k, label: [cfg.labels.self, cfg.labels.bks, cfg.labels.lead][k], input: inputs[k], result: inputs[k] ? computeBlock(full, cfg.unit, inputs[k]!, plan, ctxOf(inputs[k]!)) : null }));
  // Ô điều chỉnh so với cột trước đó có số (Ban Kiểm soát: Ban lãnh đạo so với tự đánh giá)
  const prev = (k: number) => (k === 2 && skipBks(cfg) ? 0 : k - 1);
  const changes = Object.fromEntries([1, 2].map((k) => [k, blockChanged(cfg.unit, inputs[prev(k)], inputs[k])]));
  const people = await prisma.user.findMany({ where: { id: { in: [s.preparerId, s.checkerId, s.finalizerId] } }, select: { id: true, fullName: true, email: true, code: true } });
  const who = (uid: string, lv?: 2 | 3) => { if (uid === BY_ROLE && lv) return levelLabel(lv); const u = people.find((x) => x.id === uid); return u ? `${u.fullName}${u.email ? ` (${loginId(u.email)})` : ""}` : "—"; };
  return {
    id: s.id, version: s.version, status: s.status, stage: STAGE_OF[s.status] ?? 2, returnReason: s.returnReason, period: s.period,
    snapshot: s.snapshot as unknown as Snap, config: cfg, plan, stages, changes, access: acc, visibleStages, skipBks: skipBks(cfg), otherPoints,
    /** Số phiếu từ cuộc bình chọn xếp loại đã đóng (BKS / Ban lãnh đạo lấy vào Tiêu chí 3) */
    voteCounts: acc.editStage !== null && acc.editStage >= 1 ? (await blockVoteCounts(s.periodId))?.get(s.blockId) ?? null : null,
    people: { preparer: who(s.preparerId), checker: who(s.checkerId, 2), finalizer: who(s.finalizerId, 3) },
  };
}

/** Lưu số liệu cột đang xử lý */
export async function saveBlockSheet(actor: Actor, id: string, version: number, input: unknown) {
  const s = await load(id);
  const acc = blockAccess(actor, s);
  if (!acc.edit || acc.editStage === null) throw forbidden("Phiếu không ở bước của bạn hoặc đợt đã đóng");
  const data = blockKpiInputSchema.parse(input);
  const cfg = cfgOf(s);
  for (const c of cfg.unit.criteria) {
    const v = data.values[c.code];
    if (v === "N/A" && acc.editStage === 0) throw invalid(`Tiêu chí ${c.code}: Khối không tự ghi N/A — BKS / Ban lãnh đạo quyết định N/A`);
    if (typeof v === "number" && c.pct && v > 10) throw invalid(`Tiêu chí ${c.code}: nhập tỷ lệ % (vd 92%), không nhập số lớn hơn 1000%`);
  }
  if (data.votes && data.votes.xs + data.votes.tot > data.votes.total) throw invalid("Bình chọn: số phiếu Xuất sắc + Tốt vượt tổng phiếu");
  // Bình chọn: có số phiếu mà chưa gõ tỷ lệ → tự tính
  const bc = cfg.unit.criteria.find((c) => c.method === "BC");
  if (bc && data.votes && (data.values[bc.code] === null || data.values[bc.code] === undefined)) data.values[bc.code] = voteRatio(data.votes, cfg.params);
  await prisma.$transaction(async (tx) => {
    const r = await tx.blockKpiSheet.updateMany({ where: { id, version }, data: { version: { increment: 1 } } });
    if (!r.count) throw conflict();
    await tx.blockKpiEntry.upsert({
      where: { sheetId_stage: { sheetId: id, stage: acc.editStage! } },
      create: { sheetId: id, stage: acc.editStage!, input: data as Prisma.InputJsonValue, byUserId: actor.id },
      update: { input: data as Prisma.InputJsonValue, byUserId: actor.id },
    });
  });
  return { version: version + 1 };
}

type Move = { to: EvalStatus; copy?: [number, number]; data?: Prisma.BlockKpiSheetUpdateManyMutationInput; action: string; reason?: string };
async function move(actor: Actor, id: string, version: number, fn: (s: Loaded, acc: ReturnType<typeof blockAccess>, cfg: SheetCfg) => Move) {
  const s = await load(id);
  const cfg = cfgOf(s);
  const m = fn(s, blockAccess(actor, s), cfg);
  await prisma.$transaction(async (tx) => {
    const r = await tx.blockKpiSheet.updateMany({ where: { id, version, status: s.status }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    if (!r.count) throw conflict();
    if (m.copy) {
      // Bên sau nhận sẵn số bên trước (căn cứ điều chỉnh để trống cho bên sau ghi)
      const src = entryOf(s, m.copy[0]) ?? emptyBlockInput();
      // Khối gửi lên: Tiêu chí 3 tự lấy số phiếu từ cuộc bình chọn xếp loại đã đóng (nếu chưa có)
      const bc = cfg.unit.criteria.find((c) => c.method === "BC");
      if (m.copy[0] === 0 && bc && !src.votes) {
        const counts = (await blockVoteCounts(s.periodId, tx))?.get(s.blockId);
        if (counts) Object.assign(src, { votes: counts, values: { ...src.values, [bc.code]: voteRatio(counts, cfg.params) } });
      }
      const from = { ...src, notes: m.copy[0] === 0 ? src.notes : {} } as Prisma.InputJsonValue;
      await tx.blockKpiEntry.upsert({ where: { sheetId_stage: { sheetId: id, stage: m.copy[1] } }, create: { sheetId: id, stage: m.copy[1], input: from }, update: { input: from, byUserId: null } });
    }
    await audit({ actorId: actor.id, action: m.action, entityType: "BlockKpiSheet", entityId: id, before: { status: s.status }, after: { status: m.to }, reason: m.reason }, tx);
  });
}
/** Cột phải nhập đủ (Tiêu chí 3 bình chọn do BKS nhập số phiếu nên Khối được để trống) */
function requireComplete(s: Loaded, stage: number, cfg: SheetCfg) {
  const inp = entryOf(s, stage);
  const bc = cfg.unit.criteria.filter((c) => c.method === "BC").map((c) => c.code);
  const miss = inp ? computeBlock(fullCfg(cfg), cfg.unit, inp, planOf(s)).missing.filter((x) => stage > 0 || !bc.includes(x)) : ["(chưa nhập)"];
  if (miss.length) throw invalid(`Còn ${miss.length} ô chưa nhập: ${miss.slice(0, 12).join(", ")}${miss.length > 12 ? "…" : ""}`);
}

/** Khối gửi → BKS đánh giá (Ban Kiểm soát: gửi thẳng Ban lãnh đạo) */
export const submitBlock = (actor: Actor, id: string, version: number) => move(actor, id, version, (s, acc, cfg) => {
  if (!acc.canSubmit) throw forbidden();
  requireComplete(s, 0, cfg);
  return skipBks(cfg)
    ? { to: EvalStatus.PENDING_FINAL, copy: [0, 2], data: { stage: 2, submittedAt: new Date(), returnReason: null }, action: "blockkpi.submitted" }
    : { to: EvalStatus.IN_REVIEW, copy: [0, 1], data: { stage: 1, submittedAt: new Date(), returnReason: null }, action: "blockkpi.submitted" };
});
/** BKS gửi Ban lãnh đạo (Ban lãnh đạo nhận sẵn số BKS) */
export const forwardBlock = (actor: Actor, id: string, version: number, comment?: string) => move(actor, id, version, (s, acc, cfg) => {
  if (!acc.canForward) throw forbidden();
  requireComplete(s, 1, cfg);
  return { to: EvalStatus.PENDING_FINAL, copy: [1, 2], data: { stage: 2, returnReason: null }, action: "blockkpi.forwarded", reason: comment };
});
/** Ban lãnh đạo chốt — cột Ban lãnh đạo là điểm chính thức */
export const finalizeBlock = (actor: Actor, id: string, version: number, comment?: string) => move(actor, id, version, (s, acc, cfg) => {
  if (!acc.canFinalize) throw forbidden();
  requireComplete(s, 2, cfg);
  return { to: EvalStatus.FINALIZED, data: { finalizedAt: new Date() }, action: "blockkpi.finalized", reason: comment };
});
/** Trả lại: BKS → Khối; Ban lãnh đạo → BKS (Ban Kiểm soát: → Khối) */
export const returnBlock = (actor: Actor, id: string, version: number, reason: string) => move(actor, id, version, (s, acc, cfg) => {
  if (!acc.canReturn) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do trả lại");
  const toSelf = s.status === EvalStatus.IN_REVIEW || skipBks(cfg);
  return { to: toSelf ? EvalStatus.RETURNED : EvalStatus.IN_REVIEW, data: { stage: toSelf ? 0 : 1, returnReason: reason.trim() }, action: "blockkpi.returned", reason };
});
/** Quản trị mở lại phiếu đã chốt (trước công bố) → về Ban lãnh đạo */
export const reopenBlock = (actor: Actor, id: string, version: number, reason: string) => move(actor, id, version, (_s, acc) => {
  if (!acc.canReopen) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do mở lại");
  return { to: EvalStatus.PENDING_FINAL, data: { stage: 2, finalizedAt: null }, action: "blockkpi.reopened", reason };
});

const involvedWhere = (actor: Actor): Prisma.BlockKpiSheetWhereInput => ({ OR: [{ preparerId: actor.id }, { checkerId: actor.id }, { finalizerId: actor.id }, ...(isLevel2(actor) ? [{ checkerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ finalizerId: BY_ROLE }] : [])] });
/** Kết quả cột mới nhất mà người xem được thấy */
function latestOf(actor: Actor, s: Loaded, wide: boolean, votePoints?: (number | null)[]) {
  const cfg = cfgOf(s);
  const l1 = level1(actor, s, wide);
  const k = (l1 ? [0] : [2, 1, 0]).find((x) => s.entries.some((e) => e.stage === x));
  const inp = k === undefined ? null : entryOf(s, k);
  const r = inp ? computeBlock(fullCfg(cfg), cfg.unit, inp, planOf(s), { votePoints }) : null;
  // Cấp 1: chỉ điểm mình đánh — không kết quả xét thi đua / xếp hạng phiếu bình chọn
  return { cfg, stage: k ?? null, input: inp, l1, result: r && l1 ? { ...r, result: null as unknown as string, eligible: null as unknown as boolean, pending: false, voteRank: null } : r };
}

export async function listBlockSheets(actor: Actor, periodId?: string) {
  const all = canViewAllBlockKpi(actor);
  const sheets = await prisma.blockKpiSheet.findMany({
    where: { ...(periodId ? { periodId } : {}), ...(all ? { period: periodScope(actor) } : involvedWhere(actor)) },
    include: { entries: true, period: PERIOD_SEL }, orderBy: [{ period: { startDate: "desc" } }, { createdAt: "asc" }],
  });
  const vpByPeriod = new Map<string, (number | null)[]>();
  for (const pid of new Set(sheets.map((x) => x.periodId))) vpByPeriod.set(pid, await periodVotePoints(pid));
  return sheets.filter((s) => blockAccess(actor, s).view).map((s) => {
    const l = latestOf(actor, s, all && canSeePeriod(actor, s.period), vpByPeriod.get(s.periodId));
    const acc = blockAccess(actor, s);
    return {
      id: s.id, period: s.period, status: s.status, stage: STAGE_OF[s.status] ?? 2, snapshot: s.snapshot as unknown as Snap,
      total: l.result?.total ?? null, result: l.result?.result ?? null, eligible: l.result?.eligible ?? null, missing: l.result?.missing.length ?? null, myTurn: acc.myTurn,
      role: s.preparerId === actor.id ? "Cấp 1 – Khối tự đánh giá" : holdsLevel(actor, s.checkerId, 2) ? "Cấp 2 – BKS" : holdsLevel(actor, s.finalizerId, 3) ? "Cấp 3 – Ban lãnh đạo" : null,
    };
  });
}

/** Phiếu KPI Khối đến lượt mình (Việc của tôi) */
export async function myBlockTasks(actor: Actor) {
  const live = { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } };
  const rows = await prisma.blockKpiSheet.findMany({
    where: { OR: [
      { preparerId: actor.id, status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] }, period: { status: PeriodStatus.OPEN } },
      { checkerId: isLevel2(actor) ? { in: [actor.id, BY_ROLE] } : actor.id, status: EvalStatus.IN_REVIEW, period: live },
      { finalizerId: isLevel3(actor) ? { in: [actor.id, BY_ROLE] } : actor.id, status: EvalStatus.PENDING_FINAL, period: live },
    ] },
    select: { id: true, status: true, snapshot: true },
  });
  return rows.map((r) => ({ id: r.id, status: r.status, name: (r.snapshot as unknown as Snap).name }));
}

export async function hasBlockKpiAccess(actor: Actor) {
  if (canViewAllBlockKpi(actor)) return (await prisma.blockKpiSheet.count({ where: { period: periodScope(actor) } })) > 0;
  return (await prisma.blockKpiSheet.count({ where: involvedWhere(actor) })) > 0;
}

/**
 * Bảng tổng hợp KPI Khối của đợt (như sheet "Tổng hợp chung"): điểm Tiêu chí 1/2/3, trọng số N/A, tổng điểm, khống chế,
 * kết quả xét thi đua, xếp hạng (bằng điểm cùng hạng) + tỷ lệ đạt theo nhóm. Người xem toàn bộ / đại diện Khối của mình.
 */
export async function blockSummary(actor: Actor, periodId: string) {
  const vs = await viewScope(actor);
  const wide = vs.all || canViewAllBlockKpi(actor);
  if (!wide && !vs.blockIds.length && !isLevel2(actor) && !isLevel3(actor)) throw forbidden("Bạn không có quyền xem tổng hợp KPI Khối");
  const per = await prisma.period.findUnique({ where: { id: periodId }, select: { isDemo: true, code: true } });
  if (!per) throw notFound("Đợt xét không tồn tại");
  assertSeePeriod(actor, per);
  const sheets = await prisma.blockKpiSheet.findMany({ where: { periodId }, include: { entries: true, period: PERIOD_SEL }, orderBy: { createdAt: "asc" } });
  const vp = votePointsOf(sheets);
  const rows = sheets.map((s) => {
    const l = latestOf(actor, s, wide || isLevel2(actor) || isLevel3(actor), vp);
    const r = l.result;
    return {
      id: s.id, blockId: s.blockId, snapshot: s.snapshot as unknown as Snap, status: s.status, official: s.status === EvalStatus.FINALIZED,
      parts: r?.parts ?? null, naWeight: r?.naWeight ?? null, total: r?.total ?? null, violations: r?.violations ?? [], result: r?.result ?? null, eligible: r?.eligible ?? null, pending: r?.pending ?? false,
      /** Tiêu chí bình chọn: số phiếu (Xuất sắc, Tốt, tổng) · tỷ lệ quy đổi · điểm */
      votes: l.input?.votes ?? null, bc: (() => { const c = l.cfg.unit.criteria.find((x) => x.method === "BC"); if (!c || !r) return null; const v = l.input?.values[c.code]; return { ratio: typeof v === "number" ? v : null, points: typeof r.items[c.code] === "number" ? r.items[c.code] as number : null, max: c.weight, part: c.part }; })(),
      groups: r?.groups ?? null, lowest: r ? Object.entries(r.groups).filter(([, v]) => v !== null).sort((a, b) => (a[1] as number) - (b[1] as number))[0]?.[0] ?? null : null,
      rank: 0,
    };
  });
  const scored = rows.filter((r) => r.total !== null && !r.pending); // v04: "Chưa đánh giá" không xếp hạng, không tính bình quân
  for (const r of scored) r.rank = 1 + scored.filter((x) => (x.total as number) > (r.total as number)).length;
  const lvl = wide || isLevel2(actor) || isLevel3(actor);
  // Đại diện Khối (Cấp 1): chỉ Khối được giao và phiếu đã gửi Cấp 2 (phiếu nháp không tính); số liệu tổng hợp chỉ trên các phiếu này
  const mine = rows.filter((r) => lvl || (vs.blockIds.includes(r.blockId) && r.status !== EvalStatus.DRAFT)).map((r) => (lvl ? r : { ...r, rank: 0 })).sort((a, b) => (a.rank || 99) - (b.rank || 99) || a.snapshot.key.localeCompare(b.snapshot.key));
  const cfg = sheets[0] ? cfgOf(sheets[0]) : null;
  return {
    rows: mine, labels: cfg?.labels ?? null, parts: cfg?.parts ?? null, threshold: cfg?.params.threshold ?? null, hasDkkc: sheets.some((x) => cfgOf(x).unit.dkkc.length > 0),
    totals: { sheets: mine.length, finalized: mine.filter((r) => r.official).length, eligible: mine.filter((r) => r.eligible).length, dkkc: mine.filter((r) => r.violations.length).length,
      average: (() => { const sc = lvl ? scored : scored.filter((r) => mine.includes(r)); return sc.length ? Math.round((sc.reduce((a, r) => a + (r.total as number), 0) / sc.length) * 10) / 10 : null; })() },
  };
}
