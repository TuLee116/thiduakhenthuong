/**
 * PHẠM VI XEM theo vai trò (quy trình đại diện đơn vị – 3 cấp):
 *  - Toàn bộ: chủ hệ thống, quản trị, HĐQT, Cấp 2 – Ban Kiểm soát, Cấp 3 – Ban Lãnh đạo, Xem báo cáo.
 *  - Đại diện đơn vị (Cấp 1): chỉ cụm công trình / Khối-Ban được giao.
 */
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/auth";

export type ViewScope = { all: true } | { all: false; siteIds: string[]; blockIds: string[] };

export async function viewScope(actor: Pick<Actor, "id" | "seesAllResults">): Promise<ViewScope> {
  if (actor.seesAllResults) return { all: true };
  const reps = await prisma.unitRep.findMany({ where: { userId: actor.id } });
  return { all: false, siteIds: reps.filter((r) => r.unit === "SITE").map((r) => r.unitId), blockIds: reps.filter((r) => r.unit === "BLOCK").map((r) => r.unitId) };
}

/** Được xem Tổng quan / Báo cáo: người xem toàn bộ, hoặc đại diện có ít nhất 1 đơn vị */
export async function canSeeOverview(actor: Pick<Actor, "id" | "seesAllResults">) {
  const s = await viewScope(actor);
  return s.all || s.siteIds.length + s.blockIds.length > 0;
}

/** Trang mặc định sau đăng nhập */
export async function homeFor(actor: Pick<Actor, "id" | "seesAllResults">) {
  return (await canSeeOverview(actor)) ? "/tong-quan" : "/huong-dan";
}

/** Khớp nếu cấp bậc HOẶC chức vụ của người dùng nằm trong danh sách (dùng cho đối tượng bình chọn). Danh sách rỗng = không ai. */
export function matchesGradePosition(rule: { gradeIds: string[]; positionIds: string[] }, u: { gradeId: string; positionId: string }) {
  return rule.gradeIds.includes(u.gradeId) || rule.positionIds.includes(u.positionId);
}
