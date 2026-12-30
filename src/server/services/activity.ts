/** TÌNH TRẠNG TÀI KHOẢN: đang online · đã / chưa kích hoạt · lần dùng gần nhất — kèm đăng xuất và reset hàng loạt (dọn tài khoản đã test) */
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertAdmin, type Actor } from "@/lib/auth";
import { AppError, invalid } from "@/lib/errors";
import { loginId } from "@/lib/email";
import { env } from "@/lib/env";
import { seenAt } from "@/lib/presence";
import { accountStatus, resetToFirstLogin, type AccountStatus } from "./accounts";

/** Coi là online khi trang còn gửi nhịp / có thao tác trong khoảng này */
export const ONLINE_MS = 2 * 60_000;
export type ActivityRow = { id: string; name: string; title: string; loginId: string | null; evaluator: boolean; admin: boolean; locked: boolean; status: AccountStatus; /** ONLINE đang mở · OPEN còn phiên nhưng không mở trang · OFF không có phiên */ live: "ONLINE" | "OPEN" | "OFF"; lastAt: string | null; device: string | null; sessions: number; voted: boolean; self: boolean };

const deviceOf = (ua: string | null) => {
  if (!ua) return null;
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "Khác";
  const br = /Edg\//.test(ua) ? "Edge" : /coc_coc/i.test(ua) ? "Cốc Cốc" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "";
  return [os, br].filter(Boolean).join(" · ");
};

/** Mọi tài khoản thật đăng nhập được (có email) hoặc đã từng dùng */
export async function accountActivity(admin: Actor, now = Date.now()): Promise<ActivityRow[]> {
  assertAdmin(admin);
  const [users, sessions, ballots] = await Promise.all([
    prisma.user.findMany({ where: { deletedAt: null, isDemo: !!admin.isDemo, OR: [{ email: { not: null } }, { evaluator: true }, { lastLoginAt: { not: null } }] },
      select: { id: true, fullName: true, titleText: true, email: true, evaluator: true, active: true, isOwner: true, passwordHash: true, isTempPassword: true, tempPasswordExpires: true, passwordChangedAt: true, lastLoginAt: true, position: { select: { name: true } }, roles: { select: { role: true } } }, orderBy: { fullName: "asc" } }),
    prisma.session.findMany({ where: { revokedAt: null, expiresAt: { gt: new Date(now) } }, select: { userId: true, tokenHash: true, lastSeenAt: true, userAgent: true } }),
    prisma.voteBallot.findMany({ where: { campaign: { period: { status: { not: "PUBLISHED" } } } }, select: { voterId: true } }),
  ]);
  const by = new Map<string, { at: number; ua: string | null }[]>();
  for (const s of sessions) {
    const at = Math.max(+s.lastSeenAt, seenAt(s.tokenHash) ?? 0);
    if (now - at > env.sessionIdleHours * 3600_000) continue; // hết hạn do không hoạt động
    by.set(s.userId, [...(by.get(s.userId) ?? []), { at, ua: s.userAgent }]);
  }
  const voted = new Set(ballots.map((b) => b.voterId));
  return users.map((u) => {
    const ss = (by.get(u.id) ?? []).sort((a, b) => b.at - a.at), last = Math.max(ss[0]?.at ?? 0, u.lastLoginAt ? +u.lastLoginAt : 0);
    return { id: u.id, name: u.fullName, title: u.titleText || u.position.name, loginId: u.email ? loginId(u.email) : null, evaluator: u.evaluator, admin: u.isOwner || u.roles.some((r) => r.role === Role.ADMIN), locked: !u.active, status: accountStatus(u),
      live: ss[0] && now - ss[0].at <= ONLINE_MS ? "ONLINE" : ss.length ? "OPEN" : "OFF", lastAt: last ? new Date(last).toISOString() : null, device: deviceOf(ss[0]?.ua ?? null), sessions: ss.length, voted: voted.has(u.id), self: u.id === admin.id };
  });
}

/** logout = thu hồi mọi phiên (giữ mật khẩu) · reset = về "Chưa kích hoạt" (xoá mật khẩu + thu hồi phiên). Không đụng điểm, phiếu đã chấm */
export async function activityAction(admin: Actor, action: "logout" | "reset", ids: string[], reason: string) {
  assertAdmin(admin);
  if (!reason.trim()) throw invalid("Cần nhập lý do");
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(ids)] }, deletedAt: null }, select: { id: true, fullName: true, passwordHash: true, isTempPassword: true, tempPasswordExpires: true, passwordChangedAt: true } });
  const skipped: { name: string; why: string }[] = [];
  let done = 0;
  if (action === "logout") {
    const ok = users.filter((u) => u.id !== admin.id);
    if (ok.length < users.length) skipped.push({ name: admin.fullName, why: "tài khoản bạn đang dùng" });
    await prisma.session.updateMany({ where: { userId: { in: ok.map((u) => u.id) }, revokedAt: null }, data: { revokedAt: new Date() } });
    done = ok.length;
    if (done) await audit({ actorId: admin.id, action: "account.sessions_revoked", entityType: "User", entityId: null, reason: reason.trim(), after: { count: done, names: ok.slice(0, 500).map((u) => u.fullName) } });
    return { done, skipped };
  }
  for (const u of users) {
    if (accountStatus(u) === "NOT_ISSUED" && !u.passwordHash) { skipped.push({ name: u.fullName, why: "chưa kích hoạt — không cần reset" }); continue; }
    try { await resetToFirstLogin(admin, u.id, reason); done++; } // ghi nhật ký từng người
    catch (e) { if (!(e instanceof AppError)) throw e; skipped.push({ name: u.fullName, why: e.message }); }
  }
  return { done, skipped };
}
