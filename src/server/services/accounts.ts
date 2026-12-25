import { purgeLegacyHiddenUsers, purgeUsers } from "./purge";
import { createHash, randomBytes } from "crypto";
import { mailConfigured, sendMail } from "@/lib/mailer";
import { Role, type Prisma } from "@prisma/client";
import { authenticator } from "otplib";
import { prisma } from "@/lib/db";
import { EMAIL_RE, loginId, normalizeEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { AppError, forbidden, invalid, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { dummyVerify, generateTempPassword, hashPassword, validateNewPassword, verifyPassword } from "@/lib/password";
import { checkThrottle, clearThrottle, hitThrottle } from "@/lib/throttle";
import { revokeUserSessions } from "@/lib/session";
import { assertAdmin, type Actor } from "@/lib/auth";
import { projectShares, workParts } from "@/lib/work-parts";
import { syncBchParts } from "./bch-parts";

const ACCOUNT_LIMIT = 5; // sai 5 lần → khóa 15 phút
const IP_LIMIT = 100; // 100 lần sai/15 phút/IP — cả văn phòng chung 1 IP, không khoá nhầm cả công ty (mỗi tài khoản vẫn khoá sau 5 lần)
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

  // Lần đầu đăng nhập: chỉ nhập ID, để trống mật khẩu → vào đặt mật khẩu (tài khoản chưa tự đặt mật khẩu lần nào; không áp cho quản trị)
  // Mã tự sinh NV00001… đoán được → không cho vào lần đầu không mật khẩu bằng mã này; phải có email (ID đăng nhập) trước
  const guessable = !!user && !user.email && /^NV\d+$/.test(user.code);
  const firstTime = !password && user && !guessable && isFirstLogin(user);
  if (!firstTime) {
    if (!password) {
      if (user && !user.active) return fail("Tài khoản đang bị khóa. Liên hệ quản trị.");
      return fail("Nhập mật khẩu. (Chỉ lần đầu đăng nhập mới được để trống mật khẩu — tài khoản này đã kích hoạt hoặc là tài khoản quản trị.)");
    }
    if (!user || !user.passwordHash) {
      await dummyVerify(password);
      return fail();
    }
    const ok = await verifyPassword(user.passwordHash, password);
    if (!ok) return fail();
    if (!user.active) return fail("Tài khoản đang bị khóa. Liên hệ quản trị.");
    if (user.isTempPassword && user.passwordChangedAt && user.tempPasswordExpires && user.tempPasswordExpires < new Date())
      return fail("Mật khẩu tạm đã hết hạn. Liên hệ quản trị để cấp lại.");
  }
  if (!user) return fail();
  // Mọi tài khoản đang hoạt động đều đăng nhập được, cùng quy tắc lần đầu; vào rồi chỉ thấy tính năng được giao (account-scope.ts)
  if (firstTime) await audit({ actorId: user.id, action: "auth.first_login", entityType: "User", entityId: user.id, ip });

  await clearThrottle(accKey);
  await clearThrottle(`acc:${user.code}`);
  if (user.email) await clearThrottle(`acc:${user.email}`);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0 } });
  await audit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id, ip });
  const isAdmin = user.roles.some((r) => r.role === Role.ADMIN);
  return { userId: user.id, mustChangePassword: user.isTempPassword, needMfa: isAdmin && env.adminMfaRequired };
}

/** Chưa tự đặt mật khẩu lần nào (tài khoản mới) → lần đầu chỉ cần ID. Không áp cho chủ hệ thống / quản trị. */
export function isFirstLogin(u: { active: boolean; isTempPassword: boolean; passwordChangedAt: Date | null; firstLoginUntil?: Date | null; isOwner: boolean; roles: { role: Role }[] }) {
  // Cấp lại đăng nhập (quên mật khẩu) có hạn: quá hạn → gửi yêu cầu lại
  if (u.firstLoginUntil && u.firstLoginUntil < new Date()) return false;
  return u.active && u.isTempPassword && !u.passwordChangedAt && !u.isOwner && !u.roles.some((r) => r.role === Role.ADMIN);
}

