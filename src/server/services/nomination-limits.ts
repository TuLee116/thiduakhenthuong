/**
 * GIỚI HẠN TRẦN ĐỀ XUẤT KHEN THƯỞNG (BKS — Cấp 2 đặt; Lãnh đạo / Cấp 1 xem):
 *  - Theo đợt + loại đơn vị (Công trình / Phòng-Ban): số người, số người theo từng CẤP BẬC, số suất từng danh hiệu.
 *  - Các tầng áp cùng lúc: mỗi đơn vị (mức chung "", hoặc mức riêng theo id đơn vị — thay mức chung), tổng toàn đợt ("*"),
 *    mỗi CẤP 1 — người đề xuất (mức chung "@", hoặc mức riêng "@<id>" — thay mức chung).
 *  - Chặn ngay khi Cấp 1 chọn người / đổi nội dung khen thưởng; đơn vị / toàn đợt đếm theo người (kiêm nhiệm 2 người chấm cùng chọn 1 người = 1),
 *    tầng Cấp 1 đếm người trong BTH của chính Cấp 1 đó.
 */
import { PeriodStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { forbidden, invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { isLevel2, isLevel3 } from "@/lib/levels";
import { periodScope } from "@/lib/demo";
import { awardName, awardTitles } from "./award-titles";

export type UnitType = "SITE" | "BLOCK";
/** Mã danh hiệu (do BKS / quản trị đặt ở "Danh hiệu đề xuất khen thưởng") */
export type AwardKey = string;
export const DEFAULT_UNIT = "";
export const TOTAL = "*";
/** Dòng theo Cấp 1: "@" mức chung mỗi Cấp 1 · "@<id>" mức riêng */
export const PROPOSER = "@";
const isProposerKey = (k: string) => k.startsWith(PROPOSER);
/** Trần: số người + số người từng cấp bậc + số suất từng danh hiệu (thiếu mã = không giới hạn) */
/** Trần theo DẢI CẤP BẬC × GIẢI: chọn được tối đa max người cấp bậc from → to (theo thứ tự cấp bậc) cho giải award ("" = mọi giải — đếm khi chọn người) */
export type RangeCap = { from: string; to: string; award: string; max: number; grades: string[] };
export type Caps = { people: number | null; awards: Record<string, number>; grades: Record<string, number>; ranges: RangeCap[] };
export type Use = { people: number; awards: Record<string, number>; grades: Record<string, number>; ranges?: number[] };
const NONE: Caps = { people: null, awards: {}, grades: {}, ranges: [] };

type Db = Prisma.TransactionClient | typeof prisma;
const n = z.number().int().min(0).max(9999).nullable();
export const limitSchema = z.object({
  periodId: z.string().min(1), unitType: z.enum(["SITE", "BLOCK"]), unitId: z.string().max(64), maxPeople: n,
  /** { mã danh hiệu: trần } — null / thiếu = không giới hạn */
  awards: z.record(z.string().max(10), n).optional().default({}),
  /** { mã cấp bậc: trần số người } — null / thiếu = không giới hạn */
  grades: z.record(z.string().max(20), n).optional().default({}),
});

export const rangeSchema = z.object({
  periodId: z.string().min(1), unitType: z.enum(["SITE", "BLOCK"]), unitId: z.string().max(64).refine((k) => k.startsWith("@"), "Chỉ đặt cho Cấp 1"),
  ranges: z.array(z.object({ from: z.string().min(1).max(20), to: z.string().min(1).max(20), award: z.string().max(10), max: z.number().int().min(0).max(9999) })).max(40),
});
type RawRange = { from: string; to: string; award: string; max: number };
const rawRanges = (j: Prisma.JsonValue): RawRange[] => (Array.isArray(j) ? j : []).flatMap((x) => {
  const r = x as Partial<RawRange> | null;
  return r && typeof r.from === "string" && typeof r.to === "string" && typeof r.max === "number" ? [{ from: r.from, to: r.to, award: typeof r.award === "string" ? r.award : "", max: r.max }] : [];
});
/** Thứ tự cấp bậc (level ↑, mã ↑) — dải from → to gồm mọi cấp bậc ở giữa (đảo nếu nhập ngược) */
async function gradeOrder(db: Db) {
  return (await db.grade.findMany({ select: { code: true }, orderBy: [{ level: "asc" }, { code: "asc" }] })).map((g) => g.code);
}
const expand = (order: string[], r: RawRange): RangeCap => {
  let a = order.indexOf(r.from), b = order.indexOf(r.to);
  if (a < 0 || b < 0) return { ...r, grades: [] };
  if (a > b) [a, b] = [b, a];
  return { ...r, grades: order.slice(a, b + 1) };
};

const numMap = (j: Prisma.JsonValue) => Object.fromEntries(Object.entries((j && typeof j === "object" && !Array.isArray(j) ? j : {}) as Record<string, unknown>).filter(([, v]) => typeof v === "number")) as Record<string, number>;
type LimitRow = { maxPeople: number | null; awardCaps: Prisma.JsonValue; gradeCaps: Prisma.JsonValue; rangeCaps: Prisma.JsonValue };
const capsOf = (r: LimitRow | undefined, order: string[] = []): Caps =>
  r ? { people: r.maxPeople, awards: numMap(r.awardCaps), grades: numMap(r.gradeCaps), ranges: rawRanges(r.rangeCaps).map((x) => expand(order, x)) } : NONE;
const capOf = (c: Caps, k: string) => (k in c.awards ? c.awards[k] : null);
const gradeCapOf = (c: Caps, g: string) => (g && g in c.grades ? c.grades[g] : null);

/** Giới hạn của đợt theo loại đơn vị: mức chung mỗi đơn vị, tổng toàn đợt, mức riêng từng đơn vị, mức mỗi Cấp 1 */
export async function limitsOf(periodId: string, unitType: UnitType, db: Db = prisma) {
  const rows = await db.nominationLimit.findMany({ where: { periodId, unitType } });
  const order = rows.some((r) => rawRanges(r.rangeCaps).length) ? await gradeOrder(db) : [];
  const caps = (r: LimitRow | undefined) => capsOf(r, order);
  const unit = new Map(rows.filter((r) => r.unitId !== DEFAULT_UNIT && r.unitId !== TOTAL && !isProposerKey(r.unitId)).map((r) => [r.unitId, caps(r)]));
  const prop = new Map(rows.filter((r) => isProposerKey(r.unitId) && r.unitId !== PROPOSER).map((r) => [r.unitId.slice(1), caps(r)]));
  const def = caps(rows.find((r) => r.unitId === DEFAULT_UNIT));
  const pdef = caps(rows.find((r) => r.unitId === PROPOSER));
  /** Mức riêng Cấp 1 thay mức chung; riêng dải cấp bậc × giải: mức riêng chưa đặt dải thì dùng dải của mức chung */
  const ofP = (proposerId: string) => { const o = prop.get(proposerId); return !o ? pdef : o.ranges.length ? o : { ...o, ranges: pdef.ranges }; };
  return { def, total: caps(rows.find((r) => r.unitId === TOTAL)), unit, of: (unitId: string) => unit.get(unitId) ?? def, pdef, prop, ofP };
}

type Sets = { people: Set<string>; awards: Map<string, Set<string>>; grades: Map<string, Set<string>> };
const newSets = (): Sets => ({ people: new Set(), awards: new Map(), grades: new Map() });
const sizes = (m: Map<string, Set<string>>) => Object.fromEntries([...m].map(([k, v]) => [k, v.size]));
const count = (t: Sets): Use => ({ people: t.people.size, awards: sizes(t.awards), grades: sizes(t.grades) });
/** Người đang tính vào dải: cấp bậc trong dải và (giải = mọi giải | đúng giải) */
const inRange = (s: Sets | undefined, r: RangeCap) => {
  const out = new Set<string>();
  if (!s) return out;
  const aw = r.award ? s.awards.get(r.award) : null;
  for (const g of r.grades) for (const id of s.grades.get(g) ?? []) if (!r.award || aw?.has(id)) out.add(id);
  return out;
};
const rangeUse = (s: Sets | undefined, rs: RangeCap[]) => rs.map((r) => inRange(s, r).size);
const put = (m: Map<string, Set<string>>, k: string, id: string) => { const a = m.get(k) ?? new Set<string>(); a.add(id); m.set(k, a); };

/** Mã cấp bậc hiện tại của CBNV */
async function gradesOf(db: Db, ids: string[]) {
  const us = ids.length ? await db.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, grade: { select: { code: true } } } }) : [];
  return new Map(us.map((u) => [u.id, u.grade?.code ?? ""]));
}

