import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { forbidden, invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { revokeUserSessions } from "@/lib/session";
import { loginId } from "@/lib/email";
import { ADMIN_MODULE_KEYS } from "@/config/admin-modules";

export const grantSchema = z.object({
  userId: z.string().min(1),
  modules: z.array(z.enum(ADMIN_MODULE_KEYS as [string, ...string[]])).max(ADMIN_MODULE_KEYS.length),
  reason: z.string().trim().max(500).optional(),
});

function assertOwner(a: Actor) {
  assertAdmin(a);
  if (!a.isOwner) throw forbidden("Chỉ chủ hệ thống được phân quyền quản trị");
}

/** Danh sách người có quyền quản trị (chủ hệ thống + người được cấp) */
export async function listAdminGrants(owner: Actor) {
  assertOwner(owner);
  const users = await prisma.user.findMany({
    where: { OR: [{ isOwner: true }, { adminGrants: { some: {} } }, { roles: { some: { role: Role.ADMIN } } }] },
    select: { id: true, code: true, email: true, fullName: true, active: true, isOwner: true, adminGrants: { select: { module: true } }, position: { select: { name: true } }, department: { select: { name: true } } },
    orderBy: [{ isOwner: "desc" }, { fullName: "asc" }],
  });
  return users.map((u) => ({
    id: u.id, fullName: u.fullName, loginId: u.email ? loginId(u.email) : u.code, email: u.email, active: u.active, isOwner: u.isOwner,
    position: u.position.name, department: u.department.name, modules: u.adminGrants.map((g) => g.module),
  }));
}

/** Cấp/thu các mục Quản trị cho 1 người. Có ≥1 mục → có vai trò quản trị; không còn mục nào → gỡ vai trò. */
export async function setAdminGrants(owner: Actor, input: z.infer<typeof grantSchema>) {
  assertOwner(owner);
  const u = await prisma.user.findUnique({ where: { id: input.userId }, include: { adminGrants: true, roles: true } });
  if (!u) throw notFound("Không tìm thấy tài khoản");
  if (u.isOwner) throw invalid("Chủ hệ thống luôn có toàn quyền — không cần phân quyền");
  if (!u.active && input.modules.length) throw invalid("Tài khoản đang khoá");
  const modules = [...new Set(input.modules)];
  const before = u.adminGrants.map((g) => g.module).sort();
  await prisma.$transaction(async (tx) => {
    await tx.adminGrant.deleteMany({ where: { userId: u.id } });
    if (modules.length) {
      await tx.adminGrant.createMany({ data: modules.map((module) => ({ userId: u.id, module })) });
      await tx.userRole.upsert({ where: { userId_role: { userId: u.id, role: Role.ADMIN } }, create: { userId: u.id, role: Role.ADMIN }, update: {} });
    } else {
      await tx.userRole.deleteMany({ where: { userId: u.id, role: Role.ADMIN } });
    }
    await audit({ actorId: owner.id, action: "admin.grants_changed", entityType: "User", entityId: u.id, before: { modules: before }, after: { modules: modules.sort() }, reason: input.reason ?? null }, tx);
  });
  await revokeUserSessions(u.id); // áp quyền mới ở lần đăng nhập sau
}
