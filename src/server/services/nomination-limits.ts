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
import { canAdmin, type Actor } from "@/lib/auth";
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
/**
 * QUY TẮC giới hạn (1 danh sách duy nhất): tối đa max người cấp bậc from → to (from "" = mọi cấp bậc, grades null)
 * cho giải award ("" = mọi giải — đếm khi chọn người). Trần cũ (số người / suất từng giải / từng cấp bậc) được đổi sang quy tắc khi đọc.
 */
export type RangeCap = { from: string; to: string; award: string; max: number; grades: string[] | null };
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

/** Lưu toàn bộ quy tắc của đợt + loại đơn vị — scope: "" mỗi đơn vị · "*" toàn đợt · "<id đơn vị>" · "@" mỗi Cấp 1 · "@<id>" */
export const rulesSchema = z.object({
  periodId: z.string().min(1), unitType: z.enum(["SITE", "BLOCK"]),
  rules: z.array(z.object({ scope: z.string().max(64), from: z.string().max(20), to: z.string().max(20), award: z.string().max(10), max: z.number().int().min(0).max(9999) })).max(400),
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
  if (!r.from) return { ...r, to: "", grades: null };
  if (r.from === r.to) return { ...r, grades: [r.from] };
  let a = order.indexOf(r.from), b = order.indexOf(r.to);
  if (a < 0 || b < 0) return { ...r, grades: [] };
  if (a > b) [a, b] = [b, a];
  return { ...r, grades: order.slice(a, b + 1) };
};

const numMap = (j: Prisma.JsonValue) => Object.fromEntries(Object.entries((j && typeof j === "object" && !Array.isArray(j) ? j : {}) as Record<string, unknown>).filter(([, v]) => typeof v === "number")) as Record<string, number>;
type LimitRow = { maxPeople: number | null; awardCaps: Prisma.JsonValue; gradeCaps: Prisma.JsonValue; rangeCaps: Prisma.JsonValue };
/** Trần cũ → quy tắc: số người · suất từng giải · từng cấp bậc */
const legacyRules = (r: LimitRow): RawRange[] => [
  ...(r.maxPeople !== null ? [{ from: "", to: "", award: "", max: r.maxPeople }] : []),
  ...Object.entries(numMap(r.awardCaps)).map(([award, max]) => ({ from: "", to: "", award, max })),
  ...Object.entries(numMap(r.gradeCaps)).map(([g, max]) => ({ from: g, to: g, award: "", max })),
];
const rawRules = (r: LimitRow) => [...legacyRules(r), ...rawRanges(r.rangeCaps)];
const capsOf = (r: LimitRow | undefined, order: string[] = []): Caps =>
  r ? { people: r.maxPeople, awards: numMap(r.awardCaps), grades: numMap(r.gradeCaps), ranges: rawRules(r).map((x) => expand(order, x)) } : NONE;

/** Giới hạn của đợt theo loại đơn vị: mức chung mỗi đơn vị, tổng toàn đợt, mức riêng từng đơn vị, mức mỗi Cấp 1 */
export async function limitsOf(periodId: string, unitType: UnitType, db: Db = prisma) {
  // Quy tắc cho 1 Cấp 1 cụ thể ("@<id>") áp cho TOÀN BỘ BTH của người đó — đặt ở bảng Công trình hay Phòng/Ban đều có hiệu lực
  const all = await db.nominationLimit.findMany({ where: { periodId, OR: [{ unitType }, { unitId: { startsWith: PROPOSER, not: PROPOSER } }] } });
  const rows = all.filter((r) => r.unitType === unitType);
  const order = all.some((r) => rawRanges(r.rangeCaps).some((x) => x.from && x.from !== x.to)) ? await gradeOrder(db) : [];
  const caps = (r: LimitRow | undefined) => capsOf(r, order);
  const unit = new Map(rows.filter((r) => r.unitId !== DEFAULT_UNIT && r.unitId !== TOTAL && !isProposerKey(r.unitId)).map((r) => [r.unitId, caps(r)]));
  const prop = new Map<string, Caps>();
  for (const r of all.filter((x) => isProposerKey(x.unitId) && x.unitId !== PROPOSER).sort((a, b) => (a.unitType === unitType ? -1 : 0) - (b.unitType === unitType ? -1 : 0))) {
    const id = r.unitId.slice(1), c = caps(r), cur = prop.get(id);
    prop.set(id, cur ? { ...cur, ranges: [...cur.ranges, ...c.ranges] } : c); // dòng cùng loại đơn vị trước, dòng loại kia chỉ thêm quy tắc
  }
  const def = caps(rows.find((r) => r.unitId === DEFAULT_UNIT));
  const pdef = caps(rows.find((r) => r.unitId === PROPOSER));
  /** Mức riêng (đơn vị / 1 Cấp 1) thay toàn bộ mức chung */
  const ofP = (proposerId: string) => prop.get(proposerId) ?? pdef;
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
  const base = r.grades ? r.grades.flatMap((g) => [...(s.grades.get(g) ?? [])]) : [...s.people];
  for (const id of base) if (!r.award || aw?.has(id)) out.add(id);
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
  // Tầng Cấp 1 đếm cả BTH Công trình + Phòng/Ban của người đó; tầng đơn vị / toàn đợt chỉ loại đơn vị đang xét
  const items = await db.nomination.findMany({ where: { list: { periodId }, ...(skipItemId ? { id: { not: skipItemId } } : {}) }, select: { userId: true, award: true, list: { select: { unitId: true, proposerId: true, unitType: true } } } });
  const grade = await gradesOf(db, items.map((i) => i.userId));
  const sets = new Map<string, Sets>();
  const psets = new Map<string, Sets>();
  const total = newSets();
  const at = (m: Map<string, Sets>, k: string) => { const s = m.get(k) ?? newSets(); m.set(k, s); return s; };
  for (const i of items) {
    for (const t of i.list.unitType === unitType ? [at(sets, i.list.unitId), at(psets, i.list.proposerId), total] : [at(psets, i.list.proposerId)]) {
      t.people.add(i.userId);
      const g = grade.get(i.userId);
      if (g) put(t.grades, g, i.userId);
      if (i.award) put(t.awards, i.award, i.userId); // chưa chọn danh hiệu: chỉ tính số người
    }
  }
  return { sets, psets, totalSets: total, unit: (unitId: string) => count(sets.get(unitId) ?? newSets()), proposer: (id: string) => count(psets.get(id) ?? newSets()), total: count(total) };
}

export const rangeName = (r: { from: string; to: string }) => (!r.from ? "mọi cấp bậc" : r.from === r.to || !r.to ? r.from : `${r.from} → ${r.to}`);
/** Nhãn quy tắc: "số người" · "cấp bậc 2B → 2D" · "“Xuất sắc”" · ghép cả hai */
const ruleLabel = async (r: RangeCap) => {
  const parts = [r.grades ? `cấp bậc ${rangeName(r)}` : "", r.award ? `“${awardName(await awardTitles(), r.award)}”` : ""].filter(Boolean);
  return parts.join(" ") || "số người";
};
/** Đặt giới hạn đề xuất: Ban Kiểm soát (Cấp 2) hoặc quản trị mục Đợt xét (chủ quản trị có toàn quyền) */
export const canSetLimits = (a: Actor) => isLevel2(a) || canAdmin(a, "dot-xet");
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
    for (const r of c.ranges) {
      if ((r.grades && (!g || !r.grades.includes(g))) || (r.award ? r.award !== x.award : !x.people)) continue;
      const cur = inRange(s, r);
      if (!cur.has(x.userId) && cur.size + 1 > r.max) throw invalid(`Đã đủ giới hạn ${where}: ${await ruleLabel(r)} — tối đa ${r.max} người`);
    }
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
  for (const [c, s, where] of [[lim.of(unitId), use.sets.get(unitId), unitName], [lim.total, use.totalSets, `toàn đợt (${scopeName(unitType)})`], [lim.ofP(proposerId), use.psets.get(proposerId), "BTH của bạn (Cấp 1)"]] as const) {
    for (const r of c.ranges) { const k = inRange(s, r).size; if (k > r.max) out.push(`${where}: ${await ruleLabel(r)} ${k}/${r.max}`); }
  }
  return out;
}

