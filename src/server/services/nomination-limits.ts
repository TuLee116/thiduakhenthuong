/**
 * GIỚI HẠN TRẦN ĐỀ XUẤT KHEN THƯỞNG (BKS — Cấp 2 đặt; Lãnh đạo / Cấp 1 xem):
 *  - Theo đợt + loại đơn vị (Công trình / Phòng-Ban): số người được đề xuất và số suất từng danh hiệu (BKS tự đặt danh sách danh hiệu).
 *  - 2 tầng, áp cùng lúc: mỗi đơn vị (mức chung "", hoặc mức riêng theo id đơn vị — thay mức chung) và tổng toàn đợt ("*").
 *  - Chặn ngay khi Cấp 1 chọn người / đổi nội dung khen thưởng; đếm theo người (kiêm nhiệm 2 người chấm cùng chọn 1 người = 1).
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
/** Trần: số người + số suất từng danh hiệu (thiếu mã = không giới hạn) */
export type Caps = { people: number | null; awards: Record<string, number> };
export type Use = { people: number; awards: Record<string, number> };
const NONE: Caps = { people: null, awards: {} };

type Db = Prisma.TransactionClient | typeof prisma;
const n = z.number().int().min(0).max(9999).nullable();
export const limitSchema = z.object({
  periodId: z.string().min(1), unitType: z.enum(["SITE", "BLOCK"]), unitId: z.string().max(64), maxPeople: n,
  /** { mã danh hiệu: trần } — null / thiếu = không giới hạn */
  awards: z.record(z.string().max(10), n).optional().default({}),
});

const capsOf = (r: { maxPeople: number | null; awardCaps: Prisma.JsonValue } | undefined): Caps => {
  if (!r) return NONE;
  const a = (r.awardCaps && typeof r.awardCaps === "object" && !Array.isArray(r.awardCaps) ? r.awardCaps : {}) as Record<string, unknown>;
  return { people: r.maxPeople, awards: Object.fromEntries(Object.entries(a).filter(([, v]) => typeof v === "number")) as Record<string, number> };
};
const capOf = (c: Caps, k: string) => (k in c.awards ? c.awards[k] : null);

/** Giới hạn của đợt theo loại đơn vị: mức chung mỗi đơn vị, tổng toàn đợt, mức riêng từng đơn vị */
export async function limitsOf(periodId: string, unitType: UnitType, db: Db = prisma) {
  const rows = await db.nominationLimit.findMany({ where: { periodId, unitType } });
  const unit = new Map(rows.filter((r) => r.unitId !== DEFAULT_UNIT && r.unitId !== TOTAL).map((r) => [r.unitId, capsOf(r)]));
  const def = capsOf(rows.find((r) => r.unitId === DEFAULT_UNIT));
  return { def, total: capsOf(rows.find((r) => r.unitId === TOTAL)), unit, of: (unitId: string) => unit.get(unitId) ?? def };
}

type Sets = { people: Set<string>; awards: Map<string, Set<string>> };
const newSets = (): Sets => ({ people: new Set(), awards: new Map() });
const count = (t: Sets): Use => ({ people: t.people.size, awards: Object.fromEntries([...t.awards].map(([k, v]) => [k, v.size])) });

/** Số đã dùng: theo đơn vị và tổng — đếm theo người (không trùng), người có danh hiệu nào thì tính vào suất đó */
export async function usageOf(periodId: string, unitType: UnitType, db: Db = prisma, skipItemId?: string) {
  const items = await db.nomination.findMany({ where: { list: { periodId, unitType }, ...(skipItemId ? { id: { not: skipItemId } } : {}) }, select: { userId: true, award: true, list: { select: { unitId: true } } } });
  const sets = new Map<string, Sets>();
  const total = newSets();
  for (const i of items) {
    const s = sets.get(i.list.unitId) ?? newSets();
    sets.set(i.list.unitId, s);
    for (const t of [s, total]) {
      t.people.add(i.userId);
      const a = t.awards.get(i.award) ?? new Set<string>(); a.add(i.userId); t.awards.set(i.award, a);
    }
  }
  return { sets, totalSets: total, unit: (unitId: string) => count(sets.get(unitId) ?? newSets()), total: count(total) };
}

const scopeName = (t: UnitType) => (t === "SITE" ? "Công trình" : "Phòng/Ban");

/**
 * Kiểm tra còn suất khi thêm người userId (award) vào đơn vị — ném lỗi nếu vượt trần.
 * people=false: chỉ đổi danh hiệu (không thêm người). skipItemId: dòng BTH đang đổi (không tính danh hiệu cũ).
 */
export async function ensureRoom(db: Db, x: { periodId: string; unitType: UnitType; unitId: string; unitName?: string; userId: string; award: AwardKey; people: boolean; skipItemId?: string }) {
  const lim = await limitsOf(x.periodId, x.unitType, db);
  const use = await usageOf(x.periodId, x.unitType, db, x.skipItemId);
  const levels: [Caps, Sets | undefined, string][] = [
    [lim.of(x.unitId), use.sets.get(x.unitId), x.unitName ? `của ${x.unitName}` : "của đơn vị"],
    [lim.total, use.totalSets, `toàn đợt (${scopeName(x.unitType)})`],
  ];
  for (const [c, s, where] of levels) {
    if (x.people && c.people !== null && !s?.people.has(x.userId) && (s?.people.size ?? 0) + 1 > c.people) throw invalid(`Đã đủ trần đề xuất ${where}: tối đa ${c.people} người`);
    const cap = capOf(c, x.award);
    const a = s?.awards.get(x.award);
    if (cap !== null && !a?.has(x.userId) && (a?.size ?? 0) + 1 > cap) throw invalid(`Hết suất “${awardName(await awardTitles(), x.award)}” ${where}: tối đa ${cap} người`);
  }
}

