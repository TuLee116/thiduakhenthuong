-- Mẫu KPI tập thể Cụm công trình V21 (file final KPI_15_cum_CT_BCH_V21): như V20, Tiêu chí 01 chấm theo mốc điểm (tối đa 35),
-- giải trình phù hợp +10% số điểm đạt ở mốc. Sao chép từ mẫu cụm ĐANG MẶC ĐỊNH (giữ các chỉnh sửa BKS đã làm: V20 / V20-Rn),
-- bảo đảm thang Tiêu chí 01 theo mốc điểm; đặt V21 làm mặc định cho đợt mới. Mẫu cũ giữ nguyên (đợt / phiếu đang dùng không đổi).
INSERT INTO "SiteKpiTemplate" ("id", "code", "name", "config", "active", "isDefault", "updatedAt")
SELECT gen_random_uuid()::text, 'V21', 'KPI tập thể Cụm công trình – V21 (final)',
  jsonb_set(jsonb_set(t."config"::jsonb, '{v18,tc1Bands}', '[{"min":0,"score":0},{"min":0.7,"score":5},{"min":0.75,"score":10},{"min":0.8,"score":15},{"min":0.85,"score":20},{"min":0.9,"score":25},{"min":0.95,"score":30},{"min":1,"score":35}]'::jsonb), '{v18,tc1Points}', 'true'::jsonb),
  true, false, CURRENT_TIMESTAMP
FROM "SiteKpiTemplate" t
WHERE t."id" = COALESCE(
    (SELECT "id" FROM "SiteKpiTemplate" WHERE "isDefault" AND "config"::jsonb #>> '{v18,penaltyUnit}' = 'ty' ORDER BY "updatedAt" DESC LIMIT 1),
    (SELECT "id" FROM "SiteKpiTemplate" WHERE "code" = 'V20'))
  AND NOT EXISTS (SELECT 1 FROM "SiteKpiTemplate" WHERE "code" = 'V21');

-- Đợt chưa công bố đang dùng mẫu nguồn (cùng cấu hình) → chuyển sang V21. Phiếu đã tạo giữ cấu hình riêng (điểm không đổi).
UPDATE "Period" SET "siteKpiTemplateId" = (SELECT "id" FROM "SiteKpiTemplate" WHERE "code" = 'V21')
WHERE "status" <> 'PUBLISHED' AND "siteKpiTemplateId" IN (
  SELECT s."id" FROM "SiteKpiTemplate" s, "SiteKpiTemplate" v
  WHERE v."code" = 'V21' AND s."code" <> 'V21' AND s."config"::jsonb = v."config"::jsonb);

UPDATE "SiteKpiTemplate" SET "isDefault" = ("code" = 'V21') WHERE EXISTS (SELECT 1 FROM "SiteKpiTemplate" WHERE "code" = 'V21');