/** Số đã dùng: theo đơn vị, theo Cấp 1 và tổng — đếm theo người (không trùng), người có danh hiệu nào thì tính vào suất đó, cấp bậc theo hồ sơ */
export async function usageOf(periodId: string, unitType: UnitType, db: Db = prisma, skipItemId?: string) {
  const items = await db.nomination.findMany({ where: { list: { periodId, unitType }, ...(skipItemId ? { id: { not: skipItemId } } : {}) }, select: { userId: true, award: true, list: { select: { unitId: true, proposerId: true } } } });
  const grade = await gradesOf(db, items.map((i) => i.userId));
  const sets = new Map<string, Sets>();
  const psets = new Map<string, Sets>();
  const total = newSets();
  const at = (m: Map<string, Sets>, k: string) => { const s = m.get(k) ?? newSets(); m.set(k, s); return s; };
  for (const i of items) {
    for (const t of [at(sets, i.list.unitId), at(psets, i.list.proposerId), total]) {
      t.people.add(i.userId);
      const g = grade.get(i.userId);
      if (g) put(t.grades, g, i.userId);
      if (i.award) put(t.awards, i.award, i.userId); // chưa chọn danh hiệu: chỉ tính số người
    }
  }
  return { sets, psets, totalSets: total, unit: (unitId: string) => count(sets.get(unitId) ?? newSets()), proposer: (id: string) => count(psets.get(id) ?? newSets()), total: count(total) };
}

