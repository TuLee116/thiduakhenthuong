import { viewScope } from "./access";
import { activeAttachments, pdfRequired, requirePdf, retireAttachment } from "./attachments";
import { BY_ROLE, holdsLevel, isLevel2, isLevel3, levelLabel, stageView } from "@/lib/levels";
import { assertSeePeriod, canSeePeriod, periodScope } from "@/lib/demo";
/**
 * Phiếu KPI tập thể Cụm công trình — nhập liệu và luồng xử lý:
 *   BCH (GĐDA/GĐĐH) tự đánh giá [cột 0] → gửi → BKS kiểm tra [cột 1] → xác nhận → BLĐ chốt [cột 2].
 *   Bên sau nhận sẵn số liệu bên trước; BKS trả lại → về BCH; BLĐ trả lại → về BKS. Mọi thao tác ghi nhật ký.
 */
import { EvalStatus, PeriodStatus, Prisma, type SiteKpiSheet } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { canAdmin, canExcel, type Actor, viewAdmin } from "@/lib/auth";
import { loginId } from "@/lib/email";
import {
  changedCells, computeStage, emptySiteKpiInput, siteKpiConfigSchema, siteKpiInputSchema, summarize,
  type SiteKpiConfig, type SiteKpiInput,
} from "@/server/kpi/site-kpi";

export const STAGE_LABEL = ["BCH tự đánh giá", "BKS kiểm tra", "BLĐ chốt"] as const;
const STAGE_OF: Partial<Record<EvalStatus, number>> = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 1, PENDING_FINAL: 2 };

type Loaded = SiteKpiSheet & { entries: { stage: number; input: Prisma.JsonValue; byUserId: string | null; updatedAt: Date }[]; period: { id: string; name: string; status: PeriodStatus; paused: boolean } };

