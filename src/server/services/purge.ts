/**
 * XOÁ SẠCH (quản trị toàn quyền): dữ liệu bị xoá không còn trong hệ thống.
 * Chỉ giữ: (1) Nhật ký — ai xoá, xoá gì, lúc nào, lý do; (2) bản sao JSON trong kho GitHub riêng (lib/archive).
 * Hồ sơ của NGƯỜI KHÁC mà người bị xoá từng duyệt/chốt/chấm: thay bằng tài khoản hệ thống “Tài khoản đã xoá”
 * (không còn tên, email, mã của người bị xoá) để hồ sơ người khác vẫn toàn vẹn.
 */
import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { archiveDeleted } from "@/lib/archive";
import type { Actor } from "@/lib/auth";

export const PLACEHOLDER_CODE = "__DA_XOA__";

/** Tài khoản hệ thống thay thế người đã xoá trong hồ sơ của người khác (ẩn, không đăng nhập). */
export async function placeholderUser(tx: Tx, avoid: { departmentIds?: string[]; positionId?: string; gradeId?: string; locationId?: string } = {}) {
  const pick = async () => ({
    departmentId: (await tx.department.findFirst({ where: { id: { notIn: avoid.departmentIds ?? [] } }, select: { id: true } }))?.id,
    positionId: (await tx.position.findFirst({ where: { id: { not: avoid.positionId ?? "" } }, select: { id: true } }))?.id,
    gradeId: (await tx.grade.findFirst({ where: { id: { not: avoid.gradeId ?? "" } }, select: { id: true } }))?.id,
    locationId: (await tx.location.findFirst({ where: { id: { not: avoid.locationId ?? "" } }, select: { id: true } }))?.id,
  });
  let u = await tx.user.findUnique({ where: { code: PLACEHOLDER_CODE } });
  if (!u) {
    const r = await pick();
    if (!r.departmentId || !r.positionId || !r.gradeId || !r.locationId) throw new Error("Thiếu danh mục để tạo tài khoản hệ thống");
    u = await tx.user.create({ data: { code: PLACEHOLDER_CODE, fullName: "Tài khoản đã xoá", active: false, deletedAt: new Date(), isTempPassword: false, note: "Tài khoản hệ thống — thay cho người đã bị xoá trong hồ sơ của người khác", departmentId: r.departmentId, positionId: r.positionId, gradeId: r.gradeId, locationId: r.locationId } });
  } else if ((avoid.departmentIds ?? []).includes(u.departmentId) || (avoid.positionId && u.positionId === avoid.positionId) || (avoid.gradeId && u.gradeId === avoid.gradeId) || (avoid.locationId && u.locationId === avoid.locationId)) {
    const r = await pick(); // danh mục sắp xoá đang gắn với tài khoản hệ thống → chuyển sang mục khác
    u = await tx.user.update({ where: { id: u.id }, data: { departmentId: r.departmentId!, positionId: r.positionId!, gradeId: r.gradeId!, locationId: r.locationId!, siteId: null } });
  }
  return u;
}