export async function changePassword(actor: Actor, current: string, next: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  // Đang dùng mật khẩu tạm / lần đầu: phiên đăng nhập đã xác thực → không hỏi lại mật khẩu cũ
  if (!user.isTempPassword && (!user.passwordHash || !(await verifyPassword(user.passwordHash, current))))
    throw invalid("Mật khẩu hiện tại không đúng");
  validateNewPassword(next, user.code);
  if (!user.isTempPassword && current === next) throw invalid("Mật khẩu mới phải khác mật khẩu hiện tại");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(next),
      isTempPassword: false,
      tempPasswordExpires: null,
      passwordChangedAt: new Date(),
      firstLoginUntil: null,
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

/**
 * Reset mật khẩu: đưa tài khoản về trạng thái "Chưa kích hoạt" — lần đăng nhập tới chỉ nhập ID, để trống mật khẩu, rồi tự đặt mật khẩu mới.
 * Xoá mật khẩu cũ, thu hồi mọi phiên, gỡ khoá do đăng nhập sai. Không áp cho tài khoản quản trị (quản trị không có đăng nhập lần đầu → dùng Cấp mã tạm).
 */
export async function resetToFirstLogin(admin: Actor, userId: string, reason: string) {
  assertAdmin(admin);
  if (!reason.trim()) throw invalid("Cần nhập lý do reset");
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { roles: true } });
  if (!user || user.deletedAt) throw notFound();
  if (user.id === admin.id) throw invalid("Không tự reset mật khẩu của chính mình — dùng Đổi mật khẩu");
  if (user.isOwner || user.roles.some((r) => r.role === Role.ADMIN)) throw invalid("Tài khoản quản trị không đăng nhập lần đầu bằng ID — dùng “Cấp mã tạm”");
  if (!user.active) throw invalid("Tài khoản đang khóa — mở khóa trước");
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: null, isTempPassword: true, passwordChangedAt: null, tempPasswordExpires: null, firstLoginUntil: null, lockedUntil: null, failedLogins: 0 },
  });
  await revokeUserSessions(userId);
  await clearThrottle(`acc:${user.code}`);
  if (user.email) await clearThrottle(`acc:${user.email}`);
  await audit({ actorId: admin.id, action: "account.password_reset_first_login", entityType: "User", entityId: userId, reason: reason.trim() });
  return { ok: true, loginId: loginId(user.email), fullName: user.fullName };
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

/** Sửa thông tin tài khoản: họ tên, email (ID đăng nhập), chức vụ, cấp bậc, phòng ban, ghi chú */
export async function updateProfile(admin: Actor, userId: string, input: { fullName: string; email: string | null; code?: string; positionId: string; gradeId: string; departmentId: string; note?: string | null }) {
  assertAdmin(admin);
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true, email: true, code: true, positionId: true, gradeId: true, departmentId: true, note: true } });
  if (!before) throw notFound();
  const email = normalizeEmail(input.email) || null;
  if (email && !EMAIL_RE.test(email)) throw invalid("Email không hợp lệ");
  const code = input.code?.trim() || before.code; // mã nội bộ: công ty không dùng mã NV — giữ nguyên
  const [dupEmail, dupCode, pos, grade, dept] = await Promise.all([
    email && email !== before.email ? prisma.user.findUnique({ where: { email }, select: { fullName: true } }) : null,
    code !== before.code ? prisma.user.findUnique({ where: { code }, select: { fullName: true } }) : null,
    prisma.position.findUnique({ where: { id: input.positionId }, select: { id: true } }),
    prisma.grade.findUnique({ where: { id: input.gradeId }, select: { id: true } }),
    prisma.department.findUnique({ where: { id: input.departmentId }, select: { id: true } }),
  ]);
  if (dupEmail) throw invalid(`Email ${email} đã dùng cho ${dupEmail.fullName}`);
  if (dupCode) throw invalid(`Mã ${code} đã dùng cho ${dupCode.fullName}`);
  if (!pos || !grade || !dept) throw invalid("Chức vụ, cấp bậc hoặc phòng ban không hợp lệ");
  const data = { fullName: input.fullName.trim(), email, code, positionId: input.positionId, gradeId: input.gradeId, departmentId: input.departmentId, ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}) };
  if (!data.fullName) throw invalid("Cần họ tên");
  await prisma.user.update({ where: { id: userId }, data });
  await audit({ actorId: admin.id, action: "account.profile_updated", entityType: "User", entityId: userId, before, after: data });
  return { ok: true };
}

/** Bật/tắt TÀI KHOẢN ĐÁNH GIÁ (người chấm — chọn được làm Người đánh giá). Không ảnh hưởng đăng nhập. Chức danh / cấp bậc tự nhập (hiển thị). */
/**
 * Công trình làm việc & KIÊM NHIỆM (có thể khác cụm) + trọng số % thời gian (cung cấp / sửa sau được).
 * Cập nhật luôn trọng số phần trong phiếu KPI chức danh của các đợt chưa công bố.
 */