/** BKS (Cấp 2) đặt giới hạn; mức riêng đơn vị để trống hết = bỏ mức riêng (dùng lại mức chung) */
export async function saveLimit(actor: Actor, input: unknown) {
  if (!canSetLimits(actor)) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) hoặc quản trị đợt đặt giới hạn đề xuất");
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

/**
 * BKS lưu TOÀN BỘ danh sách quy tắc của đợt + loại đơn vị (thay hết: trần cũ đổi sang quy tắc; phạm vi không còn quy tắc thì xoá dòng).
 */
export async function saveRules(actor: Actor, input: unknown) {
  if (!canSetLimits(actor)) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) hoặc quản trị đợt đặt giới hạn đề xuất");
  const d = rulesSchema.parse(input);
  const p = await prisma.period.findFirst({ where: { id: d.periodId, ...periodScope(actor) } });
  if (!p) throw notFound("Không tìm thấy đợt");
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố");
  const gcodes = new Set(await gradeOrder(prisma));
  const codes = new Set((await awardTitles()).map((t) => t.code));
  const scopes = new Set(d.rules.map((r) => r.scope));
  const userIds = [...scopes].filter((k) => isProposerKey(k) && k !== PROPOSER).map((k) => k.slice(1));
  const unitIds = [...scopes].filter((k) => k !== DEFAULT_UNIT && k !== TOTAL && !isProposerKey(k));
  const [nu, nb] = await Promise.all([
    userIds.length ? prisma.user.count({ where: { id: { in: userIds } } }) : 0,
    unitIds.length ? (d.unitType === "SITE" ? prisma.site.count({ where: { id: { in: unitIds } } }) : prisma.block.count({ where: { id: { in: unitIds } } })) : 0,
  ]);
  if (nu !== userIds.length) throw notFound("Không tìm thấy người đánh giá Cấp 1");
  if (nb !== unitIds.length) throw notFound("Không tìm thấy đơn vị");
  const by = new Map<string, RawRange[]>();
  for (const r of d.rules) {
    const from = r.from, to = r.from ? r.to || r.from : "";
    if (from && (!gcodes.has(from) || !gcodes.has(to))) throw invalid(`Cấp bậc không có trong danh mục: ${!gcodes.has(from) ? from : to}`);
    if (r.award && !codes.has(r.award)) throw invalid(`Không có giải mã ${r.award}`);
    by.set(r.scope, [...(by.get(r.scope) ?? []), { from, to, award: r.award, max: r.max }]);
  }
  const before = await prisma.nominationLimit.findMany({ where: { periodId: d.periodId, unitType: d.unitType } });
  await prisma.$transaction(async (tx) => {
    for (const k of new Set([...before.map((b) => b.unitId), ...by.keys()])) {
      const rules = by.get(k) ?? [];
      const key = { periodId_unitType_unitId: { periodId: d.periodId, unitType: d.unitType, unitId: k } };
      if (!rules.length) { await tx.nominationLimit.deleteMany({ where: { periodId: d.periodId, unitType: d.unitType, unitId: k } }); continue; }
      const data = { maxPeople: null, awardCaps: {}, gradeCaps: {}, rangeCaps: rules, updatedById: actor.id };
      await tx.nominationLimit.upsert({ where: key, update: data, create: { periodId: d.periodId, unitType: d.unitType, unitId: k, ...data } });
    }
  });
  await audit({ actorId: actor.id, action: "nomination.limit.rules", entityType: "Period", entityId: d.periodId, before: before.map((b) => ({ scope: b.unitId, rules: rawRules(b) })), after: { unitType: d.unitType, rules: d.rules } });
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

