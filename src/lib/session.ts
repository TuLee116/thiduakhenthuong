import { createHash, randomBytes } from "crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "./db";
import { env } from "./env";

export const SESSION_COOKIE = "tdkt_session";

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

let lastCleanup = 0;
/** Dọn phiên hết hạn / bị thu hồi quá 7 ngày và bộ đếm đăng nhập đã hết hiệu lực — tối đa 1 lần/giờ, không chặn đăng nhập */
export async function cleanupAuthData(force = false) {
  const now = Date.now();
  if (!force && now - lastCleanup < 3600_000) return;
  lastCleanup = now;
  const cutoff = new Date(now - 7 * 86_400_000);
  try {
    await prisma.session.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } });
    await prisma.loginThrottle.deleteMany({ where: { resetAt: { lt: new Date(now - 86_400_000) } } });
  } catch {
    // Dọn dẹp là phụ — lỗi không ảnh hưởng đăng nhập
  }
}

export async function createSession(userId: string, meta: { ip?: string | null; userAgent?: string | null }) {
  void cleanupAuthData();
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(now + env.sessionMaxHours * 3600_000),
      ip: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
    },
  });
  return token;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    maxAge: env.sessionMaxHours * 3600,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Đọc phiên hợp lệ từ cookie (hết hạn tuyệt đối, hết hạn do không hoạt động, bị thu hồi → null) */
export async function readSession(token?: string | null) {
  if (!token) return null;
  // Một truy vấn: phiên + người dùng + vai trò + phạm vi
  const s = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { roles: true, scopes: true, adminGrants: true } } },
  });
  if (!s || s.revokedAt) return null;
  const now = Date.now();
  if (s.expiresAt.getTime() < now) return null;
  if (now - s.lastSeenAt.getTime() > env.sessionIdleHours * 3600_000) return null;
  // Cập nhật lastSeen tối đa 1 lần/phút để giảm ghi
  if (now - s.lastSeenAt.getTime() > 60_000) {
    await prisma.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } });
  }
  return s;
}

export async function revokeUserSessions(userId: string, exceptSessionId?: string) {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    data: { revokedAt: new Date() },
  });
}

export async function requestMeta() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent") };
}