export async function setWorkProjects(admin: Actor, userId: string, input: { siteId?: string | null; projectIds: string[]; projectWeights: Record<string, number> }, reason: string) {
  assertAdmin(admin);
  if (!reason?.trim()) throw invalid("Cần nhập lý do");
  const u = await prisma.user.findUnique({ where: { id: userId }, include: { projects: { select: { id: true, code: true } } } });
  if (!u) throw notFound();
  const pids = [...new Set(input.projectIds)];
  const projects = await prisma.siteProject.findMany({ where: { id: { in: pids } }, include: { site: true } });
  if (projects.length !== pids.length) throw invalid("Công trình không hợp lệ");
  const weights = Object.fromEntries(Object.entries(input.projectWeights ?? {}).filter(([id, v]) => pids.includes(id) && typeof v === "number"));
  if (pids.length < 2 && Object.keys(weights).length) throw invalid("Trọng số chỉ dùng khi kiêm nhiệm từ 2 công trình");
  const err = projectShares(projects, weights).error;
  if (err) throw invalid(err);
  const main = input.siteId ? projects.find((x) => x.siteId === input.siteId) : projects[0];
  if (input.siteId && !main) throw invalid("Cụm chính phải có ít nhất 1 công trình được chọn");
  const data = main ? { siteId: main.siteId, locationId: main.site.locationId } : {};
  const n = await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { ...data, projects: { set: pids.map((id) => ({ id })) }, projectWeights: weights } });
    const synced = await syncBchParts(tx, [userId]);
    await audit({ actorId: admin.id, action: "account.work_projects", entityType: "User", entityId: userId, reason,
      before: { projects: u.projects.map((x) => x.code), weights: u.projectWeights as Prisma.InputJsonValue }, after: { projects: projects.map((x) => x.code), weights, sheetsUpdated: synced } }, tx);
    return synced;
  });
  const parts = workParts({ siteId: data.siteId ?? u.siteId, projects, projectWeights: weights });
  return { parts: parts.map((x) => ({ siteId: x.siteId, weight: x.weight })), sheetsUpdated: n };
}

export async function setEvaluator(admin: Actor, userId: string, input: { evaluator: boolean; titleText?: string | null; rankText?: string | null }) {
  assertAdmin(admin);
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { evaluator: true, titleText: true, rankText: true, isOwner: true } });
  if (!before) throw notFound();
  if (before.isOwner && !input.evaluator) throw invalid("Không bỏ tài khoản đánh giá của chủ hệ thống");
  if (userId === admin.id && !input.evaluator) throw invalid("Không thể tự bỏ tài khoản đánh giá của mình");
  const after = { evaluator: input.evaluator, ...(input.titleText !== undefined ? { titleText: input.titleText?.trim() || null } : {}), ...(input.rankText !== undefined ? { rankText: input.rankText?.trim() || null } : {}) };
  await prisma.user.update({ where: { id: userId }, data: after });
  if (!input.evaluator) {
    await prisma.unitRep.deleteMany({ where: { userId } }); // không còn là đại diện đơn vị
  }
  await audit({ actorId: admin.id, action: input.evaluator ? "account.evaluator_on" : "account.evaluator_off", entityType: "User", entityId: userId, before, after });
}

export type RoleInput = { roles: Role[]; /** Cấp 1: đơn vị phụ trách "SITE:<id>" | "BLOCK:<id>" */ repUnits?: string[] };
/** Vai trò gán được trong hộp Vai trò (ADMIN cấp ở Phân quyền quản trị) */
export const ASSIGNABLE_ROLES = [Role.MANAGER, Role.INSPECTOR, Role.FINALIZER, Role.REPORT_VIEWER, Role.BOARD] as const;

