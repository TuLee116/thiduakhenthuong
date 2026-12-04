import { Role } from "@prisma/client";

/** Màn hình mặc định sau đăng nhập theo vai trò.
 *  HĐQT (CT/PCT HĐQT) chỉ xem kết quả → vào thẳng Tổng quan, không qua màn chọn khối / màn đánh giá. */
export const BOARD_HOME = "/tong-quan";
export function homeFor(roles: Iterable<Role>): string | null {
  for (const r of roles) if (r === Role.BOARD) return BOARD_HOME;
  return null;
}