/** Xoá sạch nhiều tài khoản (đã kiểm quyền ở nơi gọi). Trả số đã xoá + đường dẫn lưu trữ. */
export async function purgeUsers(admin: Actor, ids: string[], reason: string) {
  if (!ids.length) return { count: 0, archive: null as string | null };
  // Bản sao để lưu trữ (trước khi xoá)
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    include: { roles: true, position: { select: { name: true } }, grade: { select: { code: true } }, department: { select: { name: true } } },
  });
  const bch = await prisma.bchKpiSheet.findMany({ where: { userId: { in: ids } }, include: { entries: true, period: { select: { code: true } } } });
  const essay = await prisma.essaySheet.findMany({ where: { subjectType: "USER", subjectId: { in: ids } }, include: { entries: true, period: { select: { code: true } } } });
  const snapshot = users.map((u) => ({ ...u, passwordHash: undefined, mfaSecret: undefined, bchKpi: bch.filter((b) => b.userId === u.id), essay: essay.filter((e) => e.subjectId === u.id) }));
  const archive = await archiveDeleted("tai-khoan", users.map((u) => u.email ?? u.code).join("+").slice(0, 60), snapshot);

  await prisma.$transaction(async (tx) => {
    const ph = await placeholderUser(tx);
    const IN = { in: ids };
    // Dữ liệu CỦA người bị xoá
    await tx.nomination.deleteMany({ where: { userId: IN } }); // đề xuất khen thưởng của người bị xoá
    await tx.nominationList.updateMany({ where: { items: { none: {} }, status: { not: "DRAFT" } }, data: { status: "DRAFT", submittedAt: null, forwardedAt: null, finalizedAt: null } });
    await tx.bchKpiSheet.deleteMany({ where: { userId: IN } });
    await tx.essaySheet.deleteMany({ where: { subjectType: "USER", subjectId: IN } });
    await tx.voteBallot.deleteMany({ where: { voterId: IN } });
    // Vai trò trong phiếu của NGƯỜI KHÁC → tài khoản hệ thống "Tài khoản đã xoá"
    for (const f of ["preparerId", "checkerId", "finalizerId"] as const) {
      await tx.siteKpiAssignment.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
      await tx.siteKpiSheet.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
    }
    for (const f of ["assessorId", "reviewerId", "approverId"] as const) {
      await tx.bchKpiSheet.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
      await tx.essaySheet.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
    }
    // Danh sách người chấm Cấp 1 (phân công): thay người bị xoá bằng "Tài khoản đã xoá"
    for (const id of ids) {
      await tx.$executeRaw`UPDATE "BchKpiSheet" SET "assessorIds" = array_replace("assessorIds", ${id}, ${ph.id}) WHERE ${id} = ANY("assessorIds")`;
      await tx.$executeRaw`UPDATE "EssaySheet" SET "assessorIds" = array_replace("assessorIds", ${id}, ${ph.id}) WHERE ${id} = ANY("assessorIds")`;
    }
    await tx.essayEntry.updateMany({ where: { byUserId: IN }, data: { byUserId: null } });
    await tx.siteKpiEntry.updateMany({ where: { byUserId: IN }, data: { byUserId: null } });
    await tx.bchKpiEntry.updateMany({ where: { byUserId: IN }, data: { byUserId: null } });
    await tx.importBatch.updateMany({ where: { createdById: IN }, data: { createdById: ph.id } });
    await tx.siteSetting.updateMany({ where: { updatedById: IN }, data: { updatedById: null } });
    await tx.user.deleteMany({ where: { id: IN } }); // vai trò, đại diện đơn vị, phiên, quyền quản trị, link đặt lại: xoá theo
    await audit({ actorId: admin.id, action: "account.purged", entityType: "User", entityId: null, reason,
      after: { count: users.length, accounts: users.map((u) => `${u.fullName} <${u.email ?? u.code}>`), bchKpi: bch.length, essay: essay.length, archive: archive ?? "chưa cấu hình kho GitHub — bản sao đầy đủ ghi tại đây", ...(archive ? {} : { snapshot: snapshot as unknown as Prisma.InputJsonValue }) } }, tx);
  }, { timeout: 180_000 });
  return { count: users.length, archive };
}

/** Dọn tài khoản "đã ẩn" từ cách xoá cũ (giữ bản ghi) → xoá sạch */
export async function purgeLegacyHiddenUsers(admin: Actor) {
  const ids = (await prisma.user.findMany({ where: { deletedAt: { not: null }, code: { not: PLACEHOLDER_CODE } }, select: { id: true } })).map((u) => u.id);
  if (ids.length) await purgeUsers(admin, ids, "Dọn tài khoản đã xoá (cách xoá cũ)");
  return ids.length;
}