export async function setRoles(admin: Actor, userId: string, input: RoleInput, reason: string) {
  assertAdmin(admin);
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { roles: true, unitReps: true } });
  if (!user) throw notFound();
  // Quyền quản trị cấp tại "Phân quyền quản trị" (chủ hệ thống) — ở đây giữ nguyên trạng thái hiện có
  const roles: Role[] = [...new Set(input.roles.filter((r) => (ASSIGNABLE_ROLES as readonly Role[]).includes(r)))];
  if (user.roles.some((r) => r.role === Role.ADMIN)) roles.push(Role.ADMIN);
  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({ where: { userId } });
    if (roles.length) await tx.userRole.createMany({ data: roles.map((role) => ({ userId, role })) });
    // Cấp 1 – Đại diện chấm: đơn vị phụ trách (cụm / Khối-Ban); bỏ Cấp 1 → gỡ khỏi mọi đơn vị
    if (input.repUnits !== undefined || !roles.includes(Role.MANAGER)) {
      await tx.unitRep.deleteMany({ where: { userId } });
      const units = roles.includes(Role.MANAGER) ? [...new Set(input.repUnits ?? [])].map((x) => x.split(":")).filter(([u, id]) => (u === "SITE" || u === "BLOCK") && id) : [];
      for (const [u, id] of units) {
        const ok = u === "SITE" ? await tx.site.findUnique({ where: { id } }) : await tx.block.findUnique({ where: { id } });
        if (!ok) throw invalid("Đơn vị phụ trách không tồn tại");
      }
      if (units.length) await tx.unitRep.createMany({ data: units.map(([unit, unitId]) => ({ unit, unitId, userId })) });
    }
    // Có vai trò chấm / duyệt / xem → là tài khoản đánh giá (được đăng nhập)
    if (roles.length) await tx.user.update({ where: { id: userId }, data: { evaluator: true } });
    await audit(
      {
        actorId: admin.id,
        action: "account.roles_changed",
        entityType: "User",
        entityId: userId,
        before: { roles: user.roles.map((r) => r.role), units: user.unitReps.map((r) => `${r.unit}:${r.unitId}`) },
        after: { roles, units: roles.includes(Role.MANAGER) ? input.repUnits ?? null : [] },
        reason,
      },
      tx,
    );
  });
  await revokeUserSessions(userId); // buộc đăng nhập lại để áp quyền mới
}

export type AccountStatus = "NOT_ISSUED" | "TEMP_VALID" | "TEMP_EXPIRED" | "CHANGED";
/** NOT_ISSUED = chưa kích hoạt (chưa tự đặt mật khẩu: lần đầu chỉ cần ID); TEMP_* = mã tạm cấp lại khi quên */
export function accountStatus(u: { passwordHash: string | null; isTempPassword: boolean; tempPasswordExpires: Date | null; passwordChangedAt: Date | null }): AccountStatus {
  if (!u.isTempPassword) return "CHANGED";
  if (!u.passwordChangedAt) return "NOT_ISSUED";
  return u.tempPasswordExpires && u.tempPasswordExpires < new Date() ? "TEMP_EXPIRED" : "TEMP_VALID";
}
export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  NOT_ISSUED: "Chưa kích hoạt",
  TEMP_VALID: "Mã tạm (quên MK) còn hạn",
  TEMP_EXPIRED: "Mã tạm (quên MK) hết hạn",
  CHANGED: "Đã đổi mật khẩu",
};

export type AccountFilter = { search?: string; departmentId?: string; status?: AccountStatus; active?: string; login?: string; demo?: string; evaluator?: string };

/** Điều kiện lọc dùng chung cho danh sách và thao tác hàng loạt "theo bộ lọc" */
export function accountWhere(q: AccountFilter): Prisma.UserWhereInput {
  // Mặc định ẩn tài khoản MÔ PHỎNG; demo="1" chỉ hiện tài khoản mô phỏng
  const where: Prisma.UserWhereInput = { isDemo: q.demo === "1", deletedAt: null }; // tài khoản đã xoá (còn lịch sử) không hiện
  if (q.search) where.OR = [
    { fullName: { contains: q.search.trim(), mode: "insensitive" } },
    { email: { contains: q.search.trim(), mode: "insensitive" } },
    { code: { equals: q.search.trim(), mode: "insensitive" } },
  ];
  if (q.departmentId) where.departmentId = q.departmentId;
  if (q.active === "1") where.active = true;
  if (q.active === "0") where.active = false;
  if (q.evaluator === "1") where.evaluator = true;
  if (q.evaluator === "0") where.evaluator = false;
  if (q.login === "never") where.lastLoginAt = null;
  if (q.login === "ever") where.lastLoginAt = { not: null };
  const now = new Date();
  if (q.status === "NOT_ISSUED") Object.assign(where, { isTempPassword: true, passwordChangedAt: null });
  if (q.status === "CHANGED") where.isTempPassword = false;
  if (q.status === "TEMP_VALID") Object.assign(where, { passwordHash: { not: null }, isTempPassword: true, passwordChangedAt: { not: null }, tempPasswordExpires: { gte: now } });
  if (q.status === "TEMP_EXPIRED") Object.assign(where, { passwordHash: { not: null }, isTempPassword: true, passwordChangedAt: { not: null }, tempPasswordExpires: { lt: now } });
  return where;
}

