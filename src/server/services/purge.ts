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
import { deleteObject } from "@/lib/storage";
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
    include: { roles: true, scopes: true, position: { select: { name: true } }, grade: { select: { code: true } }, department: { select: { name: true } },
      evaluations: { select: { period: { select: { code: true, name: true } }, status: true, selfScore: true, finalScore: true, finalPercent: true, classification: true, snapshot: true, items: { select: { criterion: { select: { code: true, name: true } }, scores: { select: { stage: true, input: true, score: true, note: true } } } } } } },
  });
  const bch = await prisma.bchKpiSheet.findMany({ where: { userId: { in: ids } }, include: { entries: true, period: { select: { code: true } } } });
  const files = (await prisma.evidence.findMany({ where: { evaluation: { subjectUserId: { in: ids } } }, select: { objectKey: true } })).map((e) => e.objectKey);
  const snapshot = users.map((u) => ({ ...u, passwordHash: undefined, mfaSecret: undefined, bchKpi: bch.filter((b) => b.userId === u.id) }));
  const archive = await archiveDeleted("tai-khoan", users.map((u) => u.email ?? u.code).join("+").slice(0, 60), snapshot);

  await prisma.$transaction(async (tx) => {
    const ph = await placeholderUser(tx);
    const IN = { in: ids };
    // Dữ liệu CỦA người bị xoá
    await tx.evaluation.deleteMany({ where: { subjectUserId: IN } }); // tiêu chí, điểm, bước duyệt, minh chứng xoá theo
    await tx.bchKpiSheet.deleteMany({ where: { userId: IN } });
    await tx.essaySheet.deleteMany({ where: { subjectType: "USER", subjectId: IN } });
    await tx.bchKpiAssignment.deleteMany({ where: { userId: IN } });
    await tx.voteBallot.deleteMany({ where: { voterId: IN } });
    await tx.routeRule.deleteMany({ where: { employeeId: IN } });
    // Vai trò trong hồ sơ/phiếu của NGƯỜI KHÁC → tài khoản hệ thống
    await tx.evaluationStep.updateMany({ where: { approverId: IN }, data: { approverId: ph.id } });
    await tx.evaluation.updateMany({ where: { finalizedById: IN }, data: { finalizedById: ph.id } });
    await tx.itemScore.updateMany({ where: { byUserId: IN }, data: { byUserId: ph.id } });
    await tx.evidence.updateMany({ where: { uploadedById: IN }, data: { uploadedById: ph.id } });
    await tx.routeRule.updateMany({ where: { finalizerId: IN }, data: { finalizerId: ph.id } });
    for (const r of await tx.routeRule.findMany({ where: { reviewerIds: { hasSome: ids } }, select: { id: true, reviewerIds: true } }))
      await tx.routeRule.update({ where: { id: r.id }, data: { reviewerIds: r.reviewerIds.map((x) => (ids.includes(x) ? ph.id : x)) } });
    await tx.deptAssignment.updateMany({ where: { evaluatorId: IN }, data: { evaluatorId: ph.id } });
    await tx.deptAssignment.updateMany({ where: { finalizerId: IN }, data: { finalizerId: ph.id } });
    await tx.period.updateMany({ where: { deptFinalizerId: IN }, data: { deptFinalizerId: ph.id } });
    await tx.period.updateMany({ where: { bchReviewerId: IN }, data: { bchReviewerId: null } });
    await tx.period.updateMany({ where: { bchApproverId: IN }, data: { bchApproverId: null } });
    for (const f of ["preparerId", "checkerId", "finalizerId"] as const) {
      await tx.siteKpiAssignment.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
      await tx.siteKpiSheet.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
    }
    for (const f of ["assessorId", "reviewerId", "approverId"] as const) {
      await tx.bchKpiAssignment.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
      await tx.bchKpiSheet.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
      await tx.essaySheet.updateMany({ where: { [f]: IN }, data: { [f]: ph.id } });
    }
    await tx.essayEntry.updateMany({ where: { byUserId: IN }, data: { byUserId: null } });
    await tx.siteKpiEntry.updateMany({ where: { byUserId: IN }, data: { byUserId: null } });
    await tx.bchKpiEntry.updateMany({ where: { byUserId: IN }, data: { byUserId: null } });
    await tx.importBatch.updateMany({ where: { createdById: IN }, data: { createdById: ph.id } });
    await tx.accessPolicy.updateMany({ where: { updatedById: IN }, data: { updatedById: null } });
    await tx.siteSetting.updateMany({ where: { updatedById: IN }, data: { updatedById: null } });
    await tx.user.deleteMany({ where: { id: IN } }); // vai trò, phạm vi, phiên, quyền quản trị, link đặt lại: xoá theo
    await audit({ actorId: admin.id, action: "account.purged", entityType: "User", entityId: null, reason,
      after: { count: users.length, accounts: users.map((u) => `${u.fullName} <${u.email ?? u.code}>`), evaluations: users.reduce((a, u) => a + u.evaluations.length, 0), archive: archive ?? "chưa cấu hình kho GitHub — bản sao đầy đủ ghi tại đây", ...(archive ? {} : { snapshot: snapshot as unknown as Prisma.InputJsonValue }) } }, tx);
  }, { timeout: 180_000 });
  for (const k of files) await deleteObject(k).catch(() => {});
  return { count: users.length, archive };
}

/** Dọn tài khoản "đã ẩn" từ cách xoá cũ (giữ bản ghi) → xoá sạch */
export async function purgeLegacyHiddenUsers(admin: Actor) {
  const ids = (await prisma.user.findMany({ where: { deletedAt: { not: null }, code: { not: PLACEHOLDER_CODE } }, select: { id: true } })).map((u) => u.id);
  if (ids.length) await purgeUsers(admin, ids, "Dọn tài khoản đã xoá (cách xoá cũ)");
  return ids.length;
}