async function load(id: string): Promise<Loaded> {
  const s = await prisma.siteKpiSheet.findUnique({ where: { id }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  if (!s) throw notFound("Không tìm thấy phiếu KPI cụm");
  return s;
}

/** Ai được xem toàn bộ phiếu KPI cụm: quản trị, HĐQT, người xem báo cáo toàn công ty */
export function canViewAllSiteKpi(a: Actor) {
  return !!a.seesAllResults || canAdmin(a, "any");
}

export function sheetAccess(a: Actor, s: Pick<SiteKpiSheet, "status" | "preparerId" | "checkerId" | "finalizerId"> & { period: { status: PeriodStatus; isDemo?: boolean; code?: string; paused?: boolean } }) {
  const involved = s.preparerId === a.id || holdsLevel(a, s.checkerId, 2) || holdsLevel(a, s.finalizerId, 3);
  void involved;
  const view = canSeePeriod(a, { isDemo: !!s.period.isDemo, code: s.period.code ?? "" }) && stageView(a, { status: s.status, reviewerId: s.checkerId, approverId: s.finalizerId }, { l1: s.preparerId === a.id, admin: viewAdmin(a), wide: canViewAllSiteKpi(a) });
  const stage = STAGE_OF[s.status] ?? null;
  const mine = stage === 0 ? s.preparerId === a.id : stage === 1 ? holdsLevel(a, s.checkerId, 2) : stage === 2 ? holdsLevel(a, s.finalizerId, 3) : false;
  const periodLive = (s.period.status === PeriodStatus.OPEN || s.period.status === PeriodStatus.CLOSED) && !s.period.paused; // tạm dừng: chặn mọi thao tác
  // BCH chỉ nhập/gửi khi đợt đang mở (phiếu bị trả lại: đến khi công bố); BKS/BLĐ xử lý được đến khi công bố
  const edit = stage !== null && mine && periodLive && (stage > 0 || s.period.status === PeriodStatus.OPEN || s.status === EvalStatus.RETURNED);
  return {
    view, edit, editStage: edit ? stage : null,
    canSubmit: edit && stage === 0,
    canApprove: edit && stage === 1,
    canFinalize: edit && stage === 2,
    canReturn: edit && (stage === 1 || stage === 2),
    canReopen: s.status === EvalStatus.FINALIZED && canAdmin(a, "dot-xet") && s.period.status !== PeriodStatus.PUBLISHED,
    /** Quản trị: đánh giá lại từ đầu (xóa số liệu 3 cột, về Cấp 1 lập phiếu) — mọi trạng thái trừ phiếu nháp chưa có gì, đợt chưa công bố */
    canReset: canAdmin(a, "dot-xet") && s.period.status !== PeriodStatus.PUBLISHED && s.status !== EvalStatus.DRAFT,
  };
}

const parseCfg = (c: Prisma.JsonValue) => siteKpiConfigSchema.parse(c) as SiteKpiConfig;
/**
 * THÔNG TIN CỤM CÔNG TRÌNH do BKS thiết lập (như sheet "4. Thông tin cụm công trình" của file V20):
 * số công trình (A.4), giá trị HĐ (A.5), kế hoạch SL cam kết / không ký (1.1), SL hoàn thành (1.2 = 2.1),
 * doanh thu theo SL hồ sơ (IV.5), tổng phạt (2.2), phạt chưa khắc phục (2.3), đánh giá giải trình (1.4), nhận xét.
 * Cột BKS / Lãnh đạo: có giá trị thì tự lấy và khoá ô. Cột Cấp 1: TỰ NHẬP số Tiêu chí 01–02 (1.1, 1.2, 2.2, 2.3, không ký cam kết)
 * — không thấy target, để Cấp 2–3 kiểm tra Cấp 1 có nắm số liệu không; các mục còn lại (A.4, A.5, 1.4, IV.5) vẫn lấy theo target.
 */
export const SITE_INFO_NUM = ["contractCount", "contractValue", "plan", "actualSL", "docValue", "penalty", "unresolved"] as const;
type InfoNum = (typeof SITE_INFO_NUM)[number];
export type SiteTarget = { [K in InfoNum]: number | null } & { noCommit: boolean; explain: string | null; note: string | null };
/** Mục do BKS nhập (V18/V20) — Cấp 1 không nhập, không tính là "còn thiếu" ở cột Cấp 1 */
export const BKS_OWNED_CODES = ["A.4", "A.5", "1.4"];
/** Số Tiêu chí 01–02 Cấp 1 tự nhập (không lấy target ở cột Cấp 1) */
export const L1_OWN_NUM = ["plan", "actualSL", "penalty", "unresolved"] as const;
const EMPTY_TARGET: SiteTarget = { contractCount: null, contractValue: null, plan: null, actualSL: null, docValue: null, penalty: null, unresolved: null, noCommit: false, explain: null, note: null };
export const targetOf = (s: { target: Prisma.JsonValue | null }): SiteTarget | null => {
  const t = s.target as Partial<SiteTarget> | null;
  if (!t || typeof t !== "object") return null;
  const out: SiteTarget = { ...EMPTY_TARGET, noCommit: !!t.noCommit, explain: typeof t.explain === "string" && t.explain ? t.explain : null, note: typeof t.note === "string" && t.note ? t.note : null };
  for (const k of SITE_INFO_NUM) out[k] = typeof t[k] === "number" ? (t[k] as number) : null;
  return out.noCommit || out.explain || out.note || SITE_INFO_NUM.some((k) => out[k] !== null) ? out : null;
};
/**
 * Đè số BKS thiết lập lên số liệu phiếu. l1 = cột Cấp 1: KHÔNG đè số Tiêu chí 01–02 Cấp 1 tự nhập (L1_OWN_NUM, không ký cam kết).
 * clearOwn = cột Cấp 1 đang lập (V18/V20): bỏ số Cấp 1 tự nhập ở các mục chỉ BKS (A.4, A.5, IV.5, 1.4).
 */
export const withTarget = (s: { target: Prisma.JsonValue | null }, input: SiteKpiInput, clearOwn = false, l1 = false): SiteKpiInput => {
  const t = targetOf(s);
  const base: SiteKpiInput = clearOwn ? { ...input, contractCount: null, contractValue: null, docValue: null, explain: null } : input;
  if (!t) return base;
  const out: SiteKpiInput = { ...base };
  for (const k of SITE_INFO_NUM) if (t[k] !== null && !(l1 && (L1_OWN_NUM as readonly string[]).includes(k))) (out as Record<string, unknown>)[k] = t[k];
  if (t.noCommit && !l1) { out.plan = null; out.noCommit = true; }
  if (t.explain) out.explain = t.explain as SiteKpiInput["explain"];
  return out;
};
/** Cột Cấp 1 còn đang lập của phiếu V18/V20: số liệu các mục BKS chỉ lấy từ Thông tin cụm */
const v18Of = (s: { config: Prisma.JsonValue }) => !!(s.config as { v18?: unknown })?.v18;
const clearOwnOf = (s: { config: Prisma.JsonValue; status: EvalStatus }, stage: number) =>
  stage === 0 && (s.status === EvalStatus.DRAFT || s.status === EvalStatus.RETURNED) && v18Of(s);
/** Cấp 1 (BCH) KHÔNG ghi N/A; chỉ BKS, Lãnh đạo ghi. Phiếu nháp cũ có N/A → coi như chưa nhập */
const noNa = (x: SiteKpiInput): SiteKpiInput => ({ ...x, values: Object.fromEntries(Object.entries(x.values).map(([k, v]) => [k, v === "NA" ? null : v])) });
const entryOf = (s: Loaded, stage: number): SiteKpiInput | null => {
  const e = s.entries.find((x) => x.stage === stage);
  if (!e) return null;
  const inp = withTarget(s, siteKpiInputSchema.parse(e.input), clearOwnOf(s, stage), stage === 0 && v18Of(s));
  return stage === 0 && (s.status === EvalStatus.DRAFT || s.status === EvalStatus.RETURNED) ? noNa(inp) : inp;
};

/** Dữ liệu màn hình phiếu: 3 cột nhập + kết quả tính từng cột + ô điều chỉnh */
export async function getSheetView(actor: Actor, id: string) {
  const s = await load(id);
  const acc = sheetAccess(actor, s);
  if (!acc.view) throw forbidden("Bạn không có quyền xem phiếu KPI cụm này");
  const cfg = parseCfg(s.config);
  // BCH (Cấp 1) không thấy cột BKS kiểm tra / BLĐ chốt — không gửi số liệu các cột đó
  const l1 = s.preparerId === actor.id && !holdsLevel(actor, s.checkerId, 2) && !holdsLevel(actor, s.finalizerId, 3); // Cấp 1 của phiếu: chỉ cột mình
  const visibleStages = l1 ? [0] : [0, 1, 2];
  const stages = [0, 1, 2].map((k) => {
    const input = visibleStages.includes(k) ? entryOf(s, k) : null;
    return {
    excel: canExcel(actor), stage: k, label: STAGE_LABEL[k], input, result: input ? computeStage(cfg, input, { noteRule: k === 0 }) : null, updatedAt: s.entries.find((e) => e.stage === k)?.updatedAt ?? null };
  });
  const changes = [1, 2].map((k) => (stages[k].input && stages[k - 1].input ? changedCells(cfg, stages[k - 1].input!, stages[k].input!) : { count: 0, cells: [] as string[] }));
  const people = await prisma.user.findMany({ where: { id: { in: [s.preparerId, s.checkerId, s.finalizerId] } }, select: { id: true, fullName: true, email: true, code: true } });
  const who = (uid: string) => { const u = people.find((x) => x.id === uid); return u ? `${u.fullName}${u.email ? ` (${loginId(u.email)})` : ""}` : "—"; };
  // Tham chiếu so sánh (không cho Cấp 1): hạng của cụm trong đợt, bình quân / cao nhất các cụm có điểm
  let peer: { rank: number | null; of: number; avg: number | null; best: number | null; a: number | null } | null = null;
  if (!l1) {
    const sum = await periodSummary(actor, s.periodId).catch(() => null);
    const rows = (sum?.rows ?? []).filter((r) => r.a !== null) as { id: string; a: number; overallRank: number | null }[];
    const me = sum?.rows.find((r) => r.id === s.id);
    if (rows.length) peer = { rank: me && me.a !== null ? me.overallRank ?? null : null, of: rows.length, a: me?.a ?? null, avg: Math.round((rows.reduce((t, r) => t + r.a, 0) / rows.length) * 10) / 10, best: Math.max(...rows.map((r) => r.a)) };
  }
  const pdf = (await activeAttachments("SITE_KPI", [id])).get(id) ?? null;
  return {
    peer, pdf, pdfRequired: await pdfRequired(s.periodId),
    id: s.id, version: s.version, status: s.status, stage: STAGE_OF[s.status] ?? 2, returnReason: s.returnReason,
    period: s.period, snapshot: s.snapshot as { code: string; name: string; location: string; template: { code: string; name: string } },
    // Cấp 1 không thấy target (tự nhập số Tiêu chí 01–02); Cấp 2–3 thấy để đối chiếu
    config: cfg, stages, changes, access: acc, visibleStages, target: l1 ? null : targetOf(s),
    people: { preparer: who(s.preparerId), checker: s.checkerId === BY_ROLE ? levelLabel(2) : who(s.checkerId), finalizer: s.finalizerId === BY_ROLE ? levelLabel(3) : who(s.finalizerId) },
  };
}

/** Lưu số liệu cột đang xử lý (chưa gửi) */
export async function saveSheet(actor: Actor, id: string, version: number, input: unknown) {
  const s = await load(id);
  const acc = sheetAccess(actor, s);
  if (!acc.edit || acc.editStage === null) throw forbidden("Phiếu không ở bước của bạn hoặc đợt đã đóng");
  const parsed = siteKpiInputSchema.parse(input);
  const data = withTarget(s, acc.editStage === 0 ? noNa(parsed) : parsed, clearOwnOf(s, acc.editStage), acc.editStage === 0 && v18Of(s));
  const cfg = parseCfg(s.config);
  for (const c of cfg.criteria) if (data.values[c.code] === "NA" && !c.allowNa) throw invalid(`Tiêu chí ${c.code} không được nhập N/A`);
  await prisma.$transaction(async (tx) => {
    const r = await tx.siteKpiSheet.updateMany({ where: { id, version }, data: { version: { increment: 1 } } });
    if (!r.count) throw conflict();
    await tx.siteKpiEntry.upsert({
      where: { sheetId_stage: { sheetId: id, stage: acc.editStage! } },
      create: { sheetId: id, stage: acc.editStage!, input: data, byUserId: actor.id },
      update: { input: data, byUserId: actor.id },
    });
  });
  return { version: version + 1 };
}

async function move(actor: Actor, id: string, version: number, fn: (s: Loaded, acc: ReturnType<typeof sheetAccess>, cfg: SiteKpiConfig) => { to: EvalStatus; copyTo?: number; data?: Prisma.SiteKpiSheetUpdateManyMutationInput; action: string; reason?: string }) {
  const s = await load(id);
  const acc = sheetAccess(actor, s);
  const cfg = parseCfg(s.config);
  const m = fn(s, acc, cfg);
  await prisma.$transaction(async (tx) => {
    const r = await tx.siteKpiSheet.updateMany({ where: { id, version, status: s.status }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    if (!r.count) throw conflict();
    if (m.copyTo !== undefined) {
      let from = entryOf(s, m.copyTo - 1) ?? withTarget(s, emptySiteKpiInput());
      // BCH gửi lại: giữ N/A mà BKS đã tự ghi lần trước
      if (m.copyTo === 1 && s.entries.find((e) => e.stage === 1)?.byUserId) from = { ...from, values: { ...from.values, ...Object.fromEntries(Object.entries(entryOf(s, 1)!.values).filter(([, v]) => v === "NA")) } };
      await tx.siteKpiEntry.upsert({ where: { sheetId_stage: { sheetId: id, stage: m.copyTo } }, create: { sheetId: id, stage: m.copyTo, input: from, byUserId: null }, update: { input: from, byUserId: null } });
    }
    await audit({ actorId: actor.id, action: m.action, entityType: "SiteKpiSheet", entityId: id, before: { status: s.status }, after: { status: m.to }, reason: m.reason }, tx);
  });
}

const requireComplete = (s: Loaded, stage: number, cfg: SiteKpiConfig) => {
  const input = entryOf(s, stage);
  const miss = (input ? computeStage(cfg, input).missing : ["(chưa nhập)"]).filter((c) => !(stage === 0 && cfg.v18 && BKS_OWNED_CODES.includes(c)));
  if (miss.length) throw invalid(`Còn ${miss.length} mục chưa nhập: ${miss.slice(0, 12).join(", ")}${miss.length > 12 ? "…" : ""}`);
};

/** BCH gửi phiếu → BKS kiểm tra (BKS nhận sẵn số liệu BCH) */
export async function submitSheet(actor: Actor, id: string, version: number) {
  const s0 = await load(id);
  if (sheetAccess(actor, s0).canSubmit) { requireComplete(s0, 0, parseCfg(s0.config)); await requirePdf("SITE_KPI", id, s0.periodId); }
  return submitMove(actor, id, version);
}
const submitMove = (actor: Actor, id: string, version: number) => move(actor, id, version, (s, acc, cfg) => {
  if (!acc.canSubmit) throw forbidden();
  requireComplete(s, 0, cfg);
  return { to: EvalStatus.IN_REVIEW, copyTo: 1, data: { stage: 1, submittedAt: new Date(), returnReason: null }, action: "sitekpi.submitted" };
});
/** BKS xác nhận → BLĐ chốt (BLĐ nhận sẵn số liệu BKS) */
export const approveSheet = (actor: Actor, id: string, version: number, comment?: string) => move(actor, id, version, (s, acc, cfg) => {
  if (!acc.canApprove) throw forbidden();
  requireComplete(s, 1, cfg);
  return { to: EvalStatus.PENDING_FINAL, copyTo: 2, data: { stage: 2, returnReason: null }, action: "sitekpi.checked", reason: comment };
});
/** BLĐ chốt — cột BLĐ là điểm chính thức */
export const finalizeSheet = (actor: Actor, id: string, version: number, comment?: string) => move(actor, id, version, (s, acc, cfg) => {
  if (!acc.canFinalize) throw forbidden();
  requireComplete(s, 2, cfg);
  return { to: EvalStatus.FINALIZED, data: { finalizedAt: new Date() }, action: "sitekpi.finalized", reason: comment };
});
/** Trả lại: BKS → BCH bổ sung; BLĐ → BKS kiểm tra lại */
export const returnSheet = (actor: Actor, id: string, version: number, reason: string) => move(actor, id, version, (s, acc) => {
  if (!acc.canReturn) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do trả lại");
  const toBch = s.status === EvalStatus.IN_REVIEW;
  return { to: toBch ? EvalStatus.RETURNED : EvalStatus.IN_REVIEW, data: { stage: toBch ? 0 : 1, returnReason: reason.trim() }, action: "sitekpi.returned", reason };
});
/** Quản trị mở lại phiếu đã chốt (trước khi công bố) → về BLĐ */
export const reopenSheet = (actor: Actor, id: string, version: number, reason: string) => move(actor, id, version, (_s, acc) => {
  if (!acc.canReopen) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do mở lại");
  return { to: EvalStatus.PENDING_FINAL, data: { stage: 2, finalizedAt: null }, action: "sitekpi.reopened", reason };
});

/**
 * Quản trị: ĐÁNH GIÁ LẠI TỪ ĐẦU — xóa số liệu cả 3 cột (Cấp 1 · BKS · Lãnh đạo), phiếu về Nháp ở bước Cấp 1.
 * Giữ Thông tin cụm (target BKS thiết lập). Số liệu cũ lưu ở nhật ký (before) để tra cứu.
 */
export async function resetSheet(actor: Actor, id: string, version: number, reason: string) {
  if (!reason?.trim()) throw invalid("Cần nhập lý do đánh giá lại");
  const s = await load(id);
  if (!sheetAccess(actor, s).canReset) throw forbidden("Chỉ quản trị đợt, khi đợt chưa công bố và phiếu đã có số liệu");
  await prisma.$transaction(async (tx) => {
    const r = await tx.siteKpiSheet.updateMany({ where: { id, version }, data: { status: EvalStatus.DRAFT, stage: 0, submittedAt: null, finalizedAt: null, returnReason: null, version: { increment: 1 } } });
    if (!r.count) throw conflict();
    await tx.siteKpiEntry.deleteMany({ where: { sheetId: id } });
    await retireAttachment(tx, "SITE_KPI", id); // chấm lại từ đầu → bản in cũ hết hiệu lực
    await audit({ actorId: actor.id, action: "sitekpi.reset", entityType: "SiteKpiSheet", entityId: id, before: { status: s.status, entries: s.entries.map((e) => ({ stage: e.stage, input: e.input })) }, after: { status: EvalStatus.DRAFT }, reason: reason.trim() }, tx);
  });
}

/** Quản trị: đánh giá lại từ đầu TOÀN BỘ phiếu cụm của đợt (chưa công bố) */
export async function resetPeriodSheets(actor: Actor, periodId: string, reason: string) {
  if (!canAdmin(actor, "dot-xet")) throw forbidden("Chỉ quản trị đợt");
  if (!reason?.trim()) throw invalid("Cần nhập lý do đánh giá lại");
  const p = await prisma.period.findUnique({ where: { id: periodId }, select: { status: true } });
  if (!p) throw notFound("Không tìm thấy đợt");
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố — không đánh giá lại được");
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId, OR: [{ status: { not: EvalStatus.DRAFT } }, { entries: { some: {} } }] }, include: { entries: true } });
  await prisma.$transaction(async (tx) => {
    for (const s of sheets) {
      await tx.siteKpiSheet.update({ where: { id: s.id }, data: { status: EvalStatus.DRAFT, stage: 0, submittedAt: null, finalizedAt: null, returnReason: null, version: { increment: 1 } } });
      await tx.siteKpiEntry.deleteMany({ where: { sheetId: s.id } });
      await retireAttachment(tx, "SITE_KPI", s.id);
      await audit({ actorId: actor.id, action: "sitekpi.reset", entityType: "SiteKpiSheet", entityId: s.id, before: { status: s.status, entries: s.entries.map((e) => ({ stage: e.stage, input: e.input })) }, after: { status: EvalStatus.DRAFT }, reason: `${reason.trim()} (toàn đợt)` }, tx);
    }
  }, { timeout: 120_000 });
  return { reset: sheets.length };
}

/** Danh sách phiếu: người được phân công thấy phiếu của mình; HĐQT/quản trị/xem báo cáo thấy toàn bộ */
/** Chỉ cụm có chấm KPI tập thể (cụm "chỉ đánh giá cá nhân" — vd nhà tư — không vào danh sách / tổng hợp) */
const ON = { site: { clusterKpi: true } } as const;

export async function listSheets(actor: Actor, periodId?: string) {
  const all = canViewAllSiteKpi(actor);
  const sheets = await prisma.siteKpiSheet.findMany({
    where: { ...ON, ...(periodId ? { periodId } : {}), ...(all ? { period: periodScope(actor) } : { OR: [{ preparerId: actor.id }, { checkerId: actor.id }, { finalizerId: actor.id }, ...(isLevel2(actor) ? [{ checkerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ finalizerId: BY_ROLE }] : [])] }) },
    include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } },
    orderBy: [{ period: { startDate: "desc" } }, { createdAt: "asc" }],
  });
  // Chỉ phiếu đã đến lượt mình xem (Cấp 2 từ khi Cấp 1 gửi, Cấp 3 từ khi BKS chuyển lên…)
  return sheets.filter((s) => sheetAccess(actor, s).view).map((s) => {
    const cfg = parseCfg(s.config);
    const stage = STAGE_OF[s.status] ?? 2;
    const l1 = s.preparerId === actor.id && !holdsLevel(actor, s.checkerId, 2) && !holdsLevel(actor, s.finalizerId, 3);
    const lk = (l1 ? [0] : [2, 1, 0]).find((k) => entryOf(s, k)); // BCH chỉ thấy cột của mình
    const latest = lk !== undefined ? entryOf(s, lk) : null;
    const r = latest ? computeStage(cfg, latest, { noteRule: lk === 0 }) : null;
    const acc = sheetAccess(actor, s);
    return {
      id: s.id, period: s.period, status: s.status, stage, snapshot: s.snapshot as { code: string; name: string; location: string },
      aTemp: r?.aTemp ?? null, classTemp: l1 ? null : r?.classTemp ?? null, flags: l1 ? [] : r?.flags ?? [], missing: r?.missing.length ?? null,
      myTurn: acc.edit, role: s.preparerId === actor.id ? "Người lập" : holdsLevel(actor, s.checkerId, 2) ? "BKS kiểm tra" : holdsLevel(actor, s.finalizerId, 3) ? "BLĐ chốt" : null,
    };
  });
}

