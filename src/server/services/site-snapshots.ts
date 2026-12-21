/**
 * Đồng bộ mã / tên cụm và khu vực trên các phiếu đã tạo khi Tổ chức đổi (phiếu lưu bản chụp lúc tạo).
 * Chỉ đổi nhãn hiển thị — không đổi số liệu, điểm.
 */
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function syncSiteSnapshots(tx: Tx, where: { siteIds?: string[]; locationId?: string }) {
  if (where.locationId) {
    await tx.$executeRaw`
      UPDATE "SiteKpiSheet" s SET "snapshot" = s."snapshot" || jsonb_build_object('code', t.code, 'name', t.name, 'location', l.name)
      FROM "Site" t JOIN "Location" l ON l.id = t."locationId" WHERE s."siteId" = t.id AND t."locationId" = ${where.locationId}`;
    await tx.$executeRaw`
      UPDATE "BchKpiSheet" s SET "snapshot" = jsonb_set(s."snapshot", '{site}', jsonb_build_object('code', t.code, 'name', t.name, 'location', l.name))
      FROM "Site" t JOIN "Location" l ON l.id = t."locationId" WHERE s."siteId" = t.id AND t."locationId" = ${where.locationId} AND s."snapshot" ? 'site' AND jsonb_typeof(s."snapshot"->'site') = 'object'`;
  }
  for (const id of where.siteIds ?? []) {
    await tx.$executeRaw`
      UPDATE "SiteKpiSheet" s SET "snapshot" = s."snapshot" || jsonb_build_object('code', t.code, 'name', t.name, 'location', l.name)
      FROM "Site" t JOIN "Location" l ON l.id = t."locationId" WHERE s."siteId" = t.id AND t.id = ${id}`;
    await tx.$executeRaw`
      UPDATE "BchKpiSheet" s SET "snapshot" = jsonb_set(s."snapshot", '{site}', jsonb_build_object('code', t.code, 'name', t.name, 'location', l.name))
      FROM "Site" t JOIN "Location" l ON l.id = t."locationId" WHERE s."siteId" = t.id AND t.id = ${id} AND jsonb_typeof(s."snapshot"->'site') = 'object'`;
  }
}
