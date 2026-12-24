import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { archiveDeleted } from "@/lib/archive";
import { PLACEHOLDER_CODE, placeholderUser, purgeLegacyHiddenUsers } from "./purge";

export type OrgType = "block" | "department" | "location" | "site" | "position" | "grade";

/** Đếm nơi đang/đã tham chiếu tới danh mục */
async function usage(type: OrgType, id: string): Promise<string[]> {
  const out: string[] = [];
  const add = (n: number, what: string) => n > 0 && out.push(`${n} ${what}`);
  switch (type) {
    case "block": {
      add(await prisma.department.count({ where: { blockId: id, isDirect: false } }), "phòng ban");
      const direct = await prisma.department.findFirst({ where: { blockId: id, isDirect: true } });
      if (direct) out.push(...(await usage("department", direct.id)));
      add(await prisma.essaySheet.count({ where: { blockId: id } }), "phiếu tự luận văn phòng");
      add(await prisma.blockKpiSheet.count({ where: { blockId: id } }), "phiếu KPI Khối");
      add(await prisma.unitRep.count({ where: { unit: "BLOCK", unitId: id } }), "đại diện đơn vị");
      add(await prisma.voteCampaign.count({ where: { blockIds: { has: id } } }), "cuộc bình chọn");
      add(await prisma.voteEntry.count({ where: { targetId: id } }), "phiếu bình chọn");
      break;
    }
    case "department":
      add(await prisma.user.count({ where: { departmentId: id, deletedAt: null } }), "tài khoản");
      add(await prisma.voteCampaign.count({ where: { departmentIds: { has: id } } }), "cuộc bình chọn");
      add(await prisma.voteEntry.count({ where: { targetId: id } }), "phiếu bình chọn");
      break;
    case "location":
      add(await prisma.user.count({ where: { locationId: id, deletedAt: null } }), "tài khoản");
      add(await prisma.site.count({ where: { locationId: id } }), "cụm công trình");
      break;
    case "site":
      add(await prisma.user.count({ where: { siteId: id, deletedAt: null } }), "tài khoản");
      add(await prisma.siteKpiSheet.count({ where: { siteId: id } }), "phiếu KPI cụm");
      add(await prisma.bchKpiSheet.count({ where: { siteId: id } }), "phiếu KPI cá nhân theo chức danh");
      add(await prisma.unitRep.count({ where: { unit: "SITE", unitId: id } }), "đại diện đơn vị");
      break;
    case "position":
      add(await prisma.user.count({ where: { positionId: id, deletedAt: null } }), "tài khoản");
      add(await prisma.voteCampaign.count({ where: { voterPositionIds: { has: id } } }), "cuộc bình chọn");
      break;
    case "grade":
      add(await prisma.user.count({ where: { gradeId: id, deletedAt: null } }), "tài khoản");
      add(await prisma.position.count({ where: { defaultGradeId: id } }), "chức vụ (cấp mặc định)");
      add(await prisma.voteCampaign.count({ where: { voterGradeIds: { has: id } } }), "cuộc bình chọn");
      break;
  }
  return out;
}

const MODEL = {
  block: (id: string) => prisma.block.findUnique({ where: { id } }),
  department: (id: string) => prisma.department.findUnique({ where: { id } }),
  location: (id: string) => prisma.location.findUnique({ where: { id } }),
  site: (id: string) => prisma.site.findUnique({ where: { id } }),
  position: (id: string) => prisma.position.findUnique({ where: { id } }),
  grade: (id: string) => prisma.grade.findUnique({ where: { id } }),
};

/** Xoá hẳn danh mục: chỉ khi chưa từng được dùng ở đâu (tài khoản, hồ sơ, tuyến duyệt, đợt xét…); đã dùng thì giữ “Ngừng dùng” */
/**
 * XOÁ SẠCH danh mục tổ chức (quản trị). Chỉ giữ Nhật ký + bản sao trong kho GitHub riêng.
 * Duy nhất bị chặn: còn NGƯỜI ĐANG LÀM VIỆC thuộc mục này (chuyển họ sang mục khác hoặc xoá tài khoản trước) —
 * nếu xoá thì những người đó không còn đơn vị / nơi làm / chức vụ / cấp bậc.
 * Tham chiếu khác (phân quyền, tuyến duyệt, bình chọn, KPI, cấu hình đợt/tiêu chí) được gỡ / xoá theo.
 */