export type RuleRow = { scope: string; from: string; to: string; award: string; max: number; used: number | null; peak: number | null };
/** Bảng giới hạn cho BKS / Lãnh đạo: theo đợt (mở / đã đóng) — 1 danh sách quy tắc + số đã dùng (phạm vi cụ thể) / cao nhất (mức chung) */
export async function limitBoard(actor: Actor, unitType: UnitType) {
  if (!isLevel2(actor) && !isLevel3(actor) && !actor.seesAllResults) return [];
  const periods = await prisma.period.findMany({ where: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, ...periodScope(actor), ...(unitType === "SITE" ? { bchKpiTemplateId: { not: null } } : {}) }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, status: true } });
  const units = unitType === "SITE"
    ? await prisma.site.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    : await prisma.block.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const people = periods.length ? await proposerCandidates(periods.map((p) => p.id), unitType) : [];
  const grades = (await prisma.grade.findMany({ where: { active: true }, select: { code: true, name: true }, orderBy: [{ level: "asc" }, { code: "asc" }] })).map((g) => ({ code: g.code, name: g.name }));
  const order = await gradeOrder(prisma);
  const out = [];
  for (const p of periods) {
    const rows = await prisma.nominationLimit.findMany({ where: { periodId: p.id, unitType } });
    const use = await usageOf(p.id, unitType);
    const own = new Set(rows.map((r) => r.unitId));
    const rules: RuleRow[] = [];
    for (const row of rows) for (const raw of rawRules(row)) {
      const r = expand(order, raw), k = row.unitId;
      const n = (s: Sets | undefined) => inRange(s, r).size;
      const peakOf = (xs: (Sets | undefined)[]) => (xs.length ? Math.max(...xs.map(n)) : 0);
      const used = k === TOTAL ? n(use.totalSets) : k === DEFAULT_UNIT || k === PROPOSER ? null : isProposerKey(k) ? n(use.psets.get(k.slice(1))) : n(use.sets.get(k));
      const peak = k === DEFAULT_UNIT ? peakOf(units.filter((u) => !own.has(u.id)).map((u) => use.sets.get(u.id))) : k === PROPOSER ? peakOf(people.filter((u) => !own.has(PROPOSER + u.id)).map((u) => use.psets.get(u.id))) : null;
      rules.push({ scope: k, from: raw.from, to: raw.from ? raw.to : "", award: raw.award, max: raw.max, used, peak });
    }
    out.push({
      periodId: p.id, periodName: p.name, unitType, editable: canSetLimits(actor) && p.status === PeriodStatus.OPEN, grades, rules,
      units: units.map((u) => ({ id: u.id, name: u.name })), proposers: people.map((u) => ({ id: u.id, name: u.fullName })),
    });
  }
  return out;
}

