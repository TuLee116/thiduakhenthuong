import { Role, type Prisma } from "@prisma/client";
import { authenticator } from "otplib";
import { prisma } from "@/lib/db";
import { loginId, normalizeEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { AppError, forbidden, invalid, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { dummyVerify, generateTempPassword, hashPassword, validateNewPassword, verifyPassword } from "@/lib/password";
import { checkThrottle, clearThrottle, hitThrottle } from "@/lib/throttle";
import { revokeUserSessions } from "@/lib/session";
import { assertAdmin, type Actor } from "@/lib/auth";

const ACCOUNT_LIMIT = 5; // sai 5 lần → khóa 15 phút
const IP_LIMIT = 30; // 30 lần sai/15 phút/IP
const WINDOW_MIN = 15;

export type LoginResult = { userId: string; mustChangePassword: boolean; needMfa: boolean };

/**
 * Đăng nhập bằng email hoặc ID (tiền tố trước "@", tự thêm đuôi công ty mặc định).
 * Không tìm thấy email → thử mã nội bộ (tài khoản cũ chưa có email). Thông báo lỗi chung.
 */
export async function login(code: string, password: string, ip: string | null): Promise<LoginResult> {
  const normCode = normalizeEmail(code);
  const accKey = `acc:${normCode}`;
  const ipKey = `ip:${ip ?? "unknown"}`;
  await checkThrottle(accKey, ACCOUNT_LIMIT);
  await checkThrottle(ipKey, IP_LIMIT);

  const user =
    (await prisma.user.findUnique({ where: { email: normCode }, include: { roles: true } })) ??
    (code.includes("@") ? null : await prisma.user.findUnique({ where: { code: code.trim().toUpperCase() }, include: { roles: true } }));
  const fail = async (msg = "ID đăng nhập hoặc mật khẩu không đúng") => {
    await hitThrottle(accKey, WINDOW_MIN);
    await hitThrottle(ipKey, WINDOW_MIN);
    await audit({ actorId: user?.id ?? null, action: "auth.login_failed", entityType: "User", entityId: user?.id, after: { code: normCode }, ip });
    throw new AppError("UNAUTHENTICATED", msg);
  };

  if (!user || !user.passwordHash) {
    await dummyVerify(password);
    return fail();
  }
  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) return fail();
  if (!user.active) return fail("Tài khoản đang bị khóa. Liên hệ quản trị.");
  if (user.isTempPassword && user.tempPasswordExpires && user.tempPasswordExpires < new Date())
    return fail("Mật khẩu tạm đã hết hạn. Liên hệ quản trị để cấp lại.");

  await clearThrottle(accKey);
  await clearThrottle(`acc:${user.code}`);
  if (user.email) await clearThrottle(`acc:${user.email}`);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0 } });
  await audit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id, ip });
  const isAdmin = user.roles.some((r) => r.role === Role.ADMIN);
  return { userId: user.id, mustChangePassword: user.isTempPassword, needMfa: isAdmin && env.adminMfaRequired };
}

export async function changePassword(actor: Actor, current: string, next: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!user.passwordHash || !(await verifyPassword(user.passwordHash, current)))
    throw invalid("Mật khẩu hiện tại không đúng");
  validateNewPassword(next, user.code);
  if (current === next) throw invalid("Mật khẩu mới phải khác mật khẩu hiện tại");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(next),
      isTempPassword: false,
      tempPasswordExpires: null,
      passwordChangedAt: new Date(),
    },
  });
  await revokeUserSessions(user.id, actor.sessionId); // đăng xuất các thiết bị khác
  await audit({ actorId: actor.id, action: "auth.password_changed", entityType: "User", entityId: actor.id });
}

/** Cấp (hoặc cấp lại) mật khẩu tạm. Trả về mật khẩu dạng rõ DUY NHẤT một lần để hiển thị. */
export async function issueTempCredential(admin: Actor, userId: string, reason?: string) {
  assertAdmin(admin);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound();
  const temp = generateTempPassword();
  const expires = new Date(Date.now() + env.tempPasswordHours * 3600_000);
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(temp),
      isTempPassword: true,
      tempPasswordExpires: expires,
      credentialIssuedAt: new Date(),
      lockedUntil: null,
    },
  });
  await revokeUserSessions(userId);
  await clearThrottle(`acc:${user.code}`);
  if (user.email) await clearThrottle(`acc:${user.email}`);
  await audit({
    actorId: admin.id,
    action: user.passwordHash ? "account.temp_reissued" : "account.temp_issued",
    entityType: "User",
    entityId: userId,
    after: { expires },
    reason: reason ?? null,
  });
  return { email: user.email, loginId: loginId(user.email), code: user.code, fullName: user.fullName, tempPassword: temp, expires };
}

export async function setActive(admin: Actor, userId: string, active: boolean, reason: string) {
  assertAdmin(admin);
  if (userId === admin.id && !active) throw invalid("Không thể tự khóa tài khoản của mình");
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { active: true } });
  if (!before) throw notFound();
  await prisma.user.update({ where: { id: userId }, data: { active } });
  if (!active) await revokeUserSessions(userId);
  await audit({ actorId: admin.id, action: active ? "account.activated" : "account.deactivated", entityType: "User", entityId: userId, before, after: { active }, reason });
}

export type RoleScopeInput = { roles: Role[]; scopes: { role: Role; allDepartments: boolean; departmentIds: string[] }[] };