export async function listAccounts(admin: Actor, q: AccountFilter & { page?: number }) {
  assertAdmin(admin);
  const where = accountWhere(q);
  const page = Math.max(1, q.page ?? 1);
  const take = 50;
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }, { id: "asc" }],
      skip: (page - 1) * take,
      take,
      include: { department: true, position: true, grade: true, location: true, site: true, projects: { orderBy: { order: "asc" } }, roles: true, unitReps: true },
    }),
  ]);
  // Người đánh giá (phân công Cấp 1) của từng người, theo thứ tự
  const asg = await prisma.evalAssign.findMany({ where: { userId: { in: rows.map((u) => u.id) } }, orderBy: { createdAt: "asc" }, select: { userId: true, evaluatorId: true, evaluator: { select: { fullName: true } } } });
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
      positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId,
      evaluators: asg.filter((x) => x.userId === u.id).map((x) => ({ id: x.evaluatorId, name: x.evaluator.fullName })),
      loginId: u.email ? loginId(u.email) : u.code,
      note: u.note,
      department: u.department.name,
      position: u.titleText || u.position.name,
      grade: u.rankText || u.grade.code,
      evaluator: u.evaluator,
      repUnits: u.unitReps.map((r) => `${r.unit}:${r.unitId}`),
      titleText: u.titleText,
      rankText: u.rankText,
      location: [u.location.name, u.site?.name, u.projects.length === 1 ? `${u.projects[0].name} (${u.projects[0].code})` : null].filter(Boolean).join(" → "),
      /** Công trình & kiêm nhiệm (trọng số % — chưa có thì chia đều) */
      work: { siteId: u.siteId, projects: u.projects.map((x) => ({ id: x.id, code: x.code, siteId: x.siteId, weight: typeof (u.projectWeights as Record<string, unknown>)[x.id] === "number" ? (u.projectWeights as Record<string, number>)[x.id] : null })), parts: workParts(u).map((x) => ({ siteId: x.siteId, weight: x.weight })) },
      active: u.active,
      roles: u.roles.map((r) => r.role),
      status: accountStatus(u),
      tempPasswordExpires: u.tempPasswordExpires,
      lastLoginAt: u.lastLoginAt,
    })),
  };
}

// ── Thao tác hàng loạt ──

export const BULK_MAX = 2000;
export type BulkAction = "temp" | "lock" | "unlock" | "delete";
export type BulkInput = { action: BulkAction; ids?: string[]; filter?: AccountFilter; reason: string; includeChanged?: boolean };

/**
 * Cấp lại mật khẩu tạm / khóa / mở khóa nhiều tài khoản: theo danh sách chọn hoặc toàn bộ kết quả lọc.
 * Luôn bỏ qua tài khoản quản trị và chính mình (làm từng người). Cấp mật khẩu tạm: mặc định bỏ qua người đã tự đổi mật khẩu.
 * Trả mật khẩu tạm MỘT lần (không lưu).
 */
