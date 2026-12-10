import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";

export type OrgType = "block" | "department" | "location" | "site" | "position" | "grade";

/** Đếm nơi đang/đã tham chiếu tới danh mục (kể cả trong cấu hình JSON và ảnh chụp hồ sơ) */
async function usage(type: OrgType, id: string): Promise<string[]> {
  const like = `%"${id}"%`;
  const jsonHits = async (sql: Prisma.Sql) => Number((await prisma.$queryRaw<{ n: bigint }[]>(sql))[0]?.n ?? 0);
  const out: string[] = [];
  const add = (n: number, what: string) => n > 0 && out.push(`${n} ${what}`);
  switch (type) {
    case "block": {
      add(await prisma.department.count({ where: { blockId: id, isDirect: false } }), "phòng ban");
      // Đơn vị trực thuộc (ẩn) của Khối/Ban: tính chung vào Khối/Ban
      const direct = await prisma.department.findFirst({ where: { blockId: id, isDirect: true } });
      if (direct) out.push(...(await usage("department", direct.id)));
      add(await prisma.evaluation.count({ where: { snapBlockId: id } }), "hồ sơ đánh giá");
      add(await prisma.voteCampaign.count({ where: { blockIds: { has: id } } }), "cuộc bình chọn");
      add(await prisma.voteEntry.count({ where: { targetId: id } }), "phiếu bình chọn");
      break;
    }
    case "department":
      add(await prisma.user.count({ where: { departmentId: id } }), "tài khoản");
      add(await prisma.userScope.count({ where: { departmentId: id } }), "phạm vi phân quyền");
      add(await prisma.evaluation.count({ where: { OR: [{ snapDepartmentId: id }, { subjectDeptId: id }] } }), "hồ sơ đánh giá");
      add(await prisma.deptAssignment.count({ where: { departmentId: id } }), "phân công chấm phòng ban");
      add(await prisma.routeRule.count({ where: { departmentId: id } }), "tuyến duyệt");
      add(await jsonHits(Prisma.sql`SELECT count(*) AS n FROM "Period" WHERE "audience"::text LIKE ${like}`), "đợt xét (đối tượng)");
      add(await prisma.voteCampaign.count({ where: { departmentIds: { has: id } } }), "cuộc bình chọn");
      add(await prisma.voteEntry.count({ where: { targetId: id } }), "phiếu bình chọn");
      break;
    case "location":
      add(await prisma.user.count({ where: { locationId: id } }), "tài khoản");
      add(await prisma.site.count({ where: { locationId: id } }), "cụm công trình");
      add(await prisma.evaluation.count({ where: { snapLocationId: id } }), "hồ sơ đánh giá");
      add(await prisma.routeRule.count({ where: { locationId: id } }), "tuyến duyệt");
      add(await jsonHits(Prisma.sql`SELECT count(*) AS n FROM "Period" WHERE "audience"::text LIKE ${like}`), "đợt xét (đối tượng)");
      break;
    case "site":
      add(await prisma.user.count({ where: { siteId: id } }), "tài khoản");
      add(await prisma.evaluation.count({ where: { snapSiteId: id } }), "hồ sơ đánh giá");
      add(await prisma.routeRule.count({ where: { siteId: id } }), "tuyến duyệt");
      add(await prisma.siteKpiSheet.count({ where: { siteId: id } }), "phiếu KPI cụm");
      add(await prisma.bchKpiSheet.count({ where: { siteId: id } }), "phiếu KPI cá nhân BCH");
      break;
    case "position":
      add(await prisma.user.count({ where: { positionId: id } }), "tài khoản");
      add(await prisma.evaluation.count({ where: { snapPositionId: id } }), "hồ sơ đánh giá");
      add(await prisma.routeRule.count({ where: { positionId: id } }), "tuyến duyệt");
      add(await jsonHits(Prisma.sql`SELECT count(*) AS n FROM "Period" WHERE "audience"::text LIKE ${like}`), "đợt xét (đối tượng)");
      add(await jsonHits(Prisma.sql`SELECT count(*) AS n FROM "CriteriaVersion" WHERE "appliesTo"::text LIKE ${like}`), "bộ tiêu chí");
      add(await prisma.accessPolicy.count({ where: { positionIds: { has: id } } }), "quyền màn hình tổng");
      add(await prisma.voteCampaign.count({ where: { voterPositionIds: { has: id } } }), "cuộc bình chọn");
      break;
    case "grade":
      add(await prisma.user.count({ where: { gradeId: id } }), "tài khoản");
      add(await prisma.position.count({ where: { defaultGradeId: id } }), "chức vụ (cấp mặc định)");
      add(await prisma.evaluation.count({ where: { snapGradeId: id } }), "hồ sơ đánh giá");
      add(await jsonHits(Prisma.sql`SELECT count(*) AS n FROM "CriteriaVersion" WHERE "appliesTo"::text LIKE ${like}`), "bộ tiêu chí");
      add(await prisma.accessPolicy.count({ where: { gradeIds: { has: id } } }), "quyền màn hình tổng");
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
export async function deleteOrgItem(admin: Actor, type: OrgType, id: string) {
  assertAdmin(admin);
  const item = await MODEL[type](id);
  if (!item) throw notFound("Không tìm thấy danh mục");
  const used = await usage(type, id);
  if (used.length) {
    // Đã dùng → xoá khỏi danh mục đang dùng (ngừng dùng, ẩn), giữ bản ghi cho lịch sử
    const data = { active: false };
    if (type === "block") await prisma.$transaction([prisma.block.update({ where: { id }, data }), prisma.department.updateMany({ where: { blockId: id, isDirect: true }, data })]);
    else await (MODEL_UPDATE[type] as (a: { where: { id: string }; data: { active: boolean } }) => Promise<unknown>)({ where: { id }, data });
    await audit({ actorId: admin.id, action: "org.deleted", entityType: type, entityId: id, before: { code: item.code, name: item.name }, after: { keptForHistory: used } });
    return { kept: true, used };
  }
  switch (type) {
    case "block":
      await prisma.$transaction([prisma.department.deleteMany({ where: { blockId: id, isDirect: true } }), prisma.block.delete({ where: { id } })]);
      break;
    case "department": await prisma.department.delete({ where: { id } }); break;
    case "location": await prisma.location.delete({ where: { id } }); break;
    case "site": await prisma.site.delete({ where: { id } }); break;
    case "position": await prisma.position.delete({ where: { id } }); break;
    case "grade": await prisma.grade.delete({ where: { id } }); break;
  }
  await audit({ actorId: admin.id, action: "org.deleted", entityType: type, entityId: id, before: { code: item.code, name: item.name } });
  return { kept: false, used: [] as string[] };
}

const MODEL_UPDATE = {
  block: (a: Prisma.BlockUpdateArgs) => prisma.block.update(a),
  department: (a: Prisma.DepartmentUpdateArgs) => prisma.department.update(a),
  location: (a: Prisma.LocationUpdateArgs) => prisma.location.update(a),
  site: (a: Prisma.SiteUpdateArgs) => prisma.site.update(a),
  position: (a: Prisma.PositionUpdateArgs) => prisma.position.update(a),
  grade: (a: Prisma.GradeUpdateArgs) => prisma.grade.update(a),
};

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
