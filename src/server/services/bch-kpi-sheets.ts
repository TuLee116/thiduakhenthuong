/**
 * Phiếu KPI cá nhân Ban chỉ huy công trường — nhập liệu và luồng xử lý:
 *   Người đánh giá cấp 1 nhập Thực tế + Diễn giải [cột 0] → gửi → BKS duyệt [cột 1], ghi nhận ĐKKC → Lãnh đạo [cột 2, nhận sẵn số BKS,
 *   được chỉnh như BKS] chốt. Điểm chính thức = cột cuối cùng có số (Lãnh đạo, không có thì BKS).
 *   BKS nhận sẵn số liệu cấp 1, chỉ sửa ô có căn cứ (ghi căn cứ); trả lại → về cấp 1. Quản trị mở lại phiếu đã duyệt (trước công bố).
 *   Xét thi đua dùng xếp loại KPI cụm của chính đợt (chỉ khi phiếu cụm đã chốt).
 */
import ExcelJS from "exceljs";
import { EvalStatus, PeriodStatus, type BchKpiSheet, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { assertExcel, canAdmin, canExcel, type Actor, viewAdmin } from "@/lib/auth";
import { loginId } from "@/lib/email";
import { assertSeePeriod, canSeePeriod, periodScope } from "@/lib/demo";
import { awardBch, bchChanged, classifyBch, computeBch, mergeBchInputs, type BchConfig, type BchValue, type BchDkkc, type BchInput, type BchResult, type BchTitle } from "@/server/kpi/bch-kpi";
import { weightedScore } from "@/lib/work-parts";
import { MERGED, gateAccess, groupOf, groupsBy, isMerged, partWeight, type Grp } from "@/lib/merge-parts";
import { siteKpiResultsBySite } from "./site-kpi-sheets";
import { viewScope } from "./access";
import { BY_ROLE, assessorWhere, flowAccess, holdsLevel, isAssessor, isLevel2, isLevel3, level1Only, levelLabel, stageView } from "@/lib/levels";

export const BCH_STAGE = ["Cấp 1 – Đại diện đánh giá", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"] as const;
/** Cấp 3 (Lãnh đạo) nhận sẵn số BKS, được chỉnh như BKS; kết quả chính thức = cột Lãnh đạo */
const STAGE_OF: Partial<Record<EvalStatus, number>> = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 1, PENDING_FINAL: 2 };
/** Trạng thái chung của người kiêm nhiệm = phần chậm nhất */
const STATUS_ORDER: EvalStatus[] = [EvalStatus.DRAFT, EvalStatus.RETURNED, EvalStatus.IN_REVIEW, EvalStatus.PENDING_FINAL, EvalStatus.FINALIZED];

type SheetCfg = Pick<BchConfig, "grading" | "fallback" | "dkkcCap" | "dkkc" | "formula"> & { title: BchTitle };
type Snap = { code: string; fullName: string; position: string; grade: string; department: string; location: string; site: { code: string; name: string; location: string } | null; title: { no: number; name: string; section: string; grade: string }; template: { code: string; name: string } };
type Loaded = BchKpiSheet & { entries: { stage: number; input: Prisma.JsonValue; byUserId: string | null; updatedAt: Date }[]; period: { id: string; name: string; status: PeriodStatus; paused: boolean; isDemo: boolean; code: string } };
type Db = Pick<Prisma.TransactionClient, "bchKpiSheet" | "bchKpiEntry" | "user">;

const valueSchema = z.union([z.number().min(0).max(1e12), z.enum(["Đạt", "Không đạt", "N/A"]), z.null()]);
export const bchInputSchema = z.object({
  values: z.record(z.string(), valueSchema),
  notes: z.record(z.string(), z.string().trim().max(1000)).default({}),
  subs: z.record(z.string(), z.number().min(0).nullable()).optional(),
  projects: z.number().int().min(0).max(500).nullable().optional(),
  /** B5 — kế hoạch / chỉ số giao của tiêu chí KH */
  plans: z.record(z.string(), z.number().min(0).max(1e12).nullable()).optional(),
  /** Căn cứ điều chỉnh của BKS theo tiêu chí (không ảnh hưởng điểm) */
  bksNotes: z.record(z.string(), z.string().trim().max(1000)).optional(),
});
export const dkkcSchema = z.object({ I: z.boolean().optional(), II: z.boolean().optional(), III: z.boolean().optional(), IV: z.boolean().optional(), LT: z.boolean().optional() });
const emptyInput = (): BchInput => ({ values: {}, notes: {} });

async function load(id: string): Promise<Loaded & { grp: Grp | null }> {
  const s = await prisma.bchKpiSheet.findUnique({ where: { id }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  if (!s) throw notFound("Không tìm thấy phiếu KPI chức danh");
  return { ...s, grp: groupOf(await prisma.bchKpiSheet.findMany({ where: { periodId: s.periodId, userId: s.userId }, select: { id: true, status: true, createdAt: true } })) };
}
const keyOf = (x: { periodId: string; userId: string }) => `${x.periodId}|${x.userId}`;
/** Nhóm kiêm nhiệm của các phiếu (theo người + đợt) */
async function groupsFor(rows: { periodId: string; userId: string }[]) {
  if (!rows.length) return new Map<string, Grp | null>();
  const sibs = await prisma.bchKpiSheet.findMany({ where: { periodId: { in: [...new Set(rows.map((x) => x.periodId))] }, userId: { in: [...new Set(rows.map((x) => x.userId))] } }, select: { id: true, status: true, createdAt: true, periodId: true, userId: true } });
  return groupsBy(sibs, keyOf);
}

/** Số liệu Cấp 1 gộp của nhóm kiêm nhiệm (bình quân theo trọng số) + ghi chú ai chấm bao nhiêu */
async function mergedL1(db: Db, s: { periodId: string; userId: string; config: Prisma.JsonValue }) {
  const sibs = await db.bchKpiSheet.findMany({ where: { periodId: s.periodId, userId: s.userId }, select: { id: true, weight: true, assessorId: true, createdAt: true, entries: { where: { stage: 0 }, select: { input: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const names = new Map((await db.user.findMany({ where: { id: { in: sibs.map((x) => x.assessorId) } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
  return mergeBchInputs(cfgOf(s).title, sibs.map((x) => ({ name: names.get(x.assessorId) ?? "—", weight: partWeight(x, sibs.length), input: x.entries[0] ? (bchInputSchema.parse(x.entries[0].input) as BchInput) : null })));
}
/** Ghi số liệu gộp vào cột BKS của phiếu chính */
async function writeMerged(db: Db, primaryId: string, s: { periodId: string; userId: string; config: Prisma.JsonValue }) {
  const { input } = await mergedL1(db, s);
  const prev = await db.bchKpiEntry.findUnique({ where: { sheetId_stage: { sheetId: primaryId, stage: 1 } }, select: { input: true, byUserId: true } });
  const data = { ...keepNa(input, prev), [MERGED]: true } as Prisma.InputJsonValue;
  await db.bchKpiEntry.upsert({ where: { sheetId_stage: { sheetId: primaryId, stage: 1 } }, create: { sheetId: primaryId, stage: 1, input: data }, update: { input: data, byUserId: null } });
  await db.bchKpiSheet.update({ where: { id: primaryId }, data: { version: { increment: 1 } } });
}
const cfgOf = (s: { config: Prisma.JsonValue }) => s.config as unknown as SheetCfg;
/** Cấp 1 KHÔNG ghi N/A (phải nhập số / Đạt – Không đạt); chỉ BKS, Lãnh đạo ghi. Phiếu nháp cũ có N/A → coi như chưa nhập */
const noNa = <T extends { values: Record<string, BchValue> }>(x: T): T => ({ ...x, values: Object.fromEntries(Object.entries(x.values).map(([k, v]) => [k, v === "N/A" ? null : v])) });
const entryOf = (s: Loaded, stage: number): (BchInput & { bksNotes?: Record<string, string> }) | null => {
  const e = s.entries.find((x) => x.stage === stage);
  if (!e) return null;
  const inp = bchInputSchema.parse(e.input) as BchInput & { bksNotes?: Record<string, string> };
  return stage === 0 && (s.status === EvalStatus.DRAFT || s.status === EvalStatus.RETURNED) ? noNa(inp) : inp;
};
/** Cấp 1 gửi lại sau khi bị trả: giữ N/A mà BKS đã tự ghi (cột BKS có người lưu), không bắt BKS tích lại */
const keepNa = <T extends { values: Record<string, BchValue> }>(next: T, prev?: { input: Prisma.JsonValue; byUserId: string | null } | null): T => {
  if (!prev?.byUserId) return next;
  const na = Object.entries((bchInputSchema.parse(prev.input) as BchInput).values).filter(([, v]) => v === "N/A");
  return na.length ? { ...next, values: { ...next.values, ...Object.fromEntries(na) } } : next;
};

/** Cột Lãnh đạo: phiếu đã tới / qua bước Lãnh đạo mà chưa có cột này (gửi trước khi Lãnh đạo được chấm) → lấy số BKS */
const entryOf2 = (s: Loaded) => entryOf(s, 2) ?? (s.approverId !== null && (s.status === EvalStatus.PENDING_FINAL || s.status === EvalStatus.FINALIZED) && entryOf(s, 1) ? { ...entryOf(s, 1)!, bksNotes: {} } : null);

/** Xem toàn bộ phiếu KPI chức danh: quản trị, HĐQT, người xem báo cáo toàn công ty */
export function canViewAllBch(a: Actor) {
  return !!a.seesAllResults || canAdmin(a, "any");
}

export function bchAccess(a: Actor, s: Pick<BchKpiSheet, "id" | "status" | "assessorId" | "assessorIds" | "reviewerId" | "userId" | "approverId"> & { period: { status: PeriodStatus; isDemo: boolean; code: string; paused?: boolean } }, grp?: Grp | null) {
  const live = (s.period.status === PeriodStatus.OPEN || s.period.status === PeriodStatus.CLOSED) && !s.period.paused; // tạm dừng: chặn mọi thao tác
  const f = flowAccess(a, s, { live, isSubject: a.id === s.userId });
  // Người được đánh giá xem phiếu khi đã chốt VÀ đợt đã công bố (cùng quy tắc với hồ sơ thường)
  const self = a.id === s.userId && s.status === EvalStatus.FINALIZED && s.period.status === PeriodStatus.PUBLISHED;
  const view = self || (canSeePeriod(a, s.period) && stageView(a, s, { l1: isAssessor(a, s), admin: viewAdmin(a), wide: canViewAllBch(a) }));
  // Kiêm nhiệm: Cấp 2/3 chỉ thao tác trên phiếu chính (đã gộp), khi đủ phiếu Cấp 1
  return gateAccess({ ...f, view, canReopen: s.status === EvalStatus.FINALIZED && live && canAdmin(a, "dot-xet") }, grp, s.id);
}

/** Kết quả 1 phiếu: cấp 1, BKS, điểm chính thức (BKS), xét thi đua theo xếp loại cụm */
function results(s: Loaded, cluster: { classification: string | null; official: boolean; a: number | null; flag: string; none?: boolean } | null) {
  const cfg = cfgOf(s);
  const dk = (s.dkkc ?? {}) as BchDkkc;
  const inputs = [entryOf(s, 0), entryOf(s, 1), entryOf2(s)];
  const res = inputs.map((inp) => (inp ? computeBch(cfg, cfg.title, inp, dk) : null)) as (BchResult | null)[];
  const official = res[2] ?? res[1] ?? null;
  const latest = res[2] ?? res[1] ?? res[0];
  const clusterClass = cluster?.official ? cluster.classification : null;
  const award = latest ? awardBch(cfg, cfg.title, latest, dk, clusterClass, !!cluster?.none) : null;
  const changed = inputs[0] && inputs[1] ? bchChanged(cfg.title, inputs[0], inputs[1]) : [];
  /** Tiêu chí Lãnh đạo chỉnh so với BKS */
  const changed3 = inputs[1] && inputs[2] ? bchChanged(cfg.title, inputs[1], inputs[2]) : [];
  return { cfg, dk, inputs, res, official, latest, award, changed, changed3 };
}

/** Điểm A Cấp 1 của các phiếu (BTH đề xuất khen thưởng: "Điểm KPI BCH đánh giá" — không gồm điểm BKS) */
export async function level1Scores(ids: string[]) {
  if (!ids.length) return new Map<string, number | null>();
  const ss = await prisma.bchKpiSheet.findMany({ where: { id: { in: ids } }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  return new Map(ss.map((s) => [s.id, results(s, null).res[0]?.a ?? null]));
}

export async function getBchView(actor: Actor, id: string, opts: { part?: boolean } = {}) {
  let s = await load(id);
  // Kiêm nhiệm đã gộp: phần của người chấm khác (hoặc ?ban=cap1) = BẢN CHẤM CẤP 1 ĐỘC LẬP, chỉ xem; chấm theo luồng chỉ trên phiếu gộp
  const partMode = !!s.grp?.ready && (opts.part || (s.id !== s.grp.primaryId && !isAssessor(actor, s)));
  // Nhóm kiêm nhiệm đã đủ phiếu Cấp 1 nhưng phiếu chính chưa gộp (dữ liệu trước khi có gộp phiếu) → gộp ngay cho BKS
  if (!partMode && s.grp?.ready && s.grp.primaryId === s.id && s.status === EvalStatus.IN_REVIEW && !isMerged(s.entries.find((e) => e.stage === 1)?.input)) {
    await prisma.$transaction((tx) => writeMerged(tx, s.id, s));
    s = await load(id);
  }
  const acc0 = bchAccess(actor, s, s.grp);
  if (!acc0.view) throw forbidden("Bạn không có quyền xem phiếu KPI chức danh này");
  const acc = partMode ? { ...acc0, myTurn: false, edit: false, editStage: null, canSubmit: false, canForward: false, canFinalize: false, canReturn: false, canReopen: false } : acc0;
  const clusters = s.siteId ? await siteKpiResultsBySite(s.periodId) : new Map();
  const cluster = s.siteId ? clusters.get(s.siteId) ?? null : null;
  const r = results(s, cluster);
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set([s.assessorId, ...s.assessorIds]), s.reviewerId, ...(s.approverId ? [s.approverId] : [])] } }, select: { id: true, fullName: true, email: true, code: true } });
  const who = (uid: string, level?: 2 | 3) => { if (uid === BY_ROLE && level) return levelLabel(level); const u = people.find((x) => x.id === uid); return u ? `${u.fullName}${u.email ? ` (${loginId(u.email)})` : ""}` : "—"; };
  // Cấp 1 không thấy cột / điểm BKS duyệt
  const viewerL1 = level1Only(actor, s, canViewAllBch(actor) && canSeePeriod(actor, s.period));
  const l1 = partMode || viewerL1;
  const visibleStages = l1 ? [0] : s.approverId !== null ? [0, 1, 2] : [0, 1];
  // Phiếu gộp (BKS / Lãnh đạo): cột Cấp 1 = số liệu gộp các người chấm; rê chuột xem ai chấm bao nhiêu
  const merged = !!s.grp && s.grp.primaryId === s.id && s.grp.ready && !l1;
  let l1By: Record<string, string> | null = null;
  if (merged) {
    const m = await mergedL1(prisma, s);
    r.inputs[0] = m.input;
    r.res[0] = computeBch(r.cfg, r.cfg.title, m.input, r.dk);
    r.changed = r.inputs[1] ? bchChanged(r.cfg.title, m.input, r.inputs[1]) : [];
    l1By = m.by;
  }
  // Kiêm nhiệm: các phần cùng người cùng đợt + điểm chung
  const sibs = await prisma.bchKpiSheet.findMany({ where: { periodId: s.periodId, userId: s.userId }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  let group = null;
  if (sibs.length > 1 || s.weight !== null) {
    const parts = sibs.map((x) => ({ id: x.id, current: x.id === s.id, site: (x.snapshot as unknown as Snap).site, weight: partWeight(x, sibs.length), status: x.status, a: results(x, null).res[0]?.a ?? null, canOpen: bchAccess(actor, x, s.grp).view, assessor: x.assessorId }));
    const coverage = Math.round(parts.reduce((t, x) => t + x.weight, 0) * 100) / 100;
    // Đã gộp: điểm chung = điểm phiếu gộp (BKS) · chưa gộp / Cấp 1: Σ trọng số × điểm A Cấp 1 từng phần
    const prim = s.grp ? sibs.find((x) => x.id === s.grp!.primaryId) : null;
    const pm = prim && isMerged(prim.entries.find((e) => e.stage === 1)?.input) && !l1 ? results(prim, null).latest : null;
    const a = pm ? pm.a : coverage >= 99.9 ? weightedScore(parts) : null;
    const names = await prisma.user.findMany({ where: { id: { in: parts.map((x) => x.assessor) } }, select: { id: true, fullName: true } });
    // Người chấm Cấp 1 (kiêm nhiệm): chỉ thấy phần mình chấm — không thấy điểm / tên người chấm khác, không có điểm chung
    const shown = viewerL1 ? parts.filter((x) => isAssessor(actor, sibs.find((y) => y.id === x.id)!)) : parts;
    const ga = viewerL1 ? null : a;
    group = {
      parts: shown.map(({ assessor, ...x }) => ({ ...x, assessor: names.find((n) => n.id === assessor)?.fullName ?? "—" })),
      coverage, a: ga, classification: ga === null ? null : classifyBch(r.cfg, ga), hidden: parts.length - shown.length, weight: partWeight(s, sibs.length),
      primaryId: s.grp?.primaryId ?? s.id, ready: s.grp?.ready ?? false, merged, waiting: acc.waiting, part: partMode,
    };
  }
  // Cấp 1 kiêm nhiệm: chỉ thấy TÊN người cùng chấm (để chủ động liên hệ) — không thấy phần, trọng số, điểm của họ
  const coIds = viewerL1 && sibs.length > 1 ? [...new Set(sibs.flatMap((x) => [x.assessorId, ...x.assessorIds]))].filter((id) => id !== actor.id) : [];
  const coAssessors = coIds.length ? (await prisma.user.findMany({ where: { id: { in: coIds } }, select: { fullName: true }, orderBy: { fullName: "asc" } })).map((u) => u.fullName) : [];
  return {
    // Kiêm nhiệm (các phần, trọng số, người chấm khác): chỉ BKS / Lãnh đạo thấy — Cấp 1 không thấy để tránh cảm tính
    group: viewerL1 ? null : group, excel: canExcel(actor), l1By: viewerL1 ? null : l1By, coAssessors,
    id: s.id, version: s.version, status: s.status, stage: STAGE_OF[s.status] ?? 1, returnReason: s.returnReason, period: s.period,
    snapshot: s.snapshot as unknown as Snap, config: r.cfg, dkkc: r.dk, visibleStages,
    stages: [0, 1, 2].map((k) => (visibleStages.includes(k) ? { stage: k, label: merged && k === 0 ? "Cấp 1 – gộp các người chấm" : partMode && k === 0 ? "Cấp 1 – bản chấm độc lập" : BCH_STAGE[k], input: r.inputs[k], result: r.res[k] } : { stage: k, label: BCH_STAGE[k], input: null, result: null })),
    award: l1 ? null : r.award, changed: l1 ? [] : r.changed, changed3: l1 ? [] : r.changed3, cluster: l1 ? null : cluster, access: acc,
    // Cấp 1 kiêm nhiệm: ô "Cấp 1" ghi họ tên các người cùng chấm (chỉ tên)
    people: { assessor: merged && group ? group.parts.map((x) => x.assessor).join(" · ") : [[...new Set([s.assessorId, ...s.assessorIds])].map((x) => who(x)).join(" · "), ...coAssessors].join(" · "), reviewer: who(s.reviewerId, 2), approver: s.approverId !== null ? who(s.approverId, 3) : null },
  };
}

export async function saveBchSheet(actor: Actor, id: string, version: number, input: unknown, dkkc?: unknown) {
  const s = await load(id);
  const acc = bchAccess(actor, s, s.grp);
  if (!acc.edit || acc.editStage === null) throw forbidden("Phiếu không ở bước của bạn hoặc đợt đã đóng");
  const parsed = bchInputSchema.parse(input);
  const data = acc.editStage === 0 ? noNa(parsed as BchInput) : parsed;
  const t = cfgOf(s).title;
  for (const c of t.criteria) {
    const v = data.values[String(c.no)];
    if (v === "N/A" && !c.allowNa) throw invalid(`Tiêu chí ${c.no} không được nhập N/A`);
    // Tiêu chí Đạt / Không đạt: mẫu B4 = "PASS", mẫu B5 = "DAT"
    const pass = c.method === "PASS" || c.method === "DAT";
    if ((v === "Đạt" || v === "Không đạt") && !pass) throw invalid(`Tiêu chí ${c.no} nhập số, không nhập Đạt/Không đạt`);
    if (typeof v === "number" && pass) throw invalid(`Tiêu chí ${c.no} chọn Đạt / Không đạt`);
  }
  const dk = acc.editStage! >= 1 && dkkc !== undefined ? dkkcSchema.parse(dkkc) : null; // BKS / Lãnh đạo ghi nhận ĐKKC
  await prisma.$transaction(async (tx) => {
    const r = await tx.bchKpiSheet.updateMany({ where: { id, version }, data: { version: { increment: 1 }, ...(dk ? { dkkc: dk } : {}) } });
    if (!r.count) throw conflict();
    // BKS dùng chung diễn giải của cấp 1 (theo mẫu): giữ nguyên notes cấp 1, BKS ghi căn cứ ở bksNotes
    // Phiếu gộp (kiêm nhiệm): diễn giải = diễn giải đã gộp của các người chấm
    // Lãnh đạo (cột 2) cũng dùng chung diễn giải cấp 1 (như BKS)
    const base = s.grp || acc.editStage === 2 ? entryOf(s, 1) : entryOf(s, 0);
    const stored = acc.editStage! >= 1 ? { ...data, notes: base?.notes ?? data.notes, projects: data.projects ?? base?.projects ?? null, ...(s.grp && acc.editStage === 1 ? { [MERGED]: true } : {}) } : data;
    await tx.bchKpiEntry.upsert({
      where: { sheetId_stage: { sheetId: id, stage: acc.editStage! } },
      create: { sheetId: id, stage: acc.editStage!, input: stored as Prisma.InputJsonValue, byUserId: actor.id },
      update: { input: stored as Prisma.InputJsonValue, byUserId: actor.id },
    });
    if (dk) await audit({ actorId: actor.id, action: "bch.dkkc_saved", entityType: "BchKpiSheet", entityId: id, before: s.dkkc as Prisma.InputJsonValue, after: dk }, tx);
  });
  return { version: version + 1 };
}

async function move(actor: Actor, id: string, version: number, fn: (s: Loaded, acc: ReturnType<typeof bchAccess>) => { to: EvalStatus; copy?: boolean; copy12?: boolean; data?: Prisma.BchKpiSheetUpdateManyMutationInput; action: string; reason?: string }) {
  const s = await load(id);
  const acc = bchAccess(actor, s, s.grp);
  const m = fn(s, acc);
  await prisma.$transaction(async (tx) => {
    const r = await tx.bchKpiSheet.updateMany({ where: { id, version, status: s.status }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    if (!r.count) throw conflict();
    if (m.copy12) {
      // BKS gửi Lãnh đạo: cột Lãnh đạo nhận sẵn số BKS (Lãnh đạo chỉ sửa ô có căn cứ)
      const from = { ...(entryOf(s, 1) ?? emptyInput()), bksNotes: {} } as Prisma.InputJsonValue; // căn cứ riêng của Lãnh đạo
      await tx.bchKpiEntry.upsert({ where: { sheetId_stage: { sheetId: id, stage: 2 } }, create: { sheetId: id, stage: 2, input: from }, update: { input: from, byUserId: null } });
    }
    if (s.grp && !m.copy) {
      // Cấp 2/3 trên phiếu gộp → áp cho mọi phần của nhóm
      await tx.bchKpiSheet.updateMany({ where: { id: { in: s.grp.ids.filter((x) => x !== id) } }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    } else if (s.grp) {
      // Cấp 1 gửi phần của mình: đủ mọi phần → gộp số liệu vào phiếu chính cho BKS
      const left = await tx.bchKpiSheet.count({ where: { id: { in: s.grp.ids }, status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] } } });
      if (!left) await writeMerged(tx, s.grp.primaryId, s);
    } else if (m.copy) {
      const from = keepNa(entryOf(s, 0) ?? emptyInput(), s.entries.find((e) => e.stage === 1));
      await tx.bchKpiEntry.upsert({ where: { sheetId_stage: { sheetId: id, stage: 1 } }, create: { sheetId: id, stage: 1, input: from as Prisma.InputJsonValue }, update: { input: from as Prisma.InputJsonValue, byUserId: null } });
    }
    await audit({ actorId: actor.id, action: m.action, entityType: "BchKpiSheet", entityId: id, before: { status: s.status }, after: { status: m.to }, reason: m.reason }, tx);
  });
}

/** Cấp 1 gửi BKS: phải nhập đủ (và số dự án nếu chức danh phụ trách nhiều dự án); BKS nhận sẵn số liệu cấp 1 */
export const submitBch = (actor: Actor, id: string, version: number) => move(actor, id, version, (s, acc) => {
  if (!acc.canSubmit) throw forbidden();
  const inp = entryOf(s, 0);
  const t = cfgOf(s).title;
  const miss = inp ? computeBch(cfgOf(s), t, inp).missing : t.criteria.map((c) => String(c.no));
  if (t.projects && (inp?.projects === null || inp?.projects === undefined)) miss.unshift(`${t.projects.code} ${t.projects.label}`);
  if (miss.length) throw invalid(`Còn ${miss.length} mục chưa nhập: ${miss.slice(0, 12).join(", ")}${miss.length > 12 ? "…" : ""}`);
  // Phiếu gửi lại sau khi bị trả: BKS nhận lại số liệu mới của cấp 1
  return { to: EvalStatus.IN_REVIEW, copy: true, data: { stage: 1, submittedAt: new Date(), returnReason: null }, action: "bch.submitted" };
});
/** BKS (cấp 2) gửi Lãnh đạo (cấp 3) xác nhận — kết quả giữ nguyên số liệu cấp 2 */
export const forwardBch = (actor: Actor, id: string, version: number, comment?: string) => move(actor, id, version, (_s, acc) => {
  if (!acc.canForward) throw forbidden();
  return { to: EvalStatus.PENDING_FINAL, copy12: true, data: { stage: 2 }, action: "bch.forwarded", reason: comment };
});
export const finalizeBch = (actor: Actor, id: string, version: number, comment?: string) => move(actor, id, version, (_s, acc) => {
  if (!acc.canFinalize) throw forbidden();
  return { to: EvalStatus.FINALIZED, data: { finalizedAt: new Date() }, action: "bch.finalized", reason: comment };
});
/** Trả lại: BKS → về cấp 1; Lãnh đạo → về BKS */
export const returnBch = (actor: Actor, id: string, version: number, reason: string) => move(actor, id, version, (s, acc) => {
  if (!acc.canReturn) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do trả lại");
  if (s.status === EvalStatus.PENDING_FINAL) return { to: EvalStatus.IN_REVIEW, data: { stage: 1, returnReason: reason.trim() }, action: "bch.returned_to_bks", reason };
  return { to: EvalStatus.RETURNED, data: { stage: 0, returnReason: reason.trim() }, action: "bch.returned", reason };
});
export const reopenBch = (actor: Actor, id: string, version: number, reason: string) => move(actor, id, version, (_s, acc) => {
  if (!acc.canReopen) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do mở lại");
  return { to: EvalStatus.IN_REVIEW, data: { stage: 1, finalizedAt: null }, action: "bch.reopened", reason };
});

/** Danh sách phiếu: người được giao thấy phiếu của mình; người xem toàn bộ thấy tất cả (đúng loại dữ liệu) */
export async function listBchSheets(actor: Actor, periodId?: string) {
  const all = canViewAllBch(actor);
  const sheets = await prisma.bchKpiSheet.findMany({
    where: { ...(periodId ? { periodId } : {}), ...(all ? { period: periodScope(actor) } : { OR: [assessorWhere(actor.id), { reviewerId: actor.id }, { approverId: actor.id }, ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE }] : []), { userId: actor.id, status: EvalStatus.FINALIZED, period: { status: PeriodStatus.PUBLISHED } }] }) },
    include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } },
    orderBy: [{ period: { startDate: "desc" } }, { titleNo: "asc" }, { createdAt: "asc" }],
  });
  const groups = await groupsFor(sheets);
  // Kiêm nhiệm: người chấm thấy phần của mình; BKS / Lãnh đạo / người xem chỉ thấy 1 dòng = phiếu gộp (phiếu chính)
  return sheets.filter((s) => { const g = groups.get(keyOf(s)); return (!g || g.primaryId === s.id || isAssessor(actor, s)) && bchAccess(actor, s, g ?? null).view; }).map((s) => {
    const g = groups.get(keyOf(s)) ?? null;
    const acc = bchAccess(actor, s, g);
    const l1 = level1Only(actor, s, all && canSeePeriod(actor, s.period));
    const r = results(s, null);
    const asMerged = !!g && !l1; // dòng phiếu gộp: điểm chỉ có khi đã gộp
    const shown = l1 ? r.res[0] : asMerged ? (isMerged(s.entries.find((e) => e.stage === 1)?.input) ? r.latest : null) : r.latest; // Cấp 1 chỉ thấy điểm cột của mình
    const snap = s.snapshot as unknown as Snap;
    return { id: s.id, userId: s.userId, period: s.period, status: s.status, stage: STAGE_OF[s.status] ?? 1, snapshot: snap, weight: s.weight === null || l1 ? null : Number(s.weight), a: shown?.a ?? null, classification: l1 ? null : shown?.classification ?? null,
      /** Kiêm nhiệm: số phiếu Cấp 1 · dòng gộp · còn chờ người chấm khác — chỉ BKS / Lãnh đạo thấy, Cấp 1 không thấy */
      merge: g && !l1 ? { n: g.n, merged: asMerged, waiting: !g.ready } : null,
      myTurn: acc.myTurn, role: isAssessor(actor, s) ? "Cấp 1" : holdsLevel(actor, s.reviewerId, 2) ? "Cấp 2 – BKS" : holdsLevel(actor, s.approverId, 3) ? "Cấp 3 – Lãnh đạo" : s.userId === actor.id ? "Phiếu của bạn" : null };
  });
}

export async function myBchTasks(actor: Actor) {
  const rows = await prisma.bchKpiSheet.findMany({
    where: { OR: [{ ...assessorWhere(actor.id), status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] } }, { userId: { not: actor.id }, OR: [{ reviewerId: actor.id, status: EvalStatus.IN_REVIEW }, { approverId: actor.id, status: EvalStatus.PENDING_FINAL },
      ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE, status: EvalStatus.IN_REVIEW }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE, status: EvalStatus.PENDING_FINAL }] : [])] }], period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } },
    select: { id: true, status: true, snapshot: true, periodId: true, userId: true },
  });
  // Kiêm nhiệm: việc Cấp 2/3 chỉ có ở phiếu chính khi đủ phiếu Cấp 1
  const groups = await groupsFor(rows);
  return rows.filter((r) => { const g = groups.get(keyOf(r)); return !g || r.status === EvalStatus.DRAFT || r.status === EvalStatus.RETURNED || (g.primaryId === r.id && g.ready); })
    .map((r) => ({ id: r.id, status: r.status, name: (r.snapshot as unknown as Snap).fullName, title: (r.snapshot as unknown as Snap).title.name }));
}

export async function hasBchAccess(actor: Actor) {
  if (canViewAllBch(actor)) return (await prisma.bchKpiSheet.count({ where: { period: periodScope(actor) } })) > 0;
  return (await prisma.bchKpiSheet.count({ where: { OR: [assessorWhere(actor.id), { reviewerId: actor.id }, { approverId: actor.id }, ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE }] : []), { userId: actor.id, status: EvalStatus.FINALIZED, period: { status: PeriodStatus.PUBLISHED } }] } })) > 0;
}