export async function bulkAccounts(admin: Actor, input: BulkInput) {
  assertAdmin(admin);
  if (!input.reason?.trim()) throw invalid("Cần nhập lý do");
  if (!input.ids?.length && !input.filter) throw invalid("Chưa chọn tài khoản");
  const where: Prisma.UserWhereInput = input.ids?.length ? { id: { in: input.ids } } : accountWhere(input.filter!);
  const found = await prisma.user.findMany({
    where, take: BULK_MAX + 1,
    select: { id: true, code: true, email: true, fullName: true, active: true, isOwner: true, isTempPassword: true, passwordHash: true, roles: { select: { role: true } } },
    orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }],
  });
  if (found.length > BULK_MAX) throw invalid(`Tối đa ${BULK_MAX} tài khoản mỗi lần — hãy lọc hẹp hơn`);
  const skipped: { fullName: string; why: string }[] = [];
  const targets = found.filter((u) => {
    const why = u.id === admin.id ? "chính bạn" : u.isOwner || u.roles.some((r) => r.role === Role.ADMIN) ? "tài khoản quản trị — làm từng người"
      : input.action === "temp" && !input.includeChanged && u.passwordHash && !u.isTempPassword ? "đã tự đổi mật khẩu"
      : input.action === "temp" && !u.active ? "đang khóa — mở khóa trước"
      : input.action === "lock" && !u.active ? "đã khóa" : input.action === "unlock" && u.active ? "đang hoạt động" : null;
    if (why) skipped.push({ fullName: u.fullName, why });
    return !why;
  });
  const ids = targets.map((u) => u.id);
  const reason = input.reason.trim();
  const expires = new Date(Date.now() + env.tempPasswordHours * 3600_000);
  let credentials: { id: string; email: string | null; loginId: string; fullName: string; tempPassword: string }[] = [];

  if (input.action === "temp" && ids.length) {
    // Băm song song có giới hạn trước transaction để transaction ngắn
    const temps: { id: string; temp: string; hash: string }[] = [];
    for (let i = 0; i < targets.length; i += 8) {
      temps.push(...(await Promise.all(targets.slice(i, i + 8).map(async (u) => { const temp = generateTempPassword(); return { id: u.id, temp, hash: await hashPassword(temp) }; }))));
    }
    await prisma.$transaction(async (tx) => {
      for (const t of temps) {
        await tx.user.update({ where: { id: t.id }, data: { passwordHash: t.hash, isTempPassword: true, tempPasswordExpires: expires, credentialIssuedAt: new Date(), lockedUntil: null } });
      }
      await tx.session.updateMany({ where: { userId: { in: ids }, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.loginThrottle.deleteMany({ where: { key: { in: targets.flatMap((u) => [`acc:${u.code}`, ...(u.email ? [`acc:${u.email}`] : [])]) } } });
      await audit({ actorId: admin.id, action: "account.bulk_temp_issued", entityType: "User", entityId: null, after: { count: ids.length, expires, emails: targets.slice(0, 500).map((u) => u.email ?? u.code) }, reason }, tx);
    }, { timeout: 120_000 });
    const byId = new Map(temps.map((t) => [t.id, t.temp]));
    credentials = targets.map((u) => ({ id: u.id, email: u.email, loginId: u.email ? loginId(u.email) : u.code, fullName: u.fullName, tempPassword: byId.get(u.id)! }));
  }
  if ((input.action === "lock" || input.action === "unlock") && ids.length) {
    const active = input.action === "unlock";
    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({ where: { id: { in: ids } }, data: { active } });
      if (!active) await tx.session.updateMany({ where: { userId: { in: ids }, revokedAt: null }, data: { revokedAt: new Date() } });
      await audit({ actorId: admin.id, action: active ? "account.bulk_activated" : "account.bulk_deactivated", entityType: "User", entityId: null, after: { count: ids.length, emails: targets.slice(0, 500).map((u) => u.email ?? u.code) }, reason }, tx);
    });
  }
  if (input.action === "delete" && ids.length) {
    // Chỉ xoá hẳn tài khoản chưa từng tham gia đánh giá; đã dùng → bỏ qua kèm lý do (gợi ý Khoá để giữ lịch sử)
    // XOÁ SẠCH: tài khoản + dữ liệu của chính người đó; vai trò trong hồ sơ người khác → "Tài khoản đã xoá".
    // Chỉ giữ nhật ký + bản sao trong kho GitHub riêng.
    const r = await purgeUsers(admin, ids, reason);
    await purgeLegacyHiddenUsers(admin);
    return { action: input.action, done: r.count, skipped, expires, credentials, archive: r.archive };

  }
  return { action: input.action, done: ids.length, skipped, expires, credentials };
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

const BACKUP_N = 10;
const normBackup = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, "");
const hashBackup = (x: string) => createHash("sha256").update(`mfa-backup:${normBackup(x)}`).digest("hex");
/** 10 mã dự phòng dạng XXXX-XXXX (không có 0/O/1/I dễ nhầm) — trả về dạng rõ DUY NHẤT 1 lần */
function newBackupCodes() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: BACKUP_N }, () => { const b = randomBytes(8); const c = Array.from(b, (x) => A[x % A.length]).join(""); return `${c.slice(0, 4)}-${c.slice(4)}`; });
}

/**
 * Xác thực MFA: mã 6 số từ ứng dụng xác thực, HOẶC 1 mã dự phòng (passcode, dùng 1 lần).
 * Lần đầu kích hoạt MFA → tạo 10 mã dự phòng, trả về để hiển thị 1 lần.
 */