/** Phiếu KPI cụm đang chờ chính người dùng xử lý (cho "Việc của tôi" và số trên menu) */
export async function myKpiSheetTasks(actor: Actor) {
  const sheets = await prisma.siteKpiSheet.findMany({
    where: { ...ON, OR: [
      { preparerId: actor.id, status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] }, period: { status: PeriodStatus.OPEN } },
      { checkerId: isLevel2(actor) ? { in: [actor.id, BY_ROLE] } : actor.id, status: EvalStatus.IN_REVIEW, period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } },
      { finalizerId: isLevel3(actor) ? { in: [actor.id, BY_ROLE] } : actor.id, status: EvalStatus.PENDING_FINAL, period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } },
    ] },
    select: { id: true, status: true, snapshot: true },
  });
  return sheets.map((s) => ({ id: s.id, status: s.status, name: (s.snapshot as { name?: string }).name ?? "Cụm công trình" }));
}

/** Có liên quan tới KPI cụm không (để hiện menu) */
export async function hasSiteKpiAccess(actor: Actor) {
  if (canViewAllSiteKpi(actor)) return (await prisma.siteKpiSheet.count({ where: ON })) > 0;
  return (await prisma.siteKpiSheet.count({ where: { ...ON, OR: [{ preparerId: actor.id }, { checkerId: actor.id }, { finalizerId: actor.id }, ...(isLevel2(actor) ? [{ checkerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ finalizerId: BY_ROLE }] : [])] } })) > 0;
}