export const rangeName = (r: { from: string; to: string }) => (r.from === r.to ? r.from : `${r.from} → ${r.to}`);
const scopeName = (t: UnitType) => (t === "SITE" ? "Công trình" : "Khối Phòng/Ban");

/**
 * Kiểm tra còn suất khi thêm người userId (award) vào BTH của proposerId — ném lỗi nếu vượt trần.
 * people=false: chỉ đổi danh hiệu (không thêm người). skipItemId: dòng BTH đang đổi (không tính danh hiệu cũ).
 */
export async function ensureRoom(db: Db, x: { periodId: string; unitType: UnitType; unitId: string; unitName?: string; proposerId: string; userId: string; award: AwardKey; people: boolean; skipItemId?: string }) {
  const lim = await limitsOf(x.periodId, x.unitType, db);
  const use = await usageOf(x.periodId, x.unitType, db, x.skipItemId);
  const g = (await gradesOf(db, [x.userId])).get(x.userId) ?? "";
  const levels: [Caps, Sets | undefined, string][] = [
    [lim.of(x.unitId), use.sets.get(x.unitId), x.unitName ? `của ${x.unitName}` : "của đơn vị"],
    [lim.total, use.totalSets, `toàn đợt (${scopeName(x.unitType)})`],
    [lim.ofP(x.proposerId), use.psets.get(x.proposerId), "của Cấp 1 (BTH của bạn)"],
  ];
  for (const [c, s, where] of levels) {
    if (x.people && c.people !== null && !s?.people.has(x.userId) && (s?.people.size ?? 0) + 1 > c.people) throw invalid(`Đã đủ trần đề xuất ${where}: tối đa ${c.people} người`);
    const gc = gradeCapOf(c, g);
    const gs = s?.grades.get(g);
    if (x.people && gc !== null && !gs?.has(x.userId) && (gs?.size ?? 0) + 1 > gc) throw invalid(`Đã đủ trần cấp bậc ${g} ${where}: tối đa ${gc} người`);
    for (const r of c.ranges) {
      if (!g || !r.grades.includes(g) || (r.award ? r.award !== x.award : !x.people)) continue;
      const cur = inRange(s, r);
      if (!cur.has(x.userId) && cur.size + 1 > r.max) throw invalid(`Đã đủ giới hạn ${where}: cấp bậc ${rangeName(r)}${r.award ? ` · “${awardName(await awardTitles(), r.award)}”` : ""} tối đa ${r.max} người`);
    }
    if (!x.award) continue;
    const cap = capOf(c, x.award);
    const a = s?.awards.get(x.award);
    if (cap !== null && !a?.has(x.userId) && (a?.size ?? 0) + 1 > cap) throw invalid(`Hết suất “${awardName(await awardTitles(), x.award)}” ${where}: tối đa ${cap} người`);
  }
}