export async function mfaVerify(actor: Actor, otp: string, ip: string | null): Promise<{ backupCodes?: string[]; backupLeft: number; usedBackup: boolean }> {
  if (!actor.roles.has(Role.ADMIN)) throw forbidden();
  const key = `mfa:${actor.id}`;
  await checkThrottle(key, 5);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  const code = otp.trim();
  const isTotp = /^\d{6}$/.test(code.replace(/\s/g, ""));
  let hashes = user.mfaBackupHashes;
  let usedBackup = false;
  if (isTotp) {
    if (!user.mfaSecret || !authenticator.check(code.replace(/\s/g, ""), user.mfaSecret)) { await hitThrottle(key, WINDOW_MIN); throw invalid("Mã xác thực không đúng"); }
  } else {
    const h = hashBackup(code);
    if (!user.mfaEnabled || !hashes.includes(h)) { await hitThrottle(key, WINDOW_MIN); throw invalid("Mã dự phòng không đúng hoặc đã dùng"); }
    hashes = hashes.filter((x) => x !== h);
    usedBackup = true;
  }
  await clearThrottle(key);
  const first = !user.mfaEnabled;
  const fresh = first ? newBackupCodes() : null;
  if (fresh) hashes = fresh.map(hashBackup);
  await prisma.$transaction([
    prisma.user.update({ where: { id: actor.id }, data: { mfaEnabled: true, mfaBackupHashes: hashes } }),
    prisma.session.update({ where: { id: actor.sessionId }, data: { mfaVerified: true } }),
  ]);
  await audit({ actorId: actor.id, action: first ? "auth.mfa_enabled" : usedBackup ? "auth.mfa_backup_used" : "auth.mfa_verified", entityType: "User", entityId: actor.id, ip, after: usedBackup ? { backupLeft: hashes.length } : undefined });
  return { ...(fresh ? { backupCodes: fresh } : {}), backupLeft: hashes.length, usedBackup };
}

/** Tạo lại 10 mã dự phòng (mã cũ hết hiệu lực) — chỉ khi phiên đã xác thực MFA */
export async function mfaRegenBackup(actor: Actor, ip: string | null) {
  if (!actor.roles.has(Role.ADMIN)) throw forbidden();
  if (!actor.mfaVerified) throw new AppError("MFA_REQUIRED", "Xác thực MFA trước khi tạo mã dự phòng");
  const codes = newBackupCodes();
  await prisma.user.update({ where: { id: actor.id }, data: { mfaBackupHashes: codes.map(hashBackup) } });
  await audit({ actorId: actor.id, action: "auth.mfa_backup_regenerated", entityType: "User", entityId: actor.id, ip });
  return { backupCodes: codes };
}

// ───────── Quên mật khẩu: gửi liên kết đặt lại qua email ─────────

const RESET_MINUTES = 30;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Gửi liên kết đặt lại mật khẩu. Luôn trả cùng một kết quả dù tài khoản có tồn tại hay không (chống dò tài khoản).
 * Giới hạn: 3 yêu cầu / 15 phút / tài khoản, 20 / 15 phút / IP.
 */