/** Bảng tổng hợp các cụm của 1 đợt (dùng cột mới nhất đã có; chính thức khi mọi phiếu đã chốt) */
/** Bảng tổng hợp KPI cụm của đợt — tính trên TOÀN BỘ cụm (TC2 so bình quân, xếp hạng chung); đại diện chỉ nhận dòng cụm của mình */
export async function periodSummary(actor: Actor, periodId: string) {
  const vs = await viewScope(actor);
  if (!vs.all && !vs.siteIds.length && !canViewAllSiteKpi(actor)) throw forbidden("Bạn không có quyền xem tổng hợp KPI cụm");
  assertSeePeriod(actor, await prisma.period.findUnique({ where: { id: periodId }, select: { isDemo: true, code: true } }));
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId, ...ON }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } }, orderBy: { createdAt: "asc" } });
  if (!sheets.length) return null;
  const cfg = parseCfg(sheets[0].config);
  const wide = vs.all || canViewAllSiteKpi(actor);
  const list = sheets.map((s, i) => {
    // BCH (Cấp 1) chỉ thấy số liệu cột của mình — không lộ BKS kiểm tra / BLĐ chốt
    const l1 = s.preparerId === actor.id && !holdsLevel(actor, s.checkerId, 2) && !holdsLevel(actor, s.finalizerId, 3);
    const lk = (l1 ? [0] : [2, 1, 0]).find((k) => entryOf(s, k));
    const input = (lk !== undefined ? entryOf(s, lk) : null) ?? withTarget(s, emptySiteKpiInput());
    const stage = computeStage(cfg, input, { noteRule: lk === 0 }); // cột BCH: thiếu diễn giải → 50% điểm tiêu chí
    return { id: s.id, order: i + 1, input, stage, missingCount: stage.missing.length };
  });
  const all = summarize(cfg, list);
  // Không xem toàn bộ: số liệu tổng hợp (bình quân, số cụm tốt, gắn cờ, đủ số liệu) chỉ tính trên cụm được giao — không lộ cụm khác
  // Người chấm Cấp 1: chỉ thống kê phiếu đã gửi Cấp 2 (phiếu nháp không tính)
  const own = wide ? null : new Set(sheets.filter((s) => vs.siteIds.includes(s.siteId) && s.status !== EvalStatus.DRAFT).map((s) => s.id));
  const vis = own ? all.rows.filter((r) => own.has(r.id)) : all.rows;
  const valid = vis.map((r) => r.a).filter((v): v is number => typeof v === "number");
  const goodMin = [...cfg.grading].sort((x, y) => y.min - x.min)[Math.min(1, cfg.grading.length - 1)].min;
  // Người chấm: không lộ hạng so với cụm khác, bình quân / ngưỡng phạt toàn công ty
  const sum = own ? { ...all, avgPenaltyRate: null, threshold: null, rows: all.rows.map((r) => ({ ...r, overallRank: null, penaltyRank: null, classification: null, flag: "" })), average: valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : null, goodOrBetter: valid.filter((v) => v >= goodMin).length, flagged: vis.filter((r) => r.flag).length, complete: vis.filter((r) => r.missingCount === 0).length } : all;
  return {
    config: cfg, official: (own ? sheets.filter((s) => own.has(s.id)) : sheets).every((s) => s.status === EvalStatus.FINALIZED), ...sum,
    rows: sum.rows.filter((r) => !own || own.has(r.id)).map((r) => {
      const s = sheets.find((x) => x.id === r.id)!;
      const it = list.find((x) => x.id === r.id)!;
      return { ...r, status: s.status, siteId: s.siteId, snapshot: s.snapshot as { code: string; name: string; location: string }, kLabel: it.stage.kTier?.label ?? null, kApplied: it.stage.kApplied, plan: it.input.plan, actualSL: it.input.actualSL, slCum: it.stage.tc2m24 !== undefined ? it.input.actualSL : it.input.slCum, penalty: it.input.penalty, unresolved: it.input.unresolved };
    }),
  };
}

