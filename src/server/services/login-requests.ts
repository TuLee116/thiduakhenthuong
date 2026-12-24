/**
 * QUÊN MẬT KHẨU → YÊU CẦU CẤP LẠI ĐĂNG NHẬP:
 *  - Người dùng nhập ID (email / phần trước @) ở trang Quên mật khẩu → tạo yêu cầu (luôn trả cùng thông báo, không lộ tài khoản có tồn tại).
 *  - Ban Kiểm soát (Cấp 2) hoặc quản trị mục Tài khoản: Đồng ý → tài khoản về trạng thái "lần đầu đăng nhập" trong 24 giờ
 *    (chỉ nhập ID, để trống mật khẩu, tự đặt mật khẩu mới); mọi phiên cũ bị thu hồi. Từ chối → không đổi gì.
 *  - Tài khoản quản trị / chủ hệ thống không áp dụng (dùng Cấp mã tạm).
 */
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { canAdmin, type Actor } from "@/lib/auth";
import { forbidden, invalid, notFound } from "@/lib/errors";
import { normalizeEmail, loginId } from "@/lib/email";
import { checkThrottle, hitThrottle } from "@/lib/throttle";
import { revokeUserSessions } from "@/lib/session";

export const RESET_HOURS = 24;
/** Chỉ người được cấp quyền quản trị mục Tài khoản (thành viên BKS không có quyền này thì không thấy) */
export const canHandleLoginRequests = (a: Actor) => canAdmin(a, "tai-khoan");

async function findUser(id: string) {
  const email = normalizeEmail(id);
  return (await prisma.user.findUnique({ where: { email }, select: { id: true, active: true, deletedAt: true } }))
    ?? (id.includes("@") ? null : await prisma.user.findUnique({ where: { code: id.trim().toUpperCase() }, select: { id: true, active: true, deletedAt: true } }));
}

/** Người dùng gửi yêu cầu (không đăng nhập). Trùng yêu cầu đang chờ → không tạo thêm. */
export async function requestLogin(id: string, message: string | null, ip: string | null) {
  const key = `lr:${ip ?? "unknown"}`;
  await checkThrottle(key, 10);
  await hitThrottle(key, 60);
  const u = await findUser(id);
  if (!u || !u.active || u.deletedAt) return { ok: true };
  const pending = await prisma.loginRequest.findFirst({ where: { userId: u.id, status: "PENDING" } });
  if (pending) return { ok: true };
  const r = await prisma.loginRequest.create({ data: { userId: u.id, message: message?.trim().slice(0, 500) || null, ip } });
  await audit({ actorId: null, action: "auth.login_requested", entityType: "LoginRequest", entityId: r.id, after: { userId: u.id }, ip });
  return { ok: true };
}

export async function pendingLoginRequests(a: Actor) {
  if (!canHandleLoginRequests(a)) return 0;
  return prisma.loginRequest.count({ where: { status: "PENDING", user: { isDemo: a.isDemo } } });
}

/** Danh sách yêu cầu: đang chờ + 30 yêu cầu đã xử lý gần nhất */
export async function listLoginRequests(a: Actor) {
  if (!canHandleLoginRequests(a)) throw forbidden("Chỉ Ban Kiểm soát / quản trị tài khoản xử lý yêu cầu cấp lại đăng nhập");
  const sel = { id: true, status: true, message: true, createdAt: true, decidedAt: true, decidedById: true, user: { select: { id: true, fullName: true, email: true, titleText: true, position: { select: { name: true } }, department: { select: { name: true } }, isOwner: true, roles: { select: { role: true } } } } } as const;
  const [pending, done] = await Promise.all([
    prisma.loginRequest.findMany({ where: { status: "PENDING", user: { isDemo: a.isDemo } }, orderBy: { createdAt: "asc" }, select: sel }),
    prisma.loginRequest.findMany({ where: { status: { not: "PENDING" }, user: { isDemo: a.isDemo } }, orderBy: { decidedAt: "desc" }, take: 30, select: sel }),
  ]);
  const deciders = new Map((await prisma.user.findMany({ where: { id: { in: done.map((d) => d.decidedById!).filter(Boolean) } }, select: { id: true, fullName: true } })).map((u) => [u.id, u.fullName]));
  const row = (r: (typeof pending)[number]) => ({
    id: r.id, status: r.status, message: r.message, createdAt: r.createdAt, decidedAt: r.decidedAt, decidedBy: r.decidedById ? deciders.get(r.decidedById) ?? "—" : null,
    name: r.user.fullName, email: r.user.email ? loginId(r.user.email) : "", position: r.user.titleText || r.user.position.name, department: r.user.department.name,
    admin: r.user.isOwner || r.user.roles.some((x) => x.role === Role.ADMIN),
  });
  return { pending: pending.map(row), done: done.map(row) };
}

/** Đồng ý → đăng nhập lại như lần đầu trong 24 giờ; Từ chối → giữ nguyên */
export async function decideLoginRequest(a: Actor, id: string, approve: boolean) {
  if (!canHandleLoginRequests(a)) throw forbidden("Chỉ Ban Kiểm soát / quản trị tài khoản xử lý yêu cầu cấp lại đăng nhập");
  const r = await prisma.loginRequest.findUnique({ where: { id }, include: { user: { include: { roles: true } } } });
  if (!r) throw notFound();
  if (r.status !== "PENDING") throw invalid("Yêu cầu đã được xử lý");
  if (approve && (r.user.isOwner || r.user.roles.some((x) => x.role === Role.ADMIN))) throw invalid("Tài khoản quản trị không cấp lại kiểu này — dùng “Cấp mã tạm” ở Quản trị → Tài khoản");
  if (approve && r.userId === a.id) throw invalid("Không tự duyệt yêu cầu của chính mình");
  const until = new Date(Date.now() + RESET_HOURS * 3600_000);
  await prisma.$transaction(async (tx) => {
    const done = await tx.loginRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: approve ? "APPROVED" : "REJECTED", decidedById: a.id, decidedAt: new Date() } });
    if (!done.count) throw invalid("Yêu cầu đã được xử lý");
    if (approve) await tx.user.update({ where: { id: r.userId }, data: { passwordHash: null, isTempPassword: true, passwordChangedAt: null, tempPasswordExpires: null, firstLoginUntil: until, failedLogins: 0 } });
    await audit({ actorId: a.id, action: approve ? "auth.login_request_approved" : "auth.login_request_rejected", entityType: "LoginRequest", entityId: id, after: { userId: r.userId, until: approve ? until : null } }, tx);
  });
  if (approve) await revokeUserSessions(r.userId);
  return { ok: true, until: approve ? until : null };
}
