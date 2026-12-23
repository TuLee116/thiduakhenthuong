/**
 * PHẠM VI XEM theo vai trò (quy trình đại diện đơn vị – 3 cấp):
 *  - Toàn bộ: chủ hệ thống, quản trị, HĐQT, Cấp 2 – Ban Kiểm soát, Cấp 3 – Ban Lãnh đạo, Xem báo cáo.
 *  - Người chấm cá nhân (Cấp 1): CHỈ CBNV được phân công cho mình (assigned = số người).
 *  - Đại diện đơn vị: phiếu tập thể của cụm công trình / Khối-Ban được giao (KPI cụm, tập thể phòng ban).
 */
import { cache } from "react";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/auth";

export type ViewScope = { all: true } | { all: false; siteIds: string[]; blockIds: string[]; assigned: number };

/** Đọc 1 lần cho mỗi lượt tải trang (khung menu, trang và báo cáo cùng dùng) */
export const viewScope = cache(async (actor: Pick<Actor, "id" | "seesAllResults">): Promise<ViewScope> => {
  if (actor.seesAllResults) return { all: true };
  const [reps, assigned] = await Promise.all([prisma.unitRep.findMany({ where: { userId: actor.id } }), prisma.evalAssign.count({ where: { evaluatorId: actor.id } })]);
  return { all: false, siteIds: reps.filter((r) => r.unit === "SITE").map((r) => r.unitId), blockIds: reps.filter((r) => r.unit === "BLOCK").map((r) => r.unitId), assigned };
});

/** Được xem Tổng quan / Báo cáo: người xem toàn bộ, đại diện có ít nhất 1 đơn vị, hoặc người chấm có CBNV được phân công */
export async function canSeeOverview(actor: Pick<Actor, "id" | "seesAllResults">) {
  const s = await viewScope(actor);
  return s.all || s.siteIds.length + s.blockIds.length + s.assigned > 0;
}

/** Giải được xem ở Tổng quan / Kết quả đánh giá: xem toàn bộ → cả 4; còn lại chỉ giải có phiếu mình chấm
 *  (cụm được giao → Giải 1 · Khối-Ban được giao → Giải 2, 4 · CBNV được phân công → Giải 3, 4) */
export function mucOf(s: ViewScope): ("cum" | "pb" | "ct" | "vp")[] {
  if (s.all) return ["cum", "pb", "ct", "vp"];
  return [...(s.siteIds.length ? ["cum" as const] : []), ...(s.blockIds.length ? ["pb" as const] : []), ...(s.assigned ? ["ct" as const] : []), ...(s.blockIds.length || s.assigned ? ["vp" as const] : [])];
}

/**
 * Giải hiện ở Tổng quan / Kết quả đánh giá cho người KHÔNG xem toàn bộ (Cấp 1): chỉ giải có người mình chấm —
 * CBNV công trường (có cụm / công trình / nơi làm việc Khu vực) → Giải 3 · CBNV văn phòng → Giải 4 ·
 * đại diện cụm → Giải 1 · đại diện Khối-Ban → Giải 2 (và 4 khi chấm tự luận tập thể / cá nhân văn phòng).
 */
export async function mucFor(actor: Pick<Actor, "id" | "seesAllResults">) {
  const s = await viewScope(actor);
  if (s.all) return mucOf(s);
  const ids = s.assigned ? (await prisma.evalAssign.findMany({ where: { evaluatorId: actor.id }, select: { userId: true } })).map((x) => x.userId) : [];
  const us = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { siteId: true, location: { select: { type: true } }, _count: { select: { projects: true } } } }) : [];
  const site = (u: (typeof us)[number]) => !!u.siteId || u._count.projects > 0 || u.location.type === "CLUSTER";
  const essay = s.blockIds.length ? 0 : await prisma.essaySheet.count({ where: { subjectType: "USER", OR: [{ assessorId: actor.id }, { assessorIds: { has: actor.id } }] } });
  return [
    ...(s.siteIds.length ? ["cum" as const] : []),
    ...(s.blockIds.length ? ["pb" as const] : []),
    ...(us.some(site) ? ["ct" as const] : []),
    ...(s.blockIds.length || us.some((u) => !site(u)) || essay ? ["vp" as const] : []),
  ];
}

/** Trang mặc định sau đăng nhập */
export async function homeFor(actor: Pick<Actor, "id" | "seesAllResults">) {
  return (await canSeeOverview(actor)) ? "/tong-quan" : "/huong-dan";
}

/** Khớp nếu cấp bậc HOẶC chức vụ của người dùng nằm trong danh sách (dùng cho đối tượng bình chọn). Danh sách rỗng = không ai. */
export function matchesGradePosition(rule: { gradeIds: string[]; positionIds: string[] }, u: { gradeId: string; positionId: string }) {
  return rule.gradeIds.includes(u.gradeId) || rule.positionIds.includes(u.positionId);
}