/**
 * Diễn biến KPI từng cụm qua các đợt (tối đa `limit` đợt gần nhất có phiếu), mới → cũ.
 * Mỗi ô: điểm A, xếp loại, chính thức hay tạm tính. Cụm nhận diện theo công trình (siteId).
 */
export async function siteKpiHistory(actor: Actor, limit = 5) {
  const vs = await viewScope(actor);
  if (!vs.all && !vs.siteIds.length && !canViewAllSiteKpi(actor)) throw forbidden("Bạn không có quyền xem diễn biến KPI cụm");
  const periods = await prisma.period.findMany({
    where: { siteKpiSheets: { some: {} }, ...periodScope(actor) }, orderBy: { startDate: "desc" }, take: limit, select: { id: true, name: true, startDate: true },
  });
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId: { in: periods.map((p) => p.id) }, ...ON }, select: { id: true, siteId: true, periodId: true, snapshot: true } });
  const siteOf = new Map(sheets.map((s) => [s.id, s.siteId]));
  const cells = new Map<string, Map<string, { a: number | null; classification: string | null; official: boolean; rank: number | null }>>();
  for (const p of periods) {
    const s = await periodSummary(actor, p.id);
    if (!s) continue;
    for (const r of s.rows) {
      const site = siteOf.get(r.id);
      if (!site) continue;
      if (!cells.has(site)) cells.set(site, new Map());
      cells.get(site)!.set(p.id, { a: r.a, classification: r.classification, official: r.status === EvalStatus.FINALIZED, rank: r.a === null ? null : r.overallRank });
    }
  }
  // Tên cụm theo đợt mới nhất có phiếu
  const label = new Map<string, { code: string; name: string; location: string }>();
  for (const p of periods) for (const s of sheets.filter((x) => x.periodId === p.id)) if (!label.has(s.siteId)) label.set(s.siteId, s.snapshot as { code: string; name: string; location: string });
  const rows = [...cells.entries()].map(([siteId, m]) => {
    const vals = periods.map((p) => m.get(p.id) ?? null);
    const [cur, prev] = [vals[0]?.a ?? null, vals[1]?.a ?? null];
    return { siteId, ...label.get(siteId)!, cells: vals, delta: cur !== null && prev !== null ? Math.round((cur - prev) * 10) / 10 : null };
  }).sort((x, y) => (y.cells[0]?.a ?? -1) - (x.cells[0]?.a ?? -1) || x.code.localeCompare(y.code));
  return { periods, rows };
}

