/** QUÁ HẠN NỘP (hạn đề xuất & chấm Cấp 1 của đợt) — chỉ CẢNH BÁO, không khoá: Cấp 1 vẫn chấm và gửi được đến khi quản trị Đóng đề xuất. */
import { EvalStatus, PeriodStatus } from "@prisma/client";
import { BLOCK_KPI_ENABLED } from "@/config/features";
import { prisma } from "@/lib/db";
import { canAdmin, type Actor } from "@/lib/auth";
import { periodScope } from "@/lib/demo";
import { isLevel2, isLevel3 } from "@/lib/levels";

const TODO = { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] };
export type Late = { period: string; deadline: Date; days: number; people: { id: string; name: string; sheets: number; lists: number }[] };

/** Đợt đang mở đã quá hạn nộp: ai còn phiếu KPI / danh sách đề xuất chưa gửi BKS. onlyMe = chỉ phần của chính mình */
export async function lateWork(actor: Actor, onlyMe: boolean, now = new Date()): Promise<Late[]> {
  if (!onlyMe && !isLevel2(actor) && !isLevel3(actor) && !canAdmin(actor, "dot-xet")) return [];
  const ps = await prisma.period.findMany({ where: { status: PeriodStatus.OPEN, paused: false, submitDeadline: { lt: now }, ...periodScope(actor) }, select: { id: true, name: true, submitDeadline: true }, orderBy: { startDate: "desc" } });
  if (!ps.length) return [];
  const w = { periodId: { in: ps.map((p) => p.id) }, status: TODO };
  const me = actor.id;
  const [site, block, bch, essay, lists] = await Promise.all([
    prisma.siteKpiSheet.findMany({ where: { ...w, ...(onlyMe ? { preparerId: me } : {}) }, select: { periodId: true, preparerId: true } }),
    BLOCK_KPI_ENABLED ? prisma.blockKpiSheet.findMany({ where: { ...w, ...(onlyMe ? { preparerId: me } : {}) }, select: { periodId: true, preparerId: true } }) : [],
    prisma.bchKpiSheet.findMany({ where: { ...w, ...(onlyMe ? { assessorIds: { has: me } } : {}) }, select: { periodId: true, assessorIds: true } }),
    prisma.essaySheet.findMany({ where: { ...w, ...(onlyMe ? { assessorIds: { has: me } } : {}) }, select: { periodId: true, assessorIds: true } }),
    prisma.nominationList.findMany({ where: { periodId: w.periodId, status: { in: ["DRAFT", "RETURNED"] }, items: { some: {} }, ...(onlyMe ? { proposerId: me } : {}) }, select: { periodId: true, proposerId: true } }),
  ]);
  const by = new Map<string, Map<string, { sheets: number; lists: number }>>();
  const add = (pid: string, uid: string, k: "sheets" | "lists") => {
    if (!uid || (onlyMe && uid !== me)) return;
    const m = by.get(pid) ?? new Map<string, { sheets: number; lists: number }>(); by.set(pid, m);
    const x = m.get(uid) ?? { sheets: 0, lists: 0 }; x[k]++; m.set(uid, x);
  };
  for (const s of [...site, ...block]) add(s.periodId, s.preparerId, "sheets");
  for (const s of [...bch, ...essay]) for (const id of s.assessorIds) add(s.periodId, id, "sheets");
  for (const l of lists) add(l.periodId, l.proposerId, "lists");
  const names = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set([...by.values()].flatMap((m) => [...m.keys()]))] } }, select: { id: true, fullName: true } })).map((u) => [u.id, u.fullName]));
  return ps.flatMap((p) => {
    const people = [...(by.get(p.id) ?? [])].map(([id, x]) => ({ id, name: names.get(id) ?? "—", ...x })).sort((a, b) => b.sheets + b.lists - a.sheets - a.lists || a.name.localeCompare(b.name, "vi"));
    return people.length ? [{ period: p.name, deadline: p.submitDeadline, days: Math.ceil((+now - +p.submitDeadline) / 86400_000), people }] : [];
  });
}

/** "2 phiếu đánh giá và 1 danh sách đề xuất" */
export const lateText = (x: { sheets: number; lists: number }) => [x.sheets && `${x.sheets} phiếu đánh giá`, x.lists && `${x.lists} danh sách đề xuất`].filter(Boolean).join(" và ");
