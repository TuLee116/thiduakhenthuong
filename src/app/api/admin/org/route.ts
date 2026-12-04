import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid } from "@/lib/errors";
import { deleteOrgItem } from "@/server/services/org";

const schema = z.object({
  type: z.enum(["block", "department", "location", "site", "position", "grade"]),
  id: z.string().optional(),
  code: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1).max(200),
  parentId: z.string().optional(),
  locationType: z.enum(["OFFICE", "CLUSTER"]).optional(),
  level: z.number().int().optional(),
  defaultGradeId: z.string().nullable().optional(),
  active: z.boolean().default(true),
});

/** Thêm / sửa danh mục tổ chức (không xóa cứng để giữ lịch sử — dùng active=false) */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, schema);
  const base = { code: b.code, name: b.name, active: b.active };
  let r: { id: string };
  switch (b.type) {
    case "block":
      r = b.id ? await prisma.block.update({ where: { id: b.id }, data: base }) : await prisma.block.create({ data: base });
      break;
    case "department":
      if (!b.parentId) throw invalid("Cần chọn Khối");
      r = b.id ? await prisma.department.update({ where: { id: b.id }, data: { ...base, blockId: b.parentId } }) : await prisma.department.create({ data: { ...base, blockId: b.parentId } });
      break;
    case "location":
      r = b.id ? await prisma.location.update({ where: { id: b.id }, data: { ...base, type: b.locationType ?? "CLUSTER" } }) : await prisma.location.create({ data: { ...base, type: b.locationType ?? "CLUSTER" } });
      break;
    case "site":
      if (!b.parentId) throw invalid("Cần chọn Khu vực công trình");
      r = b.id ? await prisma.site.update({ where: { id: b.id }, data: { ...base, locationId: b.parentId } }) : await prisma.site.create({ data: { ...base, locationId: b.parentId } });
      break;
    case "position":
      {
        const data = { ...base, defaultGradeId: b.defaultGradeId || null };
        r = b.id ? await prisma.position.update({ where: { id: b.id }, data }) : await prisma.position.create({ data });
      }
      break;
    case "grade":
      r = b.id ? await prisma.grade.update({ where: { id: b.id }, data: { ...base, level: b.level ?? 0 } }) : await prisma.grade.create({ data: { ...base, level: b.level ?? 0 } });
      break;
  }
  await audit({ actorId: a.id, action: b.id ? "org.updated" : "org.created", entityType: b.type, entityId: r.id, after: b });
  return { id: r.id };
});

/** Xoá hẳn danh mục đang "Ngừng dùng" và chưa từng được dùng */
export const DELETE = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ type: z.enum(["block", "department", "location", "site", "position", "grade"]), id: z.string().min(1) }));
  await deleteOrgItem(a, b.type, b.id);
});