/**
 * Bảng tổng hợp KPI chức danh của đợt + xếp thứ tự trong từng chức danh (cùng chức danh, bằng điểm A — xét lần lượt):
 *  1) điểm A KPI cụm cao hơn · 2) điểm nhóm có trọng số lớn nhất của chức danh cao hơn · 3) ít tiêu chí BKS điều chỉnh hơn · 4) BLĐ quyết định.
 */
/** Tổng hợp KPI chức danh của đợt — xếp hạng trong từng chức danh tính trên toàn bộ; người chấm chỉ nhận dòng CBNV mình chấm */
export async function bchSummary(actor: Actor, periodId: string) {
  const vs = await viewScope(actor);
  const wide = vs.all || canViewAllBch(actor);
  if (!wide && !vs.assigned) throw forbidden("Bạn không có quyền xem tổng hợp KPI chức danh");
  const per = await prisma.period.findUnique({ where: { id: periodId }, select: { isDemo: true, code: true } });
  if (!per) throw notFound("Đợt xét không tồn tại");
  assertSeePeriod(actor, per);
  const [sheets, clusters] = await Promise.all([
    prisma.bchKpiSheet.findMany({ where: { periodId }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } }, orderBy: [{ titleNo: "asc" }, { createdAt: "asc" }] }),
    siteKpiResultsBySite(periodId),
  ]);
  const names = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(sheets.map((x) => x.assessorId))] } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
  const partRows = sheets.map((s) => {
    const cluster = s.siteId ? clusters.get(s.siteId) ?? null : null;
    const full = results(s, cluster);
    // Cấp 1 (không xem toàn bộ): chỉ thấy điểm cột của mình — không lộ điểm / điều chỉnh của BKS
    const l1 = (!wide || isAssessor(actor, s)) && !holdsLevel(actor, s.reviewerId, 2) && !holdsLevel(actor, s.approverId, 3);
    const r = l1 ? { ...full, latest: full.res[0], award: null, changed: [] as string[] } : full;
    const t = r.cfg.title;
    const gw = Object.fromEntries(t.groups.map((g) => [g.code, t.criteria.filter((c) => c.group === g.code).reduce((a, c) => a + c.weight, 0)]));
    const mainGroup = [...t.groups].sort((x, y) => gw[y.code] - gw[x.code])[0]?.code;
    const g = r.latest?.groups[mainGroup ?? ""];
    return {
      sheet: s, l1, cfg: r.cfg, cluster: l1 ? null : cluster, award: r.award, a: r.latest?.a ?? null, total: r.latest?.total ?? null, cap: r.latest?.cap ?? 100, classification: r.latest?.classification ?? null,
      dkkc: r.dk, changed: r.changed.length, missing: r.latest?.missing.length ?? t.criteria.length, mainGroup: mainGroup ?? "", mainGroupScore: typeof g === "number" ? g : -1,
      a0: full.res[0]?.a ?? null, merged: !l1 && isMerged(s.entries.find((e) => e.stage === 1)?.input),
      /** Điểm theo nhóm I–IV (An toàn, Chất lượng, Tiến độ, Hiệu quả) · điểm tối đa từng nhóm */
      groups: Object.fromEntries(t.groups.map((x) => { const v = r.latest?.groups[x.code]; return [x.code, typeof v === "number" ? v : null]; })) as Record<string, number | null>,
      groupMax: gw as Record<string, number>,
    };
  });
  // Gộp theo người: kiêm nhiệm nhiều cụm → điểm chung = Σ trọng số × điểm phần
  const byUser = new Map<string, typeof partRows>();
  partRows.forEach((x) => byUser.set(x.sheet.userId, [...(byUser.get(x.sheet.userId) ?? []), x]));
  const rows = [...byUser.values()].map((list0) => {
    const n = list0.length;
    // Kiêm nhiệm đã gộp (đủ phiếu Cấp 1): kết quả = phiếu gộp BKS duyệt
    const grp = groupOf(list0.map((x) => x.sheet));
    const prim = grp ? list0.find((x) => x.sheet.id === grp.primaryId) : undefined;
    if (grp && prim && prim.merged) {
      const w = (x: (typeof partRows)[number]) => partWeight(x.sheet, n);
      const snap = prim.sheet.snapshot as unknown as Snap;
      return {
        id: prim.sheet.id, userId: prim.sheet.userId, status: prim.sheet.status, official: list0.every((x) => x.sheet.status === EvalStatus.FINALIZED), snapshot: snap, titleNo: prim.sheet.titleNo,
        a: prim.a, total: prim.total, cap: prim.cap, classification: prim.classification, award: prim.award as ReturnType<typeof awardBch> | null, dkkc: prim.dkkc, changed: prim.changed, missing: prim.missing,
        cluster: prim.cluster ? { code: prim.cluster.code, name: prim.cluster.name, a: prim.cluster.a, classification: prim.cluster.classification, official: prim.cluster.official, none: prim.cluster.none } : null,
        parts: list0.map((x) => ({ id: x.sheet.id, siteId: x.sheet.siteId, assessor: names.get(x.sheet.assessorId) ?? "—", site: (x.sheet.snapshot as unknown as Snap).site, weight: w(x), a: x.a0, classification: x.a0 === null ? null : classifyBch(x.cfg, x.a0), status: x.sheet.status })),
        coverage: 100, merged: true, groups: prim.groups, groupMax: prim.groupMax,
        tie: { clusterA: prim.cluster?.a ?? -1, mainGroup: prim.mainGroup, mainGroupScore: prim.mainGroupScore },
        rank: 0, tieNote: null as string | null,
      };
    }
    const w = (x: (typeof partRows)[number]) => (x.sheet.weight === null ? 100 / n : Number(x.sheet.weight));
    const list = [...list0].sort((x, y) => w(y) - w(x));
    const main = list[0];
    const coverage = Math.round(list.reduce((s, x) => s + w(x), 0) * 100) / 100;
    const complete = coverage >= 99.9;
    const multi = n > 1 || !complete;
    const a = !multi ? main.a : complete ? weightedScore(list.map((x) => ({ weight: w(x), a: x.a }))) : null;
    const total = !multi ? main.total : complete ? weightedScore(list.map((x) => ({ weight: w(x), a: x.total }))) : null;
    const classification = !multi ? main.classification : a === null ? null : classifyBch(main.cfg, a);
    const dkkc = list.reduce((d, x) => ({ ...d, ...Object.fromEntries(Object.entries(x.dkkc).filter(([, v]) => v)) }), {} as BchDkkc);
    const cap = Math.min(...list.map((x) => x.cap));
    // Xét thi đua: phần nào bị loại (lỗi KPI CT, ĐKKC, cụm Cần cải thiện) / chờ xếp loại cụm → cả người; còn lại theo xếp loại chung
    const block = list.map((x) => x.award).find((x) => x && !x.eligible && !x.text.startsWith("KHÔNG XÉT – xếp loại"));
    const award = !multi || list.some((x) => x.l1) ? main.award : block ?? (classification === null ? null : main.cfg.grading.find((g) => g.label === classification)?.award ? { eligible: true, text: "ĐƯỢC XÉT THI ĐUA" } : { eligible: false, text: `KHÔNG XÉT – xếp loại ${classification}` });
    const status = list.map((x) => x.sheet.status).sort((x, y) => STATUS_ORDER.indexOf(x) - STATUS_ORDER.indexOf(y))[0];
    const cl = list.filter((x) => x.cluster?.a !== null && x.cluster?.a !== undefined);
    const snap = main.sheet.snapshot as unknown as Snap;
    return {
      id: main.sheet.id, userId: main.sheet.userId, status, official: complete && list.every((x) => x.sheet.status === EvalStatus.FINALIZED), snapshot: snap, titleNo: main.sheet.titleNo,
      a, total, cap, classification, award: award as ReturnType<typeof awardBch> | null, dkkc, changed: list.reduce((s, x) => s + x.changed, 0), missing: list.reduce((s, x) => s + x.missing, 0),
      cluster: main.cluster ? { code: main.cluster.code, name: main.cluster.name, a: main.cluster.a, classification: main.cluster.classification, official: main.cluster.official, none: main.cluster.none } : null,
      /** Kiêm nhiệm: các phần theo cụm (rỗng khi 1 phiếu) · coverage < 100 = còn phần chưa đề xuất */
      parts: multi ? list.map((x) => ({ id: x.sheet.id, siteId: x.sheet.siteId, assessor: names.get(x.sheet.assessorId) ?? "—", site: (x.sheet.snapshot as unknown as Snap).site, weight: Math.round(w(x) * 100) / 100, a: x.a, classification: x.classification, status: x.sheet.status })) : [],
      coverage, merged: false, groupMax: main.groupMax,
      // Kiêm nhiệm chưa gộp: điểm nhóm = Σ trọng số × điểm nhóm từng phần (đủ phần mới tính)
      groups: !multi ? main.groups : Object.fromEntries(Object.keys(main.groups).map((k) => [k, complete ? weightedScore(list.map((x) => ({ weight: w(x), a: x.groups[k] ?? null }))) : null])) as Record<string, number | null>,
      tie: {
        clusterA: cl.length ? cl.reduce((s, x) => s + w(x) * (x.cluster!.a as number), 0) / cl.reduce((s, x) => s + w(x), 0) : -1,
        mainGroup: main.mainGroup, mainGroupScore: list.every((x) => x.mainGroupScore >= 0) ? list.reduce((s, x) => s + (w(x) * x.mainGroupScore) / 100, 0) : -1,
      },
      rank: 0, tieNote: null as string | null,
    };
  });
  // Xếp thứ tự trong từng chức danh + ghi chú tiêu chí tách điểm
  const byTitle = new Map<number, typeof rows>();
  rows.forEach((r) => byTitle.set(r.titleNo, [...(byTitle.get(r.titleNo) ?? []), r]));
  for (const list of byTitle.values()) {
    const key = (r: (typeof rows)[number]) => [r.a ?? -1, r.tie.clusterA, r.tie.mainGroupScore, -r.changed];
    list.sort((x, y) => { const a = key(x), b = key(y); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i]; return 0; });
    list.forEach((r, i) => {
      r.rank = i + 1;
      const prev = list[i - 1], next = list[i + 1];
      const same = [prev, next].filter((o) => o && o.a === r.a);
      if (r.a === null || !same.length) return; // chưa chấm thì không ghi chú bằng điểm
      const k = key(r);
      const full = same.some((o) => key(o!).every((v, j) => v === k[j]));
      r.tieNote = full ? "Bằng điểm mọi tiêu chí tách — BLĐ quyết định" : "Bằng điểm A — tách theo KPI cụm / nhóm chính / số ô BKS điều chỉnh";
    });
  }
  // Người chấm: CHỈ CBNV được phân công cho mình (xếp hạng vẫn tính trên toàn bộ); kiêm nhiệm → liên kết mở phần mình chấm
  const mine = wide ? rows : rows.flatMap((r) => {
    const own = sheets.find((x) => x.userId === r.userId && isAssessor(actor, x));
    // Người chấm Cấp 1: chỉ thống kê phiếu đã gửi Cấp 2 (phiếu nháp không tính)
    if (!own || own.status === EvalStatus.DRAFT) return [];
    // Kiêm nhiệm: chỉ điểm phần mình chấm, không lộ phần / điểm chung của người khác
    const pr = r.parts.length ? partRows.find((x) => x.sheet.id === own.id) : undefined;
    // Không lộ hạng so với người khác (hạng tính trên toàn bộ)
    // Cấp 1: chỉ điểm mình chấm — không xếp loại, không kết quả xét thi đua, không KPI cụm
    return [pr ? { ...r, id: own.id, status: own.status, a: pr.a, classification: null, groups: pr.groups, groupMax: pr.groupMax, parts: [], coverage: 100, merged: false, award: null, cluster: null, rank: 0, tieNote: null } : { ...r, id: own.id, classification: null, award: null, cluster: null, parts: r.parts.map((p) => ({ ...p, classification: null })), rank: 0, tieNote: null }];
  });
  const valid = mine.map((r) => r.a).filter((x): x is number => x !== null);
  return {
    /** Người xem chỉ là người chấm Cấp 1: chỉ hiện trường dữ liệu mình chấm */
    own: !wide,
    rows: mine, titles: [...new Set(mine.map((r) => r.titleNo))],
    totals: {
      sheets: mine.length, finalized: mine.filter((r) => r.official).length, average: valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 100) / 100 : null,
      eligible: mine.filter((r) => r.award?.eligible).length, dkkc: mine.filter((r) => r.cap < 100).length, lt: mine.filter((r) => r.dkkc.LT).length,
    },
  };
}

