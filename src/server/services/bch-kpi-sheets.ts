/**
 * Phiếu KPI cá nhân Ban chỉ huy công trường — nhập liệu và luồng xử lý:
 *   Người đánh giá cấp 1 nhập Thực tế + Diễn giải [cột 0] → gửi → BKS duyệt [cột 1, điểm chính thức], ghi nhận ĐKKC.
 *   BKS nhận sẵn số liệu cấp 1, chỉ sửa ô có căn cứ (ghi căn cứ); trả lại → về cấp 1. Quản trị mở lại phiếu đã duyệt (trước công bố).
 *   Xét thi đua dùng xếp loại KPI cụm của chính đợt (chỉ khi phiếu cụm đã chốt).
 */
import ExcelJS from "exceljs";
import { EvalStatus, PeriodStatus, type BchKpiSheet, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { canAdmin, type Actor } from "@/lib/auth";
import { loginId } from "@/lib/email";
import { assertSeePeriod, canSeePeriod, periodScope } from "@/lib/demo";
import { awardBch, bchChanged, computeBch, type BchConfig, type BchDkkc, type BchInput, type BchResult, type BchTitle } from "@/server/kpi/bch-kpi";
import { siteKpiResultsBySite } from "./site-kpi-sheets";
import { viewScope } from "./access";
import { BY_ROLE, assessorWhere, flowAccess, holdsLevel, isAssessor, isLevel2, isLevel3, level1Only, levelLabel } from "@/lib/levels";

export const BCH_STAGE = ["Cấp 1 – Đại diện đánh giá", "Cấp 2 – BKS"] as const;
/** Cấp 3 (Lãnh đạo) chỉ xác nhận: kết quả = cấp 2, không nhập số liệu riêng */
const STAGE_OF: Partial<Record<EvalStatus, number>> = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 1, PENDING_FINAL: 2 };

type SheetCfg = Pick<BchConfig, "grading" | "fallback" | "dkkcCap" | "dkkc"> & { title: BchTitle };
type Snap = { code: string; fullName: string; position: string; grade: string; department: string; location: string; site: { code: string; name: string; location: string } | null; title: { no: number; name: string; section: string; grade: string }; template: { code: string; name: string } };
type Loaded = BchKpiSheet & { entries: { stage: number; input: Prisma.JsonValue; byUserId: string | null; updatedAt: Date }[]; period: { id: string; name: string; status: PeriodStatus; paused: boolean; isDemo: boolean; code: string } };

const valueSchema = z.union([z.number().min(0).max(1e12), z.enum(["Đạt", "Không đạt", "N/A"]), z.null()]);
export const bchInputSchema = z.object({
  values: z.record(z.string(), valueSchema),
  notes: z.record(z.string(), z.string().trim().max(1000)).default({}),
  subs: z.record(z.string(), z.number().min(0).nullable()).optional(),
  projects: z.number().int().min(0).max(500).nullable().optional(),
  /** Căn cứ điều chỉnh của BKS theo tiêu chí (không ảnh hưởng điểm) */
  bksNotes: z.record(z.string(), z.string().trim().max(1000)).optional(),
});
export const dkkcSchema = z.object({ I: z.boolean().optional(), II: z.boolean().optional(), III: z.boolean().optional(), IV: z.boolean().optional(), LT: z.boolean().optional() });
const emptyInput = (): BchInput => ({ values: {}, notes: {} });

