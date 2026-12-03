import { Role, type Prisma } from "@prisma/client";
import { cookies } from "next/headers";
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
  /** Phạm vi phòng ban theo vai trò: "ALL" hoặc tập id phòng ban */
  scopes: Map<Role, "ALL" | Set<string>>;
  sessionId: string;
  mustChangePassword: boolean;
  mfaVerified: boolean;
  mfaEnabled: boolean;
};

type UserWithAuth = Prisma.UserGetPayload<{ include: { roles: true; scopes: true } }>;

export async function loadActor(userId: string, session: { id: string; mfaVerified: boolean }, preloaded?: UserWithAuth): Promise<Actor | null> {
  const u = preloaded ?? (await prisma.user.findUnique({ where: { id: userId }, include: { roles: true, scopes: true } }));
  if (!u || !u.active) return null;
  const roles = new Set<Role>(u.roles.map((r) => r.role));
  roles.add(Role.EMPLOYEE);
  const scopes = new Map<Role, "ALL" | Set<string>>();
  for (const s of u.scopes) {
    const cur = scopes.get(s.role);
    if (s.allDepartments || cur === "ALL") scopes.set(s.role, "ALL");
    else if (s.departmentId) {
      const set = (cur as Set<string>) ?? new Set<string>();
      set.add(s.departmentId);
      scopes.set(s.role, set);
    }
  }
  return {
    id: u.id,
    code: u.code,
    email: u.email,
    fullName: u.fullName,
    roles,
    scopes,
    sessionId: session.id,
    mustChangePassword: u.isTempPassword,
    mfaVerified: session.mfaVerified,
    mfaEnabled: u.mfaEnabled,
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

export function hasRole(a: Actor, r: Role) {
  return a.roles.has(r);
}

export function assertRole(a: Actor, ...rs: Role[]) {
  if (!rs.some((r) => a.roles.has(r))) throw forbidden();
}

/** Quyền quản trị: vai trò ADMIN + MFA (khi bật ADMIN_MFA_REQUIRED) */
export function assertAdmin(a: Actor) {
  if (!a.roles.has(Role.ADMIN)) throw forbidden("Chức năng chỉ dành cho chủ quản trị");
  if (env.adminMfaRequired && !a.mfaVerified)
    throw new AppError("MFA_REQUIRED", "Cần xác thực hai lớp (MFA) để dùng chức năng quản trị");
}

export async function requireAdmin() {
  const a = await requireActor();
  assertAdmin(a);
  return a;
}

/** Phạm vi phòng ban hợp nhất cho các vai trò chỉ định */
export function deptScope(a: Actor, ...rs: Role[]): "ALL" | Set<string> {
  if (a.roles.has(Role.BOARD)) return "ALL"; // HĐQT xem toàn công ty
  const out = new Set<string>();
  for (const r of rs) {
    if (!a.roles.has(r)) continue;
    const s = a.scopes.get(r);
    if (s === "ALL") return "ALL";
    s?.forEach((d) => out.add(d));
  }
  return out;
}
