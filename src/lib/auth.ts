import { Role, type Prisma } from "@prisma/client";
import { cookies, headers } from "next/headers";
import { moduleForPath, type AdminModule } from "@/config/admin-modules";
import { cache } from "react";
import { prisma } from "./db";
import { env } from "./env";
import { AppError, forbidden } from "./errors";
import { SESSION_COOKIE, readSession } from "./session";

export type Actor = {
  id: string;
  code: string;
  email: string | null;
  fullName: string;
  roles: Set<Role>;
  sessionId: string;
  mustChangePassword: boolean;
  mfaVerified: boolean;
  mfaEnabled: boolean;
  /** Chủ hệ thống: mọi mục Quản trị */
  isOwner: boolean;
  /** Các mục Quản trị được cấp */
  adminModules: Set<string>;
  /** Tài khoản MÔ PHỎNG — chỉ thấy đợt xét mô phỏng */
  isDemo?: boolean;
  /** Xem TOÀN BỘ kết quả / báo cáo tổng thể: chủ hệ thống, quản trị, HĐQT, Cấp 2 – BKS, Cấp 3 – Ban Lãnh đạo, Xem báo cáo */
  seesAllResults?: boolean;
};

type UserWithAuth = Prisma.UserGetPayload<{ include: { roles: true; adminGrants: true } }>;

/** Vai trò xem toàn bộ kết quả (báo cáo tổng thể); đại diện đơn vị (Cấp 1) chỉ xem đơn vị được giao */
export const WIDE_ROLES: Role[] = [Role.ADMIN, Role.BOARD, Role.INSPECTOR, Role.FINALIZER, Role.REPORT_VIEWER];
export function computeSeesAllResults(u: { isOwner: boolean }, roles: Set<Role>) {
  return u.isOwner || WIDE_ROLES.some((r) => roles.has(r));
}

export async function loadActor(userId: string, session: { id: string; mfaVerified: boolean }, preloaded?: UserWithAuth): Promise<Actor | null> {
  const u = preloaded ?? (await prisma.user.findUnique({ where: { id: userId }, include: { roles: true, adminGrants: true } }));
  if (!u || !u.active) return null;
  const roles = new Set<Role>(u.roles.map((r) => r.role));
  roles.add(Role.EMPLOYEE);
  const seesAllResults = computeSeesAllResults(u, roles);
  return {
    seesAllResults,
    id: u.id,
    code: u.code,
    email: u.email,
    fullName: u.fullName,
    roles,
    sessionId: session.id,
    mustChangePassword: u.isTempPassword,
    mfaVerified: session.mfaVerified,
    mfaEnabled: u.mfaEnabled,
    isOwner: u.isOwner,
    adminModules: new Set(u.adminGrants.map((g) => g.module)),
    isDemo: u.isDemo,
  };
}

/** Lấy người dùng hiện tại (đã cache theo request). null nếu chưa đăng nhập. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = await readSession(token);
  if (!s) return null;
  return loadActor(s.userId, s, s.user);
});

/** Bắt buộc đăng nhập và đã đổi mật khẩu tạm (trừ khi allowTemp) */
export async function requireActor(opts: { allowTemp?: boolean } = {}) {
  const a = await getActor();
  if (!a) throw new AppError("UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  if (a.mustChangePassword && !opts.allowTemp)
    throw new AppError("MUST_CHANGE_PASSWORD", "Bạn cần đổi mật khẩu trước khi sử dụng hệ thống.");
  return a;
}



/** Quyền quản trị: vai trò ADMIN + MFA (khi bật ADMIN_MFA_REQUIRED) */
export function assertAdmin(a: Actor) {
  if (!a.roles.has(Role.ADMIN)) throw forbidden("Chức năng chỉ dành cho chủ quản trị");
  if (env.adminMfaRequired && !a.mfaVerified)
    throw new AppError("MFA_REQUIRED", "Cần xác thực hai lớp (MFA) để dùng chức năng quản trị");
}

/** Được mở mục Quản trị: chủ hệ thống, hoặc có vai trò quản trị + được cấp mục đó */
/** Nhập / xuất Excel phiếu đánh giá (phiếu chi tiết, tổng hợp, báo cáo): chỉ quản trị — người chấm/duyệt nhập trên hệ thống */
export const canExcel = (a: Actor) => canAdmin(a, "any");
export function assertExcel(a: Actor) {
  if (!canExcel(a)) throw forbidden("Nhập / xuất Excel phiếu đánh giá chỉ dành cho quản trị — vui lòng nhập trực tiếp trên hệ thống");
}

export function canAdmin(a: Actor, need: AdminModule | "any" | "owner") {
  if (a.isOwner) return true;
  if (!a.roles.has(Role.ADMIN) || need === "owner") return false;
  return need === "any" ? a.adminModules.size > 0 : a.adminModules.has(need);
}

/**
 * Quyền quản trị theo trang/API đang gọi (đường dẫn do middleware gắn vào header x-tdkt-path).
 * Truyền `need` để kiểm tra một mục cụ thể.
 */
export async function requireAdmin(need?: AdminModule | "any" | "owner") {
  const a = await requireActor();
  assertAdmin(a);
  const req = need ?? moduleForPath((await headers()).get("x-tdkt-path"));
  if (!canAdmin(a, req)) throw forbidden("Bạn chưa được cấp quyền mục quản trị này. Liên hệ chủ hệ thống.");
  return a;
}

/** Quản trị đợt xét (chủ hệ thống / được giao mục Đợt xét): mở mọi phiếu để hỗ trợ — quản trị mục khác (Tài khoản, Tổ chức…) không */
export const viewAdmin = (a: Actor) => canAdmin(a, "dot-xet");
