import type { Prisma } from "@prisma/client";
import { canAdmin, type Actor } from "./auth";
import { forbidden } from "./errors";

/**
 * Cách ly dữ liệu MÔ PHỎNG (Quản trị → Mô phỏng đợt xét).
 * Đợt mô phỏng = isDemo VÀ mã bắt đầu "MP-" (chỉ bộ mô phỏng tạo) — khác đợt "minh họa" do quản trị tự đánh dấu.
 *  - tài khoản mô phỏng chỉ thấy đợt mô phỏng;
 *  - người dùng thật (không phải quản trị) không thấy đợt mô phỏng;
 *  - quản trị thấy tất cả.
 */
export const SIM_PREFIX = "MP-";
type P = { isDemo: boolean; code: string };
type A = Pick<Actor, "isDemo" | "isOwner" | "roles" | "adminModules">;

export const isSimPeriod = (p: P) => p.isDemo && p.code.startsWith(SIM_PREFIX);
const SIM_WHERE: Prisma.PeriodWhereInput = { isDemo: true, code: { startsWith: SIM_PREFIX } };

export function periodScope(a: A): Prisma.PeriodWhereInput {
  if (a.isDemo) return SIM_WHERE;
  if (canAdmin(a as Actor, "any")) return {};
  return { NOT: SIM_WHERE };
}

export function canSeePeriod(a: A, p: P) {
  if (a.isDemo) return isSimPeriod(p);
  if (canAdmin(a as Actor, "any")) return true;
  return !isSimPeriod(p);
}

export function assertSeePeriod(a: A, p: P | null) {
  if (p && !canSeePeriod(a, p)) throw forbidden("Không có quyền xem đợt xét này");
}