/** Danh hiệu mặc định khi chọn người: danh hiệu đang dùng đầu tiên còn suất (theo thứ tự BKS xếp); hết cả → lỗi đầu tiên */
export async function defaultAward(db: Db, x: { periodId: string; unitType: UnitType; unitId: string; unitName?: string; userId: string }): Promise<AwardKey> {
  let first: unknown = null;
  for (const award of (await awardTitles()).filter((t) => t.active).map((t) => t.code)) {
    try { await ensureRoom(db, { ...x, award, people: true }); return award; } catch (e) { first ??= e; }
  }
  throw first ?? invalid("Chưa có danh hiệu đề xuất nào đang dùng — liên hệ Ban Kiểm soát");
}

/** Khoá tuần tự theo đợt + loại đơn vị (2 người chấm chọn cùng lúc không vượt trần) */
export const lockLimits = (tx: Prisma.TransactionClient, periodId: string, unitType: UnitType) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`nom-limit:${periodId}:${unitType}`}))`;

/** Vượt trần (BKS hạ trần sau khi Cấp 1 đã chọn) — trả danh sách lỗi để chặn Gửi BKS */
export async function overLimits(periodId: string, unitType: UnitType, unitId: string, unitName: string) {
  const lim = await limitsOf(periodId, unitType);
  const use = await usageOf(periodId, unitType);
  const out: string[] = [];
  for (const [c, u, where] of [[lim.of(unitId), use.unit(unitId), unitName], [lim.total, use.total, `toàn đợt (${scopeName(unitType)})`]] as const) {
    if (c.people !== null && u.people > c.people) out.push(`${where}: ${u.people}/${c.people} người`);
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
  if (d.unitId !== DEFAULT_UNIT && d.unitId !== TOTAL) {
    const ok = d.unitType === "SITE" ? await prisma.site.count({ where: { id: d.unitId } }) : await prisma.block.count({ where: { id: d.unitId } });
    if (!ok) throw notFound("Không tìm thấy đơn vị");
  }
  const key = { periodId_unitType_unitId: { periodId: d.periodId, unitType: d.unitType, unitId: d.unitId } };
  const before = await prisma.nominationLimit.findUnique({ where: key });
  const codes = new Set((await awardTitles()).map((t) => t.code));
  const awardCaps = Object.fromEntries(Object.entries(d.awards).filter((e): e is [string, number] => e[1] !== null && codes.has(e[0])));
  const data = { maxPeople: d.maxPeople, awardCaps, updatedById: actor.id };
  const empty = d.maxPeople === null && !Object.keys(awardCaps).length;
  if (empty && d.unitId !== DEFAULT_UNIT && d.unitId !== TOTAL) { if (before) await prisma.nominationLimit.delete({ where: key }); }
  else await prisma.nominationLimit.upsert({ where: key, update: data, create: { periodId: d.periodId, unitType: d.unitType, unitId: d.unitId, ...data } });
  await audit({ actorId: actor.id, action: "nomination.limit", entityType: "Period", entityId: d.periodId, before: before ? capsOf(before) : null, after: { unitType: d.unitType, unitId: d.unitId, ...data } });
  return { ok: true };
}

/** Bảng giới hạn cho BKS / Lãnh đạo: theo đợt (mở / đã đóng) — mức chung, tổng, mức riêng + số đã dùng từng đơn vị */
export async function limitBoard(actor: Actor, unitType: UnitType) {
  if (!isLevel2(actor) && !isLevel3(actor) && !actor.seesAllResults) return [];
  const periods = await prisma.period.findMany({ where: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, ...periodScope(actor), ...(unitType === "SITE" ? { bchKpiTemplateId: { not: null } } : { essayIndividualTemplateId: { not: null } }) }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, status: true } });
  const units = unitType === "SITE"
    ? await prisma.site.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    : await prisma.block.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const out = [];
  for (const p of periods) {
    const lim = await limitsOf(p.id, unitType);
    const use = await usageOf(p.id, unitType);
    out.push({
      periodId: p.id, periodName: p.name, unitType, editable: isLevel2(actor) && p.status === PeriodStatus.OPEN,
      def: lim.def, total: lim.total, totalUse: use.total,
      units: units.map((u) => ({ id: u.id, name: u.name, own: lim.unit.get(u.id) ?? null, use: use.unit(u.id) })),
    });
  }
  return out;
}

/** Trần + đã dùng của 1 đơn vị (hiện trên BTH Cấp 1 / BKS) */
export async function limitView(periodId: string, unitType: UnitType, unitIds: string[]) {
  const lim = await limitsOf(periodId, unitType);
  const use = await usageOf(periodId, unitType);
  return new Map(unitIds.map((id) => [id, { unit: lim.of(id), unitUse: use.unit(id), total: lim.total, totalUse: use.total }]));
}
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use };
