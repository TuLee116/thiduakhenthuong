import { z } from "zod";
import { syncSiteSnapshots } from "@/server/services/site-snapshots";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { canAdmin, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { forbidden, invalid } from "@/lib/errors";
import { deleteOrgItem, saveBlock, saveUnitReps } from "@/server/services/org";
import { syncSiteProjects } from "@/server/services/site-projects";
import { applyPositionDefaults, POSITION_DEFAULT_ROLES } from "@/server/services/userCreate";

const schema = z.object({
  type: z.enum(["block", "department", "location", "site", "position", "grade"]),
  id: z.string().optional(),
  code: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1).max(200),
  parentId: z.string().optional(),
  locationType: z.enum(["OFFICE", "CLUSTER"]).optional(),
  level: z.number().int().optional(),
  defaultGradeId: z.string().nullable().optional(),
  defaultRoles: z.array(z.enum(POSITION_DEFAULT_ROLES)).optional(),
  active: z.boolean().default(true),
  /** Cụm công trình: có chấm KPI tập thể cụm (false = chỉ đánh giá cá nhân, vd cụm nhà tư) */
  clusterKpi: z.boolean().optional(),
  /** Cụm công trình: danh sách công trình (thay thế toàn bộ khi gửi) */
  projects: z.array(z.object({
    code: z.string().trim().min(1, "Nhập Mã CT").max(40),
    name: z.string().trim().min(1, "Nhập tên công trình").max(300),
    parts: z.string().trim().max(1000).optional().nullable(),
  })).max(500).optional(),
});

/** Thêm / sửa danh mục tổ chức (không xóa cứng để giữ lịch sử — dùng active=false) */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, schema);
  const base = { code: b.code, name: b.name, active: b.active };
  let r: { id: string };
  let rolesAdded = 0;
  switch (b.type) {
    case "block":
      r = await saveBlock(b.id, base);
      { const { fillBlockKpiSheets } = await import("@/server/services/block-kpi"); await fillBlockKpiSheets(a.id); } // sửa mã Khối khớp mẫu → tự có phiếu KPI Khối
      break;
    case "department":
      if (!b.parentId) throw invalid("Cần chọn Khối / Ban");
      if (b.id && (await prisma.department.findUnique({ where: { id: b.id } }))?.isDirect)
        throw invalid("Đơn vị trực thuộc Khối/Ban được cập nhật tự động theo Khối/Ban — sửa ở mục Khối / Ban.");
      r = b.id ? await prisma.department.update({ where: { id: b.id }, data: { ...base, blockId: b.parentId } }) : await prisma.department.create({ data: { ...base, blockId: b.parentId } });
      break;
    case "location":
      r = b.id ? await prisma.location.update({ where: { id: b.id }, data: { ...base, type: b.locationType ?? "CLUSTER" } }) : await prisma.location.create({ data: { ...base, type: b.locationType ?? "CLUSTER" } });
      if (b.id) await prisma.$transaction((tx) => syncSiteSnapshots(tx, { locationId: b.id! }));
      break;
    case "site":
      {
        if (!b.parentId) throw invalid("Cần chọn Khu vực công trình");
        const pj = b.projects;
        if (pj) {
          const taken = await prisma.siteProject.findFirst({ where: { code: { in: pj.map((x) => x.code) }, ...(b.id ? { siteId: { not: b.id } } : {}) }, include: { site: true } });
          if (taken) throw invalid(`Mã CT ${taken.code} đang thuộc cụm ${taken.site.name} (${taken.site.code})`);
        }
        const siteId = b.id;
        r = await prisma.$transaction(async (tx) => {
          const prev = siteId ? await tx.site.findUnique({ where: { id: siteId } }) : null;
          const kpi = b.clusterKpi === undefined ? {} : { clusterKpi: b.clusterKpi };
          const site = siteId ? await tx.site.update({ where: { id: siteId }, data: { ...base, ...kpi, locationId: b.parentId! } }) : await tx.site.create({ data: { ...base, ...kpi, locationId: b.parentId! } });
          // Cụm đổi khu vực → người thuộc cụm đổi khu vực theo
          if (prev && prev.locationId !== site.locationId) await tx.user.updateMany({ where: { siteId: site.id }, data: { locationId: site.locationId } });
          if (pj) await syncSiteProjects(tx, site, pj);
          // Đổi mã / tên / khu vực cụm → cập nhật nhãn trên các phiếu đã tạo
          if (prev) await syncSiteSnapshots(tx, { siteIds: [site.id] });
          return site;
        });
      }
      break;
    case "position":
      {
        // Vai trò tự cấp = cấp quyền hàng loạt → cần thêm quyền mục Tài khoản (không chỉ Tổ chức)
        const want = b.defaultRoles ? [...new Set(b.defaultRoles)].sort() : undefined;
        if (want) {
          const cur = b.id ? ((await prisma.position.findUnique({ where: { id: b.id }, select: { defaultRoles: true } }))?.defaultRoles ?? []) : [];
          if (want.join() !== [...cur].sort().join() && !canAdmin(a, "tai-khoan")) throw forbidden("Đổi vai trò tự cấp của chức vụ cần quyền mục Tài khoản");
        }
        const data = { ...base, defaultGradeId: b.defaultGradeId || null, ...(want ? { defaultRoles: want } : {}) };
        // Lưu chức vụ + cấp bổ sung vai trò mặc định cho người đang giữ chức vụ (chỉ thêm, không gỡ vai trò đã có)
        r = await prisma.$transaction(async (tx) => {
          const p = b.id ? await tx.position.update({ where: { id: b.id }, data }) : await tx.position.create({ data });
          rolesAdded = await applyPositionDefaults(tx, p.id, p.defaultRoles);
          return p;
        });
      }
      break;
    case "grade":
      r = b.id ? await prisma.grade.update({ where: { id: b.id }, data: { ...base, level: b.level ?? 0 } }) : await prisma.grade.create({ data: { ...base, level: b.level ?? 0 } });
      break;
  }
  await audit({ actorId: a.id, action: b.id ? "org.updated" : "org.created", entityType: b.type, entityId: r.id, after: { ...b, ...(rolesAdded ? { rolesAdded } : {}) } });
  return { id: r.id, rolesAdded };
});

/** Xoá hẳn danh mục đang "Ngừng dùng" và chưa từng được dùng */
export const DELETE = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ type: z.enum(["block", "department", "location", "site", "position", "grade"]), id: z.string().min(1) }));
  return deleteOrgItem(a, b.type, b.id);
});

/** Đại diện đánh giá của Cụm công trình / Khối-Ban */
export const PUT = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ unit: z.enum(["SITE", "BLOCK"]), unitId: z.string().min(1), userIds: z.array(z.string()).max(10) }));
  await saveUnitReps(a, b.unit, b.unitId, b.userIds);
});