/**
 * Kết quả KPI cụm theo từng công trình của 1 đợt (dùng nội bộ cho KPI cá nhân theo chức danh — không kiểm quyền xem tổng hợp).
 * official = phiếu cụm đã được BLĐ chốt; chỉ khi đó xếp loại cụm mới dùng để xét thi đua cá nhân.
 */
export async function siteKpiResultsBySite(periodId: string) {
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId, ...ON }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } }, orderBy: { createdAt: "asc" } });
  const out = new Map<string, { a: number | null; classification: string | null; flag: string; official: boolean; code: string; name: string; none?: boolean }>();
  // Cụm chỉ đánh giá cá nhân (không chấm KPI cụm): đánh dấu none — xét thi đua cá nhân không phụ thuộc xếp loại cụm
  for (const x of await prisma.site.findMany({ where: { clusterKpi: false }, select: { id: true, code: true, name: true } })) out.set(x.id, { a: null, classification: null, flag: "", official: true, code: x.code, name: x.name, none: true });
  if (!sheets.length) return out;
  const cfg = parseCfg(sheets[0].config);
  const list = sheets.map((s, i) => {
    const lk = [2, 1, 0].find((k) => entryOf(s, k));
    const input = (lk !== undefined ? entryOf(s, lk) : null) ?? withTarget(s, emptySiteKpiInput());
    const stage = computeStage(cfg, input, { noteRule: lk === 0 });
    return { id: s.id, order: i + 1, input, stage, missingCount: stage.missing.length };
  });
  const sum = summarize(cfg, list);
  for (const r of sum.rows) {
    const s = sheets.find((x) => x.id === r.id)!;
    const snap = s.snapshot as { code: string; name: string };
    out.set(s.siteId, { a: r.a, classification: r.classification, flag: r.flag, official: s.status === EvalStatus.FINALIZED, code: snap.code, name: snap.name });
  }
  return out;
}

