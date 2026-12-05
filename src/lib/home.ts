import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";

/**
 * Màn hình mặc định sau đăng nhập / khi mở trang chủ.
 * HĐQT (CT/PCT HĐQT) và Ban Kiểm soát (người thuộc Khối/Ban mã "BKS", hoặc chủ hệ thống) → vào thẳng Tổng quan,
 * không qua màn chọn khối. Vai trò khác → theo trang người dùng đã chọn (null).
 */
export const OVERVIEW_HOME = "/tong-quan";
export const BKS_BLOCK_CODE = "BKS";

export function homeFor(u: { roles: Iterable<Role>; isOwner?: boolean; blockCode?: string | null }): string | null {
  for (const r of u.roles) if (r === Role.BOARD) return OVERVIEW_HOME;
  if (u.isOwner || u.blockCode === BKS_BLOCK_CODE) return OVERVIEW_HOME;
  return null;
}

/** Tra cứu vai trò, cờ chủ hệ thống và Khối/Ban của tài khoản rồi tính màn hình mặc định */
export async function homeForUser(userId: string): Promise<string | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { isOwner: true, roles: { select: { role: true } }, department: { select: { block: { select: { code: true } } } } },
  });
  if (!u) return null;
  return homeFor({ roles: u.roles.map((r) => r.role), isOwner: u.isOwner, blockCode: u.department?.block.code });
}