export async function deleteOrgItem(admin: Actor, type: OrgType, id: string) {
  assertAdmin(admin);
  const item = await MODEL[type](id);
  if (!item) throw notFound("Không tìm thấy danh mục");
  await purgeLegacyHiddenUsers(admin); // tài khoản đã xoá theo cách cũ → xoá sạch trước
  const deptIds = type === "block" ? (await prisma.department.findMany({ where: { blockId: id }, select: { id: true } })).map((d) => d.id) : type === "department" ? [id] : [];
  const siteIds = type === "site" ? [id] : type === "location" ? (await prisma.site.findMany({ where: { locationId: id }, select: { id: true } })).map((x) => x.id) : [];
  const people = await prisma.user.count({ where: { deletedAt: null, code: { not: PLACEHOLDER_CODE },
    ...(deptIds.length ? { departmentId: { in: deptIds } } : type === "location" ? { OR: [{ locationId: id }, { siteId: { in: siteIds } }] } : type === "site" ? { siteId: id } : type === "position" ? { positionId: id } : type === "grade" ? { gradeId: id } : { id: "_" }) } });
  if (people) throw invalid(`Còn ${people} người đang thuộc “${item.name}”. Chuyển họ sang mục khác (Nhập Excel / Tài khoản) hoặc xoá tài khoản trước, rồi xoá lại.`);
  const used = await usage(type, id);
  const archive = await archiveDeleted(`to-chuc-${type}`, item.code, { type, item, usedBefore: used });
  await prisma.$transaction(async (tx) => {
    await placeholderUser(tx, { departmentIds: deptIds, positionId: type === "position" ? id : undefined, gradeId: type === "grade" ? id : undefined, locationId: type === "location" ? id : undefined });
    if (deptIds.length) {
      for (const c of await tx.voteCampaign.findMany({ where: { OR: [{ departmentIds: { hasSome: deptIds } }, { blockIds: { has: id } }] }, select: { id: true, departmentIds: true, blockIds: true } }))
        await tx.voteCampaign.update({ where: { id: c.id }, data: { departmentIds: c.departmentIds.filter((x) => !deptIds.includes(x)), blockIds: c.blockIds.filter((x) => x !== id) } });
      await tx.voteEntry.deleteMany({ where: { targetId: { in: [...deptIds, id] } } });
    }
    if (type === "location" || type === "site") {
      await tx.siteKpiSheet.deleteMany({ where: { siteId: { in: siteIds } } });
      await tx.siteKpiAssignment.deleteMany({ where: { siteId: { in: siteIds } } });
      await tx.bchKpiSheet.updateMany({ where: { siteId: { in: siteIds } }, data: { siteId: null } });
    }
    if (type === "position" || type === "grade") {
      if (type === "grade") await tx.position.updateMany({ where: { defaultGradeId: id }, data: { defaultGradeId: null } });
      for (const c of await tx.voteCampaign.findMany({ where: { OR: [{ voterGradeIds: { has: id } }, { voterPositionIds: { has: id } }] } }))
        await tx.voteCampaign.update({ where: { id: c.id }, data: { voterGradeIds: c.voterGradeIds.filter((x) => x !== id), voterPositionIds: c.voterPositionIds.filter((x) => x !== id) } });
    }
    await tx.unitRep.deleteMany({ where: { unitId: { in: [id, ...siteIds] } } }); // đại diện của đơn vị bị xoá
    if (type === "block") await tx.essaySheet.deleteMany({ where: { blockId: id } }); // phiếu tự luận của Khối/Ban
    if (type === "block") await tx.blockKpiSheet.deleteMany({ where: { blockId: id } }); // phiếu KPI Khối
    switch (type) {
      case "block": await tx.department.deleteMany({ where: { blockId: id } }); await tx.block.delete({ where: { id } }); break;
      case "department": await tx.department.delete({ where: { id } }); break;
      case "location": await tx.site.deleteMany({ where: { locationId: id } }); await tx.location.delete({ where: { id } }); break;
      case "site": await tx.site.delete({ where: { id } }); break;
      case "position": await tx.position.delete({ where: { id } }); break;
      case "grade": await tx.grade.delete({ where: { id } }); break;
    }
    await audit({ actorId: admin.id, action: "org.deleted", entityType: type, entityId: id, before: { code: item.code, name: item.name }, after: { referencesRemoved: used, archive: archive ?? "chưa cấu hình kho GitHub" } }, tx);
  }, { timeout: 120_000 });
  return { kept: false, used };
}