async function load(id: string): Promise<Loaded> {
  const s = await prisma.bchKpiSheet.findUnique({ where: { id }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  if (!s) throw notFound("Không tìm thấy phiếu KPI chức danh");
  return s;
}
const cfgOf = (s: { config: Prisma.JsonValue }) => s.config as unknown as SheetCfg;
const entryOf = (s: Loaded, stage: number): (BchInput & { bksNotes?: Record<string, string> }) | null => {
  const e = s.entries.find((x) => x.stage === stage);
  return e ? (bchInputSchema.parse(e.input) as BchInput & { bksNotes?: Record<string, string> }) : null;
};

/** Xem toàn bộ phiếu KPI chức danh: quản trị, HĐQT, người xem báo cáo toàn công ty */
export function canViewAllBch(a: Actor) {
  return !!a.seesAllResults || canAdmin(a, "any");
}

export function bchAccess(a: Actor, s: Pick<BchKpiSheet, "status" | "assessorId" | "assessorIds" | "reviewerId" | "userId" | "approverId"> & { period: { status: PeriodStatus; isDemo: boolean; code: string; paused?: boolean } }) {
  const live = (s.period.status === PeriodStatus.OPEN || s.period.status === PeriodStatus.CLOSED) && !s.period.paused; // tạm dừng: chặn mọi thao tác
  const f = flowAccess(a, s, { live, isSubject: a.id === s.userId });
  // Người được đánh giá xem phiếu khi đã chốt VÀ đợt đã công bố (cùng quy tắc với hồ sơ thường)
  const self = a.id === s.userId && s.status === EvalStatus.FINALIZED && s.period.status === PeriodStatus.PUBLISHED;
  const view = f.involved || self || (canViewAllBch(a) && canSeePeriod(a, s.period));
  return { ...f, view, canReopen: s.status === EvalStatus.FINALIZED && live && canAdmin(a, "dot-xet") };
}

/** Kết quả 1 phiếu: cấp 1, BKS, điểm chính thức (BKS), xét thi đua theo xếp loại cụm */
function results(s: Loaded, cluster: { classification: string | null; official: boolean; a: number | null; flag: string } | null) {
  const cfg = cfgOf(s);
  const dk = (s.dkkc ?? {}) as BchDkkc;
  const inputs = [entryOf(s, 0), entryOf(s, 1)];
  const res = inputs.map((inp) => (inp ? computeBch(cfg, cfg.title, inp, dk) : null)) as (BchResult | null)[];
  const official = res[1] ?? null;
  const latest = res[1] ?? res[0];
  const clusterClass = cluster?.official ? cluster.classification : null;
  const award = latest ? awardBch(cfg, cfg.title, latest, dk, clusterClass) : null;
  const changed = inputs[0] && inputs[1] ? bchChanged(cfg.title, inputs[0], inputs[1]) : [];
  return { cfg, dk, inputs, res, official, latest, award, changed };
}

export async function getBchView(actor: Actor, id: string) {
  const s = await load(id);
  const acc = bchAccess(actor, s);
  if (!acc.view) throw forbidden("Bạn không có quyền xem phiếu KPI chức danh này");
  const clusters = s.siteId ? await siteKpiResultsBySite(s.periodId) : new Map();
  const cluster = s.siteId ? clusters.get(s.siteId) ?? null : null;
  const r = results(s, cluster);
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set([s.assessorId, ...s.assessorIds]), s.reviewerId, ...(s.approverId ? [s.approverId] : [])] } }, select: { id: true, fullName: true, email: true, code: true } });
  const who = (uid: string, level?: 2 | 3) => { if (uid === BY_ROLE && level) return levelLabel(level); const u = people.find((x) => x.id === uid); return u ? `${u.fullName} (${u.email ? loginId(u.email) : u.code})` : "—"; };
  // Cấp 1 không thấy cột / điểm BKS duyệt
  const l1 = level1Only(actor, s, canViewAllBch(actor) && canSeePeriod(actor, s.period));
  const visibleStages = l1 ? [0] : [0, 1];
  return {
    id: s.id, version: s.version, status: s.status, stage: STAGE_OF[s.status] ?? 1, returnReason: s.returnReason, period: s.period,
    snapshot: s.snapshot as unknown as Snap, config: r.cfg, dkkc: r.dk, visibleStages,
    stages: [0, 1].map((k) => (visibleStages.includes(k) ? { stage: k, label: BCH_STAGE[k], input: r.inputs[k], result: r.res[k] } : { stage: k, label: BCH_STAGE[k], input: null, result: null })),
    award: l1 ? null : r.award, changed: l1 ? [] : r.changed, cluster: l1 ? null : cluster, access: acc, people: { assessor: [...new Set([s.assessorId, ...s.assessorIds])].map((x) => who(x)).join(" · "), reviewer: who(s.reviewerId, 2), approver: s.approverId !== null ? who(s.approverId, 3) : null },
  };
}