export async function requestPasswordReset(identifier: string, ip: string | null, baseUrl: string) {
  if (!mailConfigured()) throw invalid("Hệ thống chưa cấu hình gửi email. Vui lòng liên hệ quản trị viên để được cấp lại mật khẩu.");
  const norm = normalizeEmail(identifier);
  const accKey = `reset:${norm}`, ipKey = `resetip:${ip ?? "unknown"}`;
  await checkThrottle(accKey, 3);
  await checkThrottle(ipKey, 20);
  await hitThrottle(accKey, 15);
  await hitThrottle(ipKey, 15);
  const user = (await prisma.user.findUnique({ where: { email: norm } }))
    ?? (identifier.includes("@") ? null : await prisma.user.findUnique({ where: { code: identifier.trim().toUpperCase() } }));
  if (!user || !user.active || !user.email || user.isDemo) {
    await audit({ actorId: null, action: "auth.reset_requested_unknown", entityType: "User", after: { identifier: norm }, ip });
    return; // không tiết lộ
  }
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }), // vô hiệu link cũ
    prisma.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000), ip } }),
  ]);
  const link = `${baseUrl.replace(/\/$/, "")}/dat-lai-mat-khau?token=${token}`;
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  await sendMail({
    to: user.email,
    subject: "Đặt lại mật khẩu – Hệ thống Thi đua Khen thưởng Tân Minh Nhân",
    text: `Xin chào ${user.fullName},\n\nCó yêu cầu đặt lại mật khẩu cho tài khoản ${loginId(user.email)}.\nMở liên kết sau trong ${RESET_MINUTES} phút để đặt mật khẩu mới (chỉ dùng 1 lần):\n${link}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này — mật khẩu hiện tại vẫn giữ nguyên.\n\nBan Kiểm soát – Công ty CP Xây dựng Kiến trúc Tân Minh Nhân`,
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1b2a44;line-height:1.55;max-width:520px">
      <p>Xin chào <b>${esc(user.fullName)}</b>,</p>
      <p>Có yêu cầu đặt lại mật khẩu cho tài khoản <b>${esc(loginId(user.email))}</b> trên Hệ thống Thi đua – Khen thưởng.</p>
      <p><a href="${link}" style="display:inline-block;background:#1d5f86;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Đặt mật khẩu mới</a></p>
      <p style="color:#64748b;font-size:13px">Liên kết có hiệu lực ${RESET_MINUTES} phút và chỉ dùng được 1 lần. Nếu bạn không yêu cầu, hãy bỏ qua email này — mật khẩu hiện tại vẫn giữ nguyên.</p>
      <p style="color:#64748b;font-size:12px">Ban Kiểm soát – Công ty CP Xây dựng Kiến trúc Tân Minh Nhân</p></div>`,
  }).catch(() => { throw invalid("Chưa gửi được email lúc này. Vui lòng thử lại sau ít phút hoặc liên hệ quản trị viên."); });
  await audit({ actorId: user.id, action: "auth.reset_requested", entityType: "User", entityId: user.id, ip });
}

/** Kiểm tra liên kết còn dùng được (để trang đặt lại hiện thông báo phù hợp) */
export async function checkResetToken(token: string) {
  if (!token) return null;
  const r = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { email: true, fullName: true, active: true } } } });
  if (!r || r.usedAt || r.expiresAt < new Date() || !r.user.active) return null;
  return { loginId: r.user.email ? loginId(r.user.email) : "", fullName: r.user.fullName };
}

/** Đặt mật khẩu mới bằng liên kết email: dùng 1 lần, thu hồi mọi phiên đăng nhập cũ, mở khoá đăng nhập sai */
export async function resetPasswordWithToken(token: string, next: string, ip: string | null) {
  const r = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!r || r.usedAt || r.expiresAt < new Date() || !r.user.active) throw invalid("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng gửi yêu cầu mới.");
  validateNewPassword(next, r.user.code);
  const used = await prisma.passwordReset.updateMany({ where: { id: r.id, usedAt: null }, data: { usedAt: new Date() } });
  if (!used.count) throw invalid("Liên kết đã được sử dụng.");
  await prisma.user.update({ where: { id: r.userId }, data: { passwordHash: await hashPassword(next), isTempPassword: false, tempPasswordExpires: null, passwordChangedAt: new Date() } });
  await revokeUserSessions(r.userId);
  await prisma.loginThrottle.deleteMany({ where: { key: { in: [`acc:${r.user.email ?? ""}`, `acc:${r.user.code}`] } } });
  await audit({ actorId: r.userId, action: "auth.password_reset", entityType: "User", entityId: r.userId, ip });
}

/** Đang bị khoá đăng nhập (sai mật khẩu quá số lần) — theo ID đã gõ (acc:…) hoặc theo mạng (ip:…) */
export async function listLoginLocks(admin: Actor) {
  assertAdmin(admin);
  const now = new Date();
  const rows = await prisma.loginThrottle.findMany({ where: { resetAt: { gt: now }, count: { gte: 3 } }, orderBy: { resetAt: "desc" }, take: 200 });
  return rows.map((r) => ({ key: r.key, kind: r.key.startsWith("ip:") ? "Mạng (IP)" : "Tài khoản", who: r.key.replace(/^(acc|ip|reset|setup|req):/, ""), count: r.count, minutes: Math.ceil((r.resetAt.getTime() - now.getTime()) / 60000) }));
}

/** Mở khoá đăng nhập ngay (1 khoá hoặc tất cả) — không đổi mật khẩu */
export async function clearLoginLocks(admin: Actor, key: string | null) {
  assertAdmin(admin);
  const r = key ? await prisma.loginThrottle.deleteMany({ where: { key } }) : await prisma.loginThrottle.deleteMany({});
  await audit({ actorId: admin.id, action: "account.login_unlocked", entityType: "LoginThrottle", entityId: null, after: { key: key ?? "ALL", count: r.count } });
  return { cleared: r.count };
}