/** Thêm/sửa Khối/Ban và đồng bộ đơn vị "trực thuộc" của nó (người thuộc thẳng Khối/Ban, không qua phòng ban).
 *  Mỗi Khối/Ban luôn có đúng 1 đơn vị trực thuộc: cùng tên, cùng trạng thái; mã = mã Khối (trùng mã phòng ban khác → thêm -TT). */
export async function saveBlock(id: string | undefined, base: { code: string; name: string; active: boolean }) {
  return prisma.$transaction(async (tx) => {
    const block = id ? await tx.block.update({ where: { id }, data: base }) : await tx.block.create({ data: base });
    const direct = await tx.department.findFirst({ where: { blockId: block.id, isDirect: true } });
    const taken = await tx.department.findFirst({ where: { code: base.code, NOT: direct ? { id: direct.id } : undefined } });
    const code = taken ? `${base.code}-TT` : base.code;
    if (direct) await tx.department.update({ where: { id: direct.id }, data: { code, name: base.name, active: base.active } });
    else await tx.department.create({ data: { code, name: base.name, active: base.active, blockId: block.id, isDirect: true } });
    return block;
  });
}

/** Nhãn đơn vị trong ô chọn: đơn vị trực thuộc hiện "Trực thuộc <Khối/Ban>" */
export const deptLabel = (d: { name: string; isDirect: boolean; block: { name: string } }) => (d.isDirect ? `Trực thuộc ${d.block.name}` : d.name);

/** Đại diện đánh giá của đơn vị (Cụm công trình / Khối-Ban). Người được chọn tự thành TÀI KHOẢN ĐÁNH GIÁ (được đăng nhập). */
export async function saveUnitReps(admin: Actor, unit: "SITE" | "BLOCK", unitId: string, userIds: string[]) {
  assertAdmin(admin);
  const ok = unit === "SITE" ? await prisma.site.findUnique({ where: { id: unitId } }) : await prisma.block.findUnique({ where: { id: unitId } });
  if (!ok) throw notFound();
  const ids = [...new Set(userIds)];
  if (ids.length > 10) throw invalid("Tối đa 10 đại diện cho 1 đơn vị");
  const users = await prisma.user.findMany({ where: { id: { in: ids }, active: true, deletedAt: null }, select: { id: true } });
  if (users.length !== ids.length) throw invalid("Có người không tồn tại hoặc đang khóa");
  const before = (await prisma.unitRep.findMany({ where: { unit, unitId }, select: { userId: true } })).map((x) => x.userId);
  await prisma.$transaction([
    prisma.unitRep.deleteMany({ where: { unit, unitId } }),
    prisma.unitRep.createMany({ data: ids.map((userId) => ({ unit, unitId, userId })) }),
    prisma.user.updateMany({ where: { id: { in: ids } }, data: { evaluator: true } }),
    prisma.userRole.createMany({ data: ids.map((userId) => ({ userId, role: "MANAGER" as const })), skipDuplicates: true }), // đại diện = Cấp 1
  ]);
  await audit({ actorId: admin.id, action: "org.reps_saved", entityType: unit === "SITE" ? "Site" : "Block", entityId: unitId, before: { userIds: before }, after: { userIds: ids } });
  // Khối mới có đại diện khi đợt đang chạy → tự thêm phiếu KPI Khối (không cần tạm dừng đợt)
  if (unit === "BLOCK" && ids.length) { const { fillBlockKpiSheets } = await import("./block-kpi"); await fillBlockKpiSheets(admin.id); }
}
