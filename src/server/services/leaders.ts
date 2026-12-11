/**
 * Ban Lãnh đạo (vai trò Cấp 3 – FINALIZER): Chủ tịch HĐQT (vai trò HĐQT) hoặc quản trị mục Tài khoản gán / gỡ.
 * Người được gán tự thành tài khoản đánh giá (được đăng nhập).
 */
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { forbidden, invalid, notFound } from "@/lib/errors";
import { canAdmin, type Actor } from "@/lib/auth";
import { revokeUserSessions } from "@/lib/session";

export const canManageLeaders = (a: Actor) => a.isOwner || a.roles.has(Role.BOARD) || canAdmin(a, "tai-khoan");
const assert = (a: Actor) => { if (!canManageLeaders(a)) throw forbidden("Chỉ Chủ tịch HĐQT / quản trị gán Ban Lãnh đạo"); };

export async function listLeaders(a: Actor) {
  assert(a);
  return prisma.user.findMany({ where: { active: true, deletedAt: null, isDemo: false, roles: { some: { role: Role.FINALIZER } } }, select: { id: true, fullName: true, email: true, code: true, titleText: true, position: { select: { name: true } } }, orderBy: { fullName: "asc" } });
}

export async function searchPeople(a: Actor, q: string) {
  assert(a);
  const t = q.trim();
  if (t.length < 2) return [];
  return prisma.user.findMany({
    where: { active: true, deletedAt: null, isDemo: false, OR: [{ fullName: { contains: t, mode: "insensitive" } }, { email: { contains: t, mode: "insensitive" } }, { code: { equals: t, mode: "insensitive" } }] },
    select: { id: true, fullName: true, email: true, code: true, titleText: true, position: { select: { name: true } }, roles: { select: { role: true } } }, take: 20, orderBy: { fullName: "asc" },
  });
}

export async function setLeader(a: Actor, userId: string, on: boolean, reason: string) {
  assert(a);
  if (!reason.trim()) throw invalid("Cần nhập lý do (ghi nhật ký)");
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u || !u.active) throw notFound();
  if (on) {
    await prisma.$transaction([
      prisma.userRole.createMany({ data: [{ userId, role: Role.FINALIZER }], skipDuplicates: true }),
      prisma.user.update({ where: { id: userId }, data: { evaluator: true } }),
    ]);
  } else {
    await prisma.userRole.deleteMany({ where: { userId, role: Role.FINALIZER } });
  }
  await revokeUserSessions(userId); // áp quyền mới ở lần đăng nhập sau
  await audit({ actorId: a.id, action: on ? "leader.added" : "leader.removed", entityType: "User", entityId: userId, reason });
}