/** Khoá tuần tự theo đợt + loại đơn vị (2 người chấm chọn cùng lúc không vượt trần) */
export const lockLimits = (tx: Prisma.TransactionClient, periodId: string, unitType: UnitType) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`nom-limit:${periodId}:${unitType}`}))`;

/** Vượt trần (BKS hạ trần sau khi Cấp 1 đã chọn) — trả danh sách lỗi để chặn Gửi BKS */
export async function overLimits(periodId: string, unitType: UnitType, unitId: string, unitName: string, proposerId: string) {
  const lim = await limitsOf(periodId, unitType);
  const use = await usageOf(periodId, unitType);
  const out: string[] = [];
  for (const [c, u, s, where] of [[lim.of(unitId), use.unit(unitId), use.sets.get(unitId), unitName], [lim.total, use.total, use.totalSets, `toàn đợt (${scopeName(unitType)})`], [lim.ofP(proposerId), use.proposer(proposerId), use.psets.get(proposerId), "BTH của bạn (Cấp 1)"]] as const) {
    for (const r of c.ranges) { const k = inRange(s, r).size; if (k > r.max) out.push(`${where}: cấp bậc ${rangeName(r)}${r.award ? ` “${awardName(await awardTitles(), r.award)}”` : ""} ${k}/${r.max}`); }
    if (c.people !== null && u.people > c.people) out.push(`${where}: ${u.people}/${c.people} người`);
    for (const [g, cap] of Object.entries(c.grades)) if ((u.grades[g] ?? 0) > cap) out.push(`${where}: cấp bậc ${g} ${u.grades[g]}/${cap}`);
    for (const [k, cap] of Object.entries(c.awards)) if ((u.awards[k] ?? 0) > cap) out.push(`${where}: “${awardName(await awardTitles(), k)}” ${u.awards[k]}/${cap}`);
  }
  return out;
}

/** BKS (Cấp 2) đặt giới hạn; mức riêng đơn vị để trống hết = bỏ mức riêng (dùng lại mức chung) */
export async function saveLimit(actor: Actor, input: unknown) {
  if (!isLevel2(actor)) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) đặt giới hạn đề xuất");
  const d = limitSchema.parse(input);
  const p = await prisma.period.findFirst({ where: { id: d.periodId, ...periodScope(actor) } });
  if (!p) throw notFound("Không tìm thấy đợt");
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố");
  const own = d.unitId !== DEFAULT_UNIT && d.unitId !== TOTAL && d.unitId !== PROPOSER; // mức riêng (đơn vị / 1 Cấp 1)
  if (own && isProposerKey(d.unitId)) {
    if (!(await prisma.user.count({ where: { id: d.unitId.slice(1) } }))) throw notFound("Không tìm thấy người chấm Cấp 1");
  } else if (own) {
    const ok = d.unitType === "SITE" ? await prisma.site.count({ where: { id: d.unitId } }) : await prisma.block.count({ where: { id: d.unitId } });
    if (!ok) throw notFound("Không tìm thấy đơn vị");
  }
  const key = { periodId_unitType_unitId: { periodId: d.periodId, unitType: d.unitType, unitId: d.unitId } };
  const before = await prisma.nominationLimit.findUnique({ where: key });
  const codes = new Set((await awardTitles()).map((t) => t.code));
  const awardCaps = Object.fromEntries(Object.entries(d.awards).filter((e): e is [string, number] => e[1] !== null && codes.has(e[0])));
  const gcodes = new Set((await prisma.grade.findMany({ select: { code: true } })).map((g) => g.code));
  const gradeCaps = Object.fromEntries(Object.entries(d.grades).filter((e): e is [string, number] => e[1] !== null && gcodes.has(e[0])));
  const data = { maxPeople: d.maxPeople, awardCaps, gradeCaps, updatedById: actor.id };
  const empty = d.maxPeople === null && !Object.keys(awardCaps).length && !Object.keys(gradeCaps).length && !rawRanges(before?.rangeCaps ?? []).length;
  if (empty && own) { if (before) await prisma.nominationLimit.delete({ where: key }); }
  else await prisma.nominationLimit.upsert({ where: key, update: data, create: { periodId: d.periodId, unitType: d.unitType, unitId: d.unitId, ...data } });
  await audit({ actorId: actor.id, action: "nomination.limit", entityType: "Period", entityId: d.periodId, before: before ? capsOf(before) : null, after: { unitType: d.unitType, unitId: d.unitId, ...data } });
  return { ok: true };
}

/** BKS đặt giới hạn DẢI CẤP BẬC × GIẢI cho Cấp 1 (mức chung "@" / mức riêng "@<id>") — chỉ thay danh sách dải, giữ các trần khác */
export async function saveRanges(actor: Actor, input: unknown) {
  if (!isLevel2(actor)) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) đặt giới hạn đề xuất");
  const d = rangeSchema.parse(input);
  const p = await prisma.period.findFirst({ where: { id: d.periodId, ...periodScope(actor) } });
  if (!p) throw notFound("Không tìm thấy đợt");
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố");
  const own = d.unitId !== PROPOSER;
  if (own && !(await prisma.user.count({ where: { id: d.unitId.slice(1) } }))) throw notFound("Không tìm thấy người đánh giá Cấp 1");
  const gcodes = new Set(await gradeOrder(prisma));
  const codes = new Set((await awardTitles()).map((t) => t.code));
  for (const r of d.ranges) {
    if (!gcodes.has(r.from) || !gcodes.has(r.to)) throw invalid(`Cấp bậc không có trong danh mục: ${!gcodes.has(r.from) ? r.from : r.to}`);
    if (r.award && !codes.has(r.award)) throw invalid(`Không có giải mã ${r.award}`);
  }
  const ranges = d.ranges.map((r) => ({ from: r.from, to: r.to, award: r.award, max: r.max }));
  const key = { periodId_unitType_unitId: { periodId: d.periodId, unitType: d.unitType, unitId: d.unitId } };
  const before = await prisma.nominationLimit.findUnique({ where: key });
  const rest = before && (before.maxPeople !== null || Object.keys(numMap(before.awardCaps)).length || Object.keys(numMap(before.gradeCaps)).length);
  if (own && !ranges.length && !rest) { if (before) await prisma.nominationLimit.delete({ where: key }); }
  else await prisma.nominationLimit.upsert({ where: key, update: { rangeCaps: ranges, updatedById: actor.id }, create: { periodId: d.periodId, unitType: d.unitType, unitId: d.unitId, rangeCaps: ranges, updatedById: actor.id } });
  await audit({ actorId: actor.id, action: "nomination.limit.ranges", entityType: "Period", entityId: d.periodId, before: before ? rawRanges(before.rangeCaps) : null, after: { unitType: d.unitType, unitId: d.unitId, ranges } });
  return { ok: true };
}

/** Cấp 1 có thể lập BTH loại đơn vị này: đại diện đơn vị, người chấm được phân công, người đã lập BTH */
async function proposerCandidates(periodIds: string[], unitType: UnitType) {
  const [reps, evals, lists] = await Promise.all([
    prisma.unitRep.findMany({ where: { unit: unitType }, select: { userId: true } }),
    prisma.evalAssign.findMany({ distinct: ["evaluatorId"], select: { evaluatorId: true } }),
    prisma.nominationList.findMany({ where: { periodId: { in: periodIds }, unitType }, distinct: ["proposerId"], select: { proposerId: true } }),
  ]);
  const ids = [...new Set([...reps.map((r) => r.userId), ...evals.map((e) => e.evaluatorId), ...lists.map((l) => l.proposerId)])];
  return prisma.user.findMany({ where: { id: { in: ids }, active: true }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } });
}

/** Bảng giới hạn cho BKS / Lãnh đạo: theo đợt (mở / đã đóng) — mức chung, tổng, mức riêng + số đã dùng từng đơn vị / từng Cấp 1 */
export async function limitBoard(actor: Actor, unitType: UnitType) {
  if (!isLevel2(actor) && !isLevel3(actor) && !actor.seesAllResults) return [];
  const periods = await prisma.period.findMany({ where: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, ...periodScope(actor), ...(unitType === "SITE" ? { bchKpiTemplateId: { not: null } } : { essayIndividualTemplateId: { not: null } }) }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, status: true } });
  const units = unitType === "SITE"
    ? await prisma.site.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    : await prisma.block.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const people = periods.length ? await proposerCandidates(periods.map((p) => p.id), unitType) : [];
  const grades = (await prisma.grade.findMany({ where: { active: true }, select: { code: true, name: true }, orderBy: [{ level: "asc" }, { code: "asc" }] })).map((g) => ({ code: g.code, name: g.name }));
  const out = [];
  for (const p of periods) {
    const lim = await limitsOf(p.id, unitType);
    const use = await usageOf(p.id, unitType);
    out.push({
      periodId: p.id, periodName: p.name, unitType, editable: isLevel2(actor) && p.status === PeriodStatus.OPEN, grades,
      def: lim.def, total: lim.total, totalUse: use.total, pdef: lim.pdef,
      units: units.map((u) => ({ id: u.id, name: u.name, own: lim.unit.get(u.id) ?? null, use: use.unit(u.id) })),
      proposers: people.map((u) => ({ id: u.id, name: u.fullName, own: lim.prop.get(u.id) ?? null, use: { ...use.proposer(u.id), ranges: rangeUse(use.psets.get(u.id), lim.ofP(u.id).ranges) } })),
    });
  }
  return out;
}

/** Trần + đã dùng của từng đơn vị (+ tầng Cấp 1 của proposerId) — hiện trên BTH Cấp 1 / BKS */
export async function limitView(periodId: string, unitType: UnitType, unitIds: string[], proposerId?: string) {
  const lim = await limitsOf(periodId, unitType);
  const use = await usageOf(periodId, unitType);
  const me = proposerId ? lim.ofP(proposerId) : NONE;
  const meUse = proposerId ? { ...use.proposer(proposerId), ranges: rangeUse(use.psets.get(proposerId), me.ranges) } : count(newSets());
  return new Map(unitIds.map((id) => [id, { unit: lim.of(id), unitUse: use.unit(id), total: lim.total, totalUse: use.total, me, meUse }]));
}
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use; me: Caps; meUse: Use };
