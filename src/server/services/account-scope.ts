/**
 * Phạm vi tài khoản: có tính năng làm việc (tổng quan, chấm, Cấp 1, quản trị…) hay chỉ bình chọn / không có gì.
 *  - Chỉ bình chọn (VD Ban Điều hành công trình): chỉ thấy màn hình Bình chọn.
 *  - Không được giao gì: không mở được tính năng nào.
 */
import { canAdmin, type Actor } from "@/lib/auth";
import { ADMIN_MODULES } from "@/config/admin-modules";
import { canSeeOverview } from "./access";
import { hasEssayAccess } from "./essay";
import { hasSiteKpiAccess } from "./site-kpi-sheets";
import { hasBchAccess } from "./bch-kpi-sheets";
import { hasBlockKpiAccess } from "./block-kpi-sheets";
import { isRepresentative } from "./proposals";
import { canManageLeaders } from "./leaders";
import { myVotes } from "./votes";

export async function hasWork(a: Actor) {
  if (a.isOwner || canManageLeaders(a) || ADMIN_MODULES.some((m) => canAdmin(a, m.key))) return true;
  const r = await Promise.all([canSeeOverview(a), hasEssayAccess(a), hasSiteKpiAccess(a), hasBchAccess(a), hasBlockKpiAccess(a), isRepresentative(a)]);
  return r.some(Boolean);
}

/** Trang đích khi không xem được Tổng quan */
export async function fallbackHome(a: Actor) {
  if ((await myVotes(a)).length) return "/binh-chon";
  return (await hasWork(a)) ? "/huong-dan" : "/khong-co-tinh-nang";
}