// ───────── Mục tiêu BKS giao cho từng cụm (kế hoạch sản lượng cam kết) ─────────
export const canSetSiteTargets = (a: Actor) => isLevel2(a) || canAdmin(a, "dot-xet");
const num = z.number().min(0).max(1e9).nullable().default(null);
export const siteTargetsSchema = z.object({ rows: z.array(z.object({
  sheetId: z.string(), contractCount: z.number().int().min(0).max(1e6).nullable().default(null), contractValue: num, plan: num, actualSL: num, docValue: num, penalty: num, unresolved: num,
  noCommit: z.boolean().default(false), explain: z.enum(["Phù hợp", "Không phù hợp", "Chưa có"]).nullable().default(null), note: z.string().trim().max(500).nullable().default(null),
})).max(2000) });

/** Bảng mục tiêu của đợt: mỗi cụm 1 dòng (BKS nhập) */
export async function siteTargetBoard(actor: Actor, periodId: string) {
  if (!canSetSiteTargets(actor)) return null;
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId, ...ON }, select: { id: true, status: true, target: true, snapshot: true, entries: { where: { stage: 0 }, select: { input: true } } }, orderBy: { createdAt: "asc" } });
  return sheets.map((s) => {
    const snap = s.snapshot as { code: string; name: string };
    const own = s.entries[0] ? siteKpiInputSchema.safeParse(s.entries[0].input) : null;
    return { sheetId: s.id, code: snap.code, name: snap.name, status: s.status, locked: s.status === EvalStatus.FINALIZED, target: targetOf(s), bch: own?.success ? { plan: own.data.plan, noCommit: !!own.data.noCommit } : null };
  });
}