export async function saveBchSheet(actor: Actor, id: string, version: number, input: unknown, dkkc?: unknown) {
  const s = await load(id);
  const acc = bchAccess(actor, s);
  if (!acc.edit || acc.editStage === null) throw forbidden("Phiếu không ở bước của bạn hoặc đợt đã đóng");
  const data = bchInputSchema.parse(input);
  const t = cfgOf(s).title;
  for (const c of t.criteria) {
    const v = data.values[String(c.no)];
    if (v === "N/A" && !c.allowNa) throw invalid(`Tiêu chí ${c.no} không được nhập N/A`);
    if ((v === "Đạt" || v === "Không đạt") && c.method !== "PASS") throw invalid(`Tiêu chí ${c.no} nhập số, không nhập Đạt/Không đạt`);
    if (typeof v === "number" && c.method === "PASS") throw invalid(`Tiêu chí ${c.no} chọn Đạt / Không đạt`);
  }
  const dk = acc.editStage === 1 && dkkc !== undefined ? dkkcSchema.parse(dkkc) : null;
  await prisma.$transaction(async (tx) => {
    const r = await tx.bchKpiSheet.updateMany({ where: { id, version }, data: { version: { increment: 1 }, ...(dk ? { dkkc: dk } : {}) } });
    if (!r.count) throw conflict();
    // BKS dùng chung diễn giải của cấp 1 (theo mẫu): giữ nguyên notes cấp 1, BKS ghi căn cứ ở bksNotes
    const stored = acc.editStage === 1 ? { ...data, notes: entryOf(s, 0)?.notes ?? data.notes, projects: data.projects ?? entryOf(s, 0)?.projects ?? null } : data;
    await tx.bchKpiEntry.upsert({
      where: { sheetId_stage: { sheetId: id, stage: acc.editStage! } },
      create: { sheetId: id, stage: acc.editStage!, input: stored as Prisma.InputJsonValue, byUserId: actor.id },
      update: { input: stored as Prisma.InputJsonValue, byUserId: actor.id },
    });
    if (dk) await audit({ actorId: actor.id, action: "bch.dkkc_saved", entityType: "BchKpiSheet", entityId: id, before: s.dkkc as Prisma.InputJsonValue, after: dk }, tx);
  });
  return { version: version + 1 };
}

