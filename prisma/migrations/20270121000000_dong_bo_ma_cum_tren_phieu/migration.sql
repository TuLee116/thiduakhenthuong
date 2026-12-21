-- Đồng bộ mã / tên cụm và khu vực trên các phiếu đã tạo theo Tổ chức hiện tại (phiếu lưu bản chụp lúc tạo). Không đổi số liệu, điểm.
UPDATE "SiteKpiSheet" s SET "snapshot" = s."snapshot" || jsonb_build_object('code', t.code, 'name', t.name, 'location', l.name)
FROM "Site" t JOIN "Location" l ON l.id = t."locationId" WHERE s."siteId" = t.id;
UPDATE "BchKpiSheet" s SET "snapshot" = jsonb_set(s."snapshot", '{site}', jsonb_build_object('code', t.code, 'name', t.name, 'location', l.name))
FROM "Site" t JOIN "Location" l ON l.id = t."locationId" WHERE s."siteId" = t.id AND jsonb_typeof(s."snapshot"->'site') = 'object';