/** BKS lưu mục tiêu (trống + không tick = bỏ mục tiêu, BCH tự nhập lại). Phiếu đã chốt không đổi. */
export async function saveSiteTargets(actor: Actor, periodId: string, input: unknown) {
  if (!canSetSiteTargets(actor)) throw forbidden("Chỉ Ban Kiểm soát / quản trị đợt thiết lập target cụm");
  const { rows } = siteTargetsSchema.parse(input);
  const p = await prisma.period.findUnique({ where: { id: periodId }, select: { status: true } });
  if (!p || p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố — không đổi target");
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId, id: { in: rows.map((r) => r.sheetId) } }, select: { id: true, status: true, target: true, snapshot: true } });
  let n = 0;
  await prisma.$transaction(async (tx) => {
    for (const r of rows) {
      const s = sheets.find((x) => x.id === r.sheetId);
      if (!s || s.status === EvalStatus.FINALIZED) continue;
      const cand: SiteTarget = { ...EMPTY_TARGET, ...r, plan: r.noCommit ? null : r.plan, note: r.note || null };
      delete (cand as Partial<SiteTarget> & { sheetId?: string }).sheetId;
      const next = targetOf({ target: cand as unknown as Prisma.JsonValue });
      if (JSON.stringify(targetOf(s)) === JSON.stringify(next)) continue;
      await tx.siteKpiSheet.update({ where: { id: s.id }, data: { target: next ?? Prisma.DbNull, version: { increment: 1 } } });
      await audit({ actorId: actor.id, action: "sitekpi.target_set", entityType: "SiteKpiSheet", entityId: s.id, before: targetOf(s), after: next, reason: (s.snapshot as { code?: string }).code }, tx);
      n++;
    }
  });
  return { changed: n };
}
