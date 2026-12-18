-- KPI cụm V20: Tiêu chí 01 chấm theo mốc điểm tỷ trọng (tối đa 35); giải trình phù hợp +10% số điểm đạt ở mốc.
-- Áp cho mẫu V20 (và các phiên bản sửa từ V20: phạt theo tỷ đồng) + phiếu KPI cụm CHƯA CHỐT đang dùng các mẫu đó. Phiếu đã chốt giữ nguyên.
UPDATE "SiteKpiTemplate"
SET "config" = jsonb_set(jsonb_set("config"::jsonb, '{v18,tc1Bands}', '[{"min":0,"score":0},{"min":0.7,"score":5},{"min":0.75,"score":10},{"min":0.8,"score":15},{"min":0.85,"score":20},{"min":0.9,"score":25},{"min":0.95,"score":30},{"min":1,"score":35}]'::jsonb), '{v18,tc1Points}', 'true'::jsonb)
WHERE "config"::jsonb #>> '{v18,penaltyUnit}' = 'ty' AND COALESCE("config"::jsonb #>> '{v18,tc1Points}', 'false') <> 'true';

UPDATE "SiteKpiSheet"
SET "config" = jsonb_set(jsonb_set("config"::jsonb, '{v18,tc1Bands}', '[{"min":0,"score":0},{"min":0.7,"score":5},{"min":0.75,"score":10},{"min":0.8,"score":15},{"min":0.85,"score":20},{"min":0.9,"score":25},{"min":0.95,"score":30},{"min":1,"score":35}]'::jsonb), '{v18,tc1Points}', 'true'::jsonb)
WHERE "status" <> 'FINALIZED' AND "config"::jsonb #>> '{v18,penaltyUnit}' = 'ty' AND COALESCE("config"::jsonb #>> '{v18,tc1Points}', 'false') <> 'true';