export async function setRoles(admin: Actor, userId: string, input: RoleScopeInput, reason: string) {
  assertAdmin(admin);
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { roles: true, scopes: true } });
  if (!user) throw notFound();
  // Quyền quản trị cấp tại "Phân quyền quản trị" (chủ hệ thống) — ở đây giữ nguyên trạng thái hiện có
  const roles: Role[] = [...new Set(input.roles.filter((r) => r !== Role.EMPLOYEE && r !== Role.ADMIN))];
  if (user.roles.some((r) => r.role === Role.ADMIN)) roles.push(Role.ADMIN);
  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({ where: { userId } });
    await tx.userScope.deleteMany({ where: { userId } });
    if (roles.length) await tx.userRole.createMany({ data: roles.map((role) => ({ userId, role })) });
    const scopeRows: Prisma.UserScopeCreateManyInput[] = [];
    for (const s of input.scopes) {
      if (!roles.includes(s.role)) continue;
      if (s.allDepartments) scopeRows.push({ userId, role: s.role, allDepartments: true });
      else for (const d of new Set(s.departmentIds)) scopeRows.push({ userId, role: s.role, departmentId: d });
    }
    if (scopeRows.length) await tx.userScope.createMany({ data: scopeRows });
    await audit(
      {
        actorId: admin.id,
        action: "account.roles_changed",
        entityType: "User",
        entityId: userId,
        before: { roles: user.roles.map((r) => r.role), scopes: user.scopes },
        after: { roles, scopes: scopeRows },
        reason,
      },
      tx,
    );
  });
  await revokeUserSessions(userId); // buộc đăng nhập lại để áp quyền mới
}

export type AccountStatus = "NOT_ISSUED" | "TEMP_VALID" | "TEMP_EXPIRED" | "CHANGED";
export function accountStatus(u: { passwordHash: string | null; isTempPassword: boolean; tempPasswordExpires: Date | null }): AccountStatus {
  if (!u.passwordHash) return "NOT_ISSUED";
  if (!u.isTempPassword) return "CHANGED";
  return u.tempPasswordExpires && u.tempPasswordExpires < new Date() ? "TEMP_EXPIRED" : "TEMP_VALID";
}
export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  NOT_ISSUED: "Chưa cấp",
  TEMP_VALID: "Mã tạm còn hạn",
  TEMP_EXPIRED: "Mã tạm hết hạn",
  CHANGED: "Đã đổi mật khẩu",
};

export async function listAccounts(
  admin: Actor,
  q: { search?: string; departmentId?: string; status?: AccountStatus; active?: string; page?: number },
) {
  assertAdmin(admin);
  const where: Prisma.UserWhereInput = {};
  if (q.search) where.OR = [
    { fullName: { contains: q.search.trim(), mode: "insensitive" } },
    { email: { contains: q.search.trim(), mode: "insensitive" } },
    { code: { equals: q.search.trim(), mode: "insensitive" } },
  ];
  if (q.departmentId) where.departmentId = q.departmentId;
  if (q.active === "1") where.active = true;
  if (q.active === "0") where.active = false;
  const now = new Date();
  if (q.status === "NOT_ISSUED") where.passwordHash = null;
  if (q.status === "CHANGED") where.isTempPassword = false;
  if (q.status === "TEMP_VALID") Object.assign(where, { passwordHash: { not: null }, isTempPassword: true, tempPasswordExpires: { gte: now } });
  if (q.status === "TEMP_EXPIRED") Object.assign(where, { passwordHash: { not: null }, isTempPassword: true, tempPasswordExpires: { lt: now } });
  const page = Math.max(1, q.page ?? 1);
  const take = 50;
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }, { id: "asc" }],
      skip: (page - 1) * take,
      take,
      include: { department: true, position: true, grade: true, location: true, site: true, roles: true, scopes: true },
    }),
  ]);
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / take)),
    offset: (page - 1) * take,
    rows: rows.map((u) => ({
      id: u.id,
      code: u.code,
      fullName: u.fullName,
      email: u.email,
      loginId: u.email ? loginId(u.email) : u.code,
      note: u.note,
      department: u.department.name,
      position: u.position.name,
      grade: u.grade.code,
      location: u.site ? `${u.location.name} → ${u.site.name}` : u.location.name,
      active: u.active,
      roles: u.roles.map((r) => r.role),
      scopes: u.scopes.map((s) => ({ role: s.role, allDepartments: s.allDepartments, departmentId: s.departmentId })),
      status: accountStatus(u),
      tempPasswordExpires: u.tempPasswordExpires,
      lastLoginAt: u.lastLoginAt,
    })),
  };
}

// ── MFA (TOTP) cho quản trị ──

export async function mfaSetup(actor: Actor) {
  if (!actor.roles.has(Role.ADMIN)) throw forbidden();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (user.mfaEnabled) throw invalid("MFA đã được kích hoạt");
  const secret = authenticator.generateSecret();
  await prisma.user.update({ where: { id: actor.id }, data: { mfaSecret: secret } });
  return { secret, uri: authenticator.keyuri(user.code, "Thi dua khen thuong", secret) };
}

export async function mfaVerify(actor: Actor, otp: string, ip: string | null) {
  if (!actor.roles.has(Role.ADMIN)) throw forbidden();
  const key = `mfa:${actor.id}`;
  await checkThrottle(key, 5);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!user.mfaSecret || !authenticator.check(otp.replace(/\s/g, ""), user.mfaSecret)) {
    await hitThrottle(key, WINDOW_MIN);
    throw invalid("Mã xác thực không đúng");
  }
  await clearThrottle(key);
  await prisma.$transaction([
    prisma.user.update({ where: { id: actor.id }, data: { mfaEnabled: true } }),
    prisma.session.update({ where: { id: actor.sessionId }, data: { mfaVerified: true } }),
  ]);
  await audit({ actorId: actor.id, action: user.mfaEnabled ? "auth.mfa_verified" : "auth.mfa_enabled", entityType: "User", entityId: actor.id, ip });
}