/** Xuất Excel tổng hợp KPI chức danh */
export async function exportBchSummary(actor: Actor, periodId: string) {
  assertExcel(actor);
  const s = await bchSummary(actor, periodId);
  const period = await prisma.period.findUniqueOrThrow({ where: { id: periodId }, select: { name: true } });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("KPI cá nhân theo chức danh");
  ws.columns = [
    { header: "STT", key: "stt", width: 5 }, { header: "Chức danh", key: "title", width: 30 }, { header: "Hạng trong chức danh", key: "rank", width: 10 },
    { header: "Họ và tên", key: "name", width: 26 }, { header: "Mã", key: "code", width: 12 }, { header: "Cụm công trình", key: "cluster", width: 28 },
    { header: "Điểm A", key: "a", width: 9 }, { header: "Xếp loại", key: "cls", width: 14 }, { header: "ĐKKC", key: "dk", width: 16 },
    { header: "Xếp loại cụm", key: "ccls", width: 14 }, { header: "Điểm A cụm", key: "ca", width: 10 }, { header: "Xét thi đua", key: "award", width: 34 },
    { header: "Ô BKS điều chỉnh", key: "changed", width: 10 }, { header: "Tách điểm", key: "tie", width: 40 }, { header: "Trạng thái", key: "status", width: 14 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  s.rows.forEach((r, i) => ws.addRow({
    stt: i + 1, title: `${r.titleNo}. ${r.snapshot.title.name}`, rank: r.rank, name: r.snapshot.fullName, code: r.snapshot.code, cluster: r.parts.length ? `Kiêm nhiệm: ${r.parts.map((x) => `${x.assessor} chấm ${x.weight}% (A ${x.a ?? "—"})`).join("; ")}${r.coverage < 99.9 ? " — thiếu phần" : ""}` : r.cluster ? `${r.cluster.code} – ${r.cluster.name}` : r.snapshot.site ? `${r.snapshot.site.code} – ${r.snapshot.site.name}` : "",
    a: r.a, cls: r.classification, dk: r.cap < 100 ? `Vi phạm (≤ ${r.cap})` : r.dkkc.LT ? "Lỗi KPI công trình" : "", ccls: r.cluster?.official ? r.cluster.classification : r.cluster ? "Chưa chốt" : "",
    ca: r.cluster?.a ?? null, award: r.award?.text ?? "", changed: r.changed, tie: r.tieNote ?? "", status: r.official ? "BKS đã duyệt" : "Tạm tính",
  }));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 15 } };
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), periodName: period.name };
}