/** Bộ tính trần + đã dùng của 1 đợt (1 lần đọc CSDL) — dùng cho nhiều đơn vị / nhiều Cấp 1 */
export async function limitViewer(periodId: string, unitType: UnitType) {
  const [lim, use] = await Promise.all([limitsOf(periodId, unitType), usageOf(periodId, unitType)]);
  const totalUse = { ...use.total, ranges: rangeUse(use.totalSets, lim.total.ranges) };
  return (unitId: string, proposerId?: string): LimitView => {
    const me = proposerId ? lim.ofP(proposerId) : NONE;
    const meUse = proposerId ? { ...use.proposer(proposerId), ranges: rangeUse(use.psets.get(proposerId), me.ranges) } : count(newSets());
    return { unit: lim.of(unitId), unitUse: { ...use.unit(unitId), ranges: rangeUse(use.sets.get(unitId), lim.of(unitId).ranges) }, total: lim.total, totalUse, me, meUse };
  };
}
/** Trần + đã dùng của từng đơn vị (+ tầng Cấp 1 của proposerId) — hiện trên BTH Cấp 1 / BKS */
export async function limitView(periodId: string, unitType: UnitType, unitIds: string[], proposerId?: string) {
  const view = await limitViewer(periodId, unitType);
  return new Map(unitIds.map((id) => [id, view(id, proposerId)]));
}
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use; me: Caps; meUse: Use };
