/**
 * GIẢI CÁ NHÂN KHÁC — BTH tự gom từ BTH đề xuất của mọi Cấp 1 (Công trình + Phòng/Ban) trong đợt:
 * mọi người được chọn danh hiệu PHỤ (khác Xuất sắc / Tốt) ở "Danh hiệu đề xuất". Không nhập tay — đổi ở BTH Cấp 1 là tự cập nhật.
 * Chỉ người xem toàn bộ (BKS, Lãnh đạo, HĐQT, quản trị, xem báo cáo) — Cấp 1 không thấy BTH của đơn vị khác.
 */
import { prisma } from "@/lib/db";
import { forbidden, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { assertSeePeriod } from "@/lib/demo";
import { viewScope } from "./access";
import { rankOf } from "./nominations";
import { awardTitles } from "./award-titles";

/** Danh hiệu chính (giải Cá nhân Công trình / Khối) — không thuộc Giải khác */
export const MAIN_AWARDS = ["XS", "TOT"];

export async function otherAwardTitles() {
  return (await awardTitles()).filter((t) => !MAIN_AWARDS.includes(t.code));
}

/** Số người theo từng danh hiệu phụ (ô Tổng quan) — tính theo người, không trùng kiêm nhiệm */
export async function otherAwardCounts(periodId: string) {
  const items = await prisma.nomination.findMany({ where: { list: { periodId }, award: { notIn: [...MAIN_AWARDS, ""] } }, select: { userId: true, award: true } });
  const m = new Map<string, Set<string>>();
  for (const i of items) m.set(i.award, (m.get(i.award) ?? new Set()).add(i.userId));
  return Object.fromEntries([...m].map(([k, v]) => [k, v.size])) as Record<string, number>;
}

type Op = { note: string | null; priority: number | null; reason: string | null };

export async function otherAwardBoard(actor: Actor, periodId: string) {
  if (!(await viewScope(actor)).all) throw forbidden("BTH Giải cá nhân khác dành cho Ban Kiểm soát, Ban Lãnh đạo, HĐQT và người xem báo cáo toàn công ty");
  const period = await prisma.period.findUnique({ where: { id: periodId } });
  if (!period) throw notFound("Đợt xét không tồn tại");
  assertSeePeriod(actor, period);
  const titles = await awardTitles();
  const items = await prisma.nomination.findMany({
    where: { list: { periodId }, award: { notIn: [...MAIN_AWARDS, ""] } },
    select: { id: true, userId: true, award: true, awardOther: true, priority: true, reviewNote: true, reviewPriority: true, reviewReason: true, finalNote: true, finalPriority: true, finalReason: true, createdAt: true, listId: true,
      list: { select: { unitType: true, unitId: true, proposerId: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  const uids = [...new Set(items.flatMap((i) => [i.userId, i.list.proposerId]))];
  const siteIds = [...new Set(items.filter((i) => i.list.unitType === "SITE").map((i) => i.list.unitId))];
  const blockIds = [...new Set(items.filter((i) => i.list.unitType === "BLOCK").map((i) => i.list.unitId))];
  const [users, sites, blocks, peers] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: uids } }, select: { id: true, fullName: true, titleText: true, tenureShort: true, position: { select: { name: true } }, grade: { select: { code: true } } } }),
    prisma.site.findMany({ where: { id: { in: siteIds } }, select: { id: true, name: true } }),
    prisma.block.findMany({ where: { id: { in: blockIds } }, select: { id: true, name: true } }),
    // Xếp hạng Cấp 1 tính trong cả BTH của người đề xuất (mọi danh hiệu)
    prisma.nomination.findMany({ where: { listId: { in: [...new Set(items.map((i) => i.listId))] } }, select: { id: true, listId: true, rank: true, createdAt: true } }),
  ]);
  const rankById = new Map<string, number>();
  for (const lid of new Set(peers.map((x) => x.listId))) for (const [id, r] of rankOf(peers.filter((x) => x.listId === lid))) rankById.set(id, r);
  const U = new Map(users.map((u) => [u.id, u]));
  const unitName = new Map([...sites, ...blocks].map((x) => [x.id, x.name]));
  // Gộp theo người + danh hiệu (kiêm nhiệm: nhiều Cấp 1 cùng đề xuất → 1 dòng, ghi đủ người đề xuất)
  const STAGE = ["DRAFT", "RETURNED", "SUBMITTED", "PENDING_FINAL", "FINALIZED"];
  const rows = new Map<string, { userId: string; award: string; name: string; position: string; grade: string; short: boolean; unitType: string; units: string[]; proposers: string[]; awardOther: string | null; priority: number | null; reviewNote: string | null; status: string;
    rank: number | null; cap1Priority: number | null; review: Op; final: Op }>();
  for (const i of items) {
    const k = `${i.userId}:${i.award}`;
    const u = U.get(i.userId);
    const unit = unitName.get(i.list.unitId) ?? "—";
    const by = U.get(i.list.proposerId)?.fullName ?? "—";
    const cur = rows.get(k);
    if (cur) {
      if (!cur.units.includes(unit)) cur.units.push(unit);
      if (!cur.proposers.includes(by)) cur.proposers.push(by);
      if (STAGE.indexOf(i.list.status) > STAGE.indexOf(cur.status)) cur.status = i.list.status; // lấy bước xa nhất
      continue;
    }
    rows.set(k, { userId: i.userId, award: i.award, name: u?.fullName ?? "—", position: u?.titleText || u?.position.name || "", grade: u?.grade.code ?? "", short: !!u?.tenureShort,
      unitType: i.list.unitType, units: [unit], proposers: [by], awardOther: i.awardOther, priority: i.finalPriority ?? i.reviewPriority ?? i.priority, reviewNote: i.finalNote ?? i.reviewNote, status: i.list.status,
      rank: i.list.unitType === "BLOCK" ? rankById.get(i.id) ?? null : null, cap1Priority: i.priority,
      review: { note: i.reviewNote, priority: i.reviewPriority, reason: i.reviewReason }, final: { note: i.finalNote, priority: i.finalPriority, reason: i.finalReason } });
  }
  const all = [...rows.values()];
  const groups = titles.filter((t) => !MAIN_AWARDS.includes(t.code) && (t.active || all.some((r) => r.award === t.code)))
    .map((t) => ({ code: t.code, name: t.name, short: t.short, rows: all.filter((r) => r.award === t.code).sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9) || a.grade.localeCompare(b.grade, "vi", { numeric: true }) || a.name.localeCompare(b.name, "vi")) }));
  // Danh hiệu đã xoá khỏi danh mục mà vẫn còn người
  const known = new Set(groups.map((g) => g.code));
  for (const code of new Set(all.map((r) => r.award).filter((c) => !known.has(c)))) groups.push({ code, name: code, short: code, rows: all.filter((r) => r.award === code) });
  return { period: { id: period.id, name: period.name, status: period.status }, groups, total: new Set(all.map((r) => r.userId)).size };
}