async function move(actor: Actor, id: string, version: number, fn: (s: Loaded, acc: ReturnType<typeof bchAccess>) => { to: EvalStatus; copy?: boolean; data?: Prisma.BchKpiSheetUpdateManyMutationInput; action: string; reason?: string }) {
  const s = await load(id);
  const acc = bchAccess(actor, s);
  const m = fn(s, acc);
  await prisma.$transaction(async (tx) => {
    const r = await tx.bchKpiSheet.updateMany({ where: { id, version, status: s.status }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    if (!r.count) throw conflict();
    if (m.copy) {
      const from = entryOf(s, 0) ?? emptyInput();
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
  return { to: EvalStatus.PENDING_FINAL, data: { stage: 2 }, action: "bch.forwarded", reason: comment };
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
  return sheets.map((s) => {
    const acc = bchAccess(actor, s);
    const l1 = level1Only(actor, s, all && canSeePeriod(actor, s.period));
    const r = results(s, null);
    const shown = l1 ? r.res[0] : r.latest; // Cấp 1 chỉ thấy điểm cột của mình
    const snap = s.snapshot as unknown as Snap;
    return { id: s.id, period: s.period, status: s.status, stage: STAGE_OF[s.status] ?? 1, snapshot: snap, a: shown?.a ?? null, classification: shown?.classification ?? null,
      myTurn: acc.myTurn, role: isAssessor(actor, s) ? "Cấp 1" : holdsLevel(actor, s.reviewerId, 2) ? "Cấp 2 – BKS" : holdsLevel(actor, s.approverId, 3) ? "Cấp 3 – Lãnh đạo" : s.userId === actor.id ? "Phiếu của bạn" : null };
  });
}

/** Phiếu KPI chức danh mà mình là người được đánh giá (trang Tự đánh giá) — chỉ lộ điểm khi BKS đã duyệt */
export async function mySubjectBchSheets(actor: Actor) {
  const sheets = await prisma.bchKpiSheet.findMany({
    where: { userId: actor.id, period: { status: { not: PeriodStatus.DRAFT } } },
    include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } },
    orderBy: { period: { startDate: "desc" } },
  });
  const clusters = new Map<string, Awaited<ReturnType<typeof siteKpiResultsBySite>>>();
  const out = [];
  for (const s of sheets) {
    const official = s.status === EvalStatus.FINALIZED && s.period.status === PeriodStatus.PUBLISHED;
    let cluster = null;
    if (official && s.siteId) {
      if (!clusters.has(s.periodId)) clusters.set(s.periodId, await siteKpiResultsBySite(s.periodId));
      cluster = clusters.get(s.periodId)!.get(s.siteId) ?? null;
    }
    const r = official ? results(s, cluster) : null;
    const snap = s.snapshot as unknown as Snap;
    out.push({ id: s.id, period: s.period.name, status: s.status, official, approved: s.status === EvalStatus.FINALIZED, title: `${snap.title.no}. ${snap.title.name}`, a: r?.official?.a ?? null, classification: r?.official?.classification ?? null, award: r?.award?.text ?? null });
  }
  return out;
}

export async function myBchTasks(actor: Actor) {
  const rows = await prisma.bchKpiSheet.findMany({
    where: { OR: [{ ...assessorWhere(actor.id), status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] } }, { userId: { not: actor.id }, OR: [{ reviewerId: actor.id, status: EvalStatus.IN_REVIEW }, { approverId: actor.id, status: EvalStatus.PENDING_FINAL },
      ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE, status: EvalStatus.IN_REVIEW }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE, status: EvalStatus.PENDING_FINAL }] : [])] }], period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } },
    select: { id: true, status: true, snapshot: true },
  });
  return rows.map((r) => ({ id: r.id, status: r.status, name: (r.snapshot as unknown as Snap).fullName, title: (r.snapshot as unknown as Snap).title.name }));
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
  const sheets = await prisma.bchKpiSheet.findMany({ where: { periodId }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } }, orderBy: [{ titleNo: "asc" }, { createdAt: "asc" }] });
  const clusters = await siteKpiResultsBySite(periodId);
  const rows = sheets.map((s) => {
    const cluster = s.siteId ? clusters.get(s.siteId) ?? null : null;
    const full = results(s, cluster);
    // Cấp 1 (không xem toàn bộ): chỉ thấy điểm cột của mình — không lộ điểm / điều chỉnh của BKS
    const l1 = !wide && level1Only(actor, s, false);
    const r = l1 ? { ...full, latest: full.res[0], award: null, changed: [] as string[] } : full;
    const t = r.cfg.title;
    const gw = Object.fromEntries(t.groups.map((g) => [g.code, t.criteria.filter((c) => c.group === g.code).reduce((a, c) => a + c.weight, 0)]));
    const mainGroup = [...t.groups].sort((x, y) => gw[y.code] - gw[x.code])[0]?.code;
    const g = r.latest?.groups[mainGroup ?? ""];
    const snap = s.snapshot as unknown as Snap;
    return {
      id: s.id, status: s.status, official: s.status === EvalStatus.FINALIZED, snapshot: snap, titleNo: s.titleNo, a: r.latest?.a ?? null, total: r.latest?.total ?? null, cap: r.latest?.cap ?? 100,
      classification: r.latest?.classification ?? null, award: r.award, dkkc: r.dk, changed: r.changed.length, missing: r.latest?.missing.length ?? t.criteria.length,
      cluster: cluster && !l1 ? { code: cluster.code, name: cluster.name, a: cluster.a, classification: cluster.classification, official: cluster.official } : null,
      tie: { clusterA: l1 ? -1 : cluster?.a ?? -1, mainGroup: mainGroup ?? "", mainGroupScore: typeof g === "number" ? g : -1 },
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
  // Người chấm: CHỈ phiếu của CBNV được phân công cho mình (xếp hạng vẫn tính trên toàn bộ)
  const mine = wide ? rows : rows.filter((r) => { const sh = sheets.find((x) => x.id === r.id); return !!sh && isAssessor(actor, sh); });
  const valid = mine.map((r) => r.a).filter((x): x is number => x !== null);
  return {
    rows: mine, titles: [...new Set(mine.map((r) => r.titleNo))],
    totals: {
      sheets: mine.length, finalized: mine.filter((r) => r.official).length, average: valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 100) / 100 : null,
      eligible: mine.filter((r) => r.award?.eligible).length, dkkc: mine.filter((r) => r.cap < 100).length, lt: mine.filter((r) => r.dkkc.LT).length,
    },
  };
}

/** Xuất Excel tổng hợp KPI chức danh */
export async function exportBchSummary(actor: Actor, periodId: string) {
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
    stt: i + 1, title: `${r.titleNo}. ${r.snapshot.title.name}`, rank: r.rank, name: r.snapshot.fullName, code: r.snapshot.code, cluster: r.cluster ? `${r.cluster.code} – ${r.cluster.name}` : r.snapshot.site ? `${r.snapshot.site.code} – ${r.snapshot.site.name}` : "",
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
  const col = v.access.editStage === 0 ? 7 : 10;
  const input: BchInput & { bksNotes?: Record<string, string> } = { values: {}, notes: {}, subs: {} };
  const warnings: string[] = [];
  const rowOf = new Map<string, number>();
  ws.eachRow((row, r) => { const b = String(val(row.getCell(2)) ?? "").trim(); if (b && !rowOf.has(b)) rowOf.set(b, r); });
  for (const c of t.criteria) {
    const r = rowOf.get(String(c.no));
    if (!r) { warnings.push(`Không thấy tiêu chí ${c.no}`); continue; }
    const raw = val(ws.getRow(r).getCell(col));
    const txt = typeof raw === "string" ? raw.trim() : null;
    input.values[String(c.no)] = raw === null || raw === undefined || txt === "" ? null : txt === "N/A" ? "N/A" : txt === "Đạt" || txt === "Không đạt" ? txt : typeof raw === "number" ? raw : Number.isFinite(Number(String(raw).replace(",", "."))) ? Number(String(raw).replace(",", ".")) : null;
    const note = String(val(ws.getRow(r).getCell(9)) ?? "").trim();
    if (note && note !== "—") input.notes[String(c.no)] = note.slice(0, 1000);
    if (c.sub) { const rs = rowOf.get(c.sub.code); const sv = rs ? val(ws.getRow(rs).getCell(col)) : null; input.subs![String(c.no)] = typeof sv === "number" ? sv : null; }
  }
  if (t.projects) { const r = rowOf.get(t.projects.code); const pv = r ? val(ws.getRow(r).getCell(7)) : null; input.projects = typeof pv === "number" ? Math.round(pv) : null; }
  return { input: bchInputSchema.parse(input), sheet: ws.name, warnings };
}