/**
 * Nhập phiếu từ file mẫu KPI cá nhân theo chức danh (B4): sheet của chức danh ("NN. …"), cột G = Thực tế cấp 1, I = Diễn giải, J = BKS.
 * Trả số liệu để xem lại rồi mới Lưu.
 */
export async function importBchForSheet(actor: Actor, id: string, buffer: Buffer) {
  assertExcel(actor);
  const v = await getBchView(actor, id);
  if (!v.access.edit || v.access.editStage === null) throw forbidden("Phiếu không ở bước của bạn");
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  const t = v.config.title;
  const pre = `${String(t.no).padStart(2, "0")}.`;
  const ws = wb.worksheets.find((x) => x.name.startsWith(pre)) ?? wb.worksheets.find((x) => x.name.toLowerCase().includes(t.name.toLowerCase().slice(0, 12)));
  if (!ws) throw invalid(`Không thấy sheet của chức danh "${t.no}. ${t.name}" trong file`);
  const val = (c: ExcelJS.Cell): unknown => {
    const x = c.value as unknown;
    if (x && typeof x === "object" && ("formula" in (x as object) || "sharedFormula" in (x as object) || "result" in (x as object))) {
      const res = (x as { result?: unknown }).result;
      return res !== undefined ? res : Number(c.col) === 10 ? val(ws.getRow(Number(c.row)).getCell(7)) : null; // cột BKS chưa có kết quả = chép cột cấp 1
    }
    if (x && typeof x === "object" && "richText" in (x as object)) return (x as { richText: { text: string }[] }).richText.map((r) => r.text).join("");
    return x;
  };
  const l1 = v.access.editStage === 0, col = l1 ? 7 : 10;
  const input: BchInput & { bksNotes?: Record<string, string> } = { values: {}, notes: {}, subs: {} };
  const warnings: string[] = [];
  const rowOf = new Map<string, number>();
  ws.eachRow((row, r) => { const b = String(val(row.getCell(2)) ?? "").trim(); if (b && !rowOf.has(b)) rowOf.set(b, r); });
  for (const c of t.criteria) {
    const r = rowOf.get(String(c.no));
    if (!r) { warnings.push(`Không thấy tiêu chí ${c.no}`); continue; }
    const raw = val(ws.getRow(r).getCell(col));
    const txt = typeof raw === "string" ? raw.trim() : null;
    if (l1 && txt === "N/A") { warnings.push(`Tiêu chí ${c.no}: Cấp 1 không ghi N/A — nhập kết quả thực tế`); input.values[String(c.no)] = null; } else input.values[String(c.no)] = raw === null || raw === undefined || txt === "" ? null : txt === "N/A" ? "N/A" : txt === "Đạt" || txt === "Không đạt" ? txt : typeof raw === "number" ? raw : Number.isFinite(Number(String(raw).replace(",", "."))) ? Number(String(raw).replace(",", ".")) : null;
    const note = String(val(ws.getRow(r).getCell(9)) ?? "").trim();
    if (note && note !== "—") input.notes[String(c.no)] = note.slice(0, 1000);
    if (c.sub) { const rs = rowOf.get(c.sub.code); const sv = rs ? val(ws.getRow(rs).getCell(col)) : null; input.subs![String(c.no)] = typeof sv === "number" ? sv : null; }
  }
  if (t.projects) { const r = rowOf.get(t.projects.code); const pv = r ? val(ws.getRow(r).getCell(7)) : null; input.projects = typeof pv === "number" ? Math.round(pv) : null; }
  return { input: bchInputSchema.parse(input), sheet: ws.name, warnings };
}
