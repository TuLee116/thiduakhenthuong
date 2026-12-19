-- Đổi tên chức danh "Chỉ huy trưởng (hiện trường)" / "Chỉ huy trưởng Hiện trường" → "Chỉ huy trưởng"
-- (danh mục chức vụ, chức danh ghi tay của CBNV, mẫu KPI chức danh, ảnh chụp thông tin trên các phiếu). Không đổi điểm.
UPDATE "Position" SET "name" = 'Chỉ huy trưởng'
  WHERE lower(btrim("name")) IN ('chỉ huy trưởng (hiện trường)', 'chỉ huy trưởng hiện trường');
UPDATE "User" SET "titleText" = 'Chỉ huy trưởng'
  WHERE lower(btrim("titleText")) IN ('chỉ huy trưởng (hiện trường)', 'chỉ huy trưởng hiện trường');

UPDATE "BchKpiTemplate" SET "config" = replace(replace("config"::text,
  '"Chỉ huy trưởng (hiện trường)"', '"Chỉ huy trưởng"'), '"Chỉ huy trưởng Hiện trường"', '"Chỉ huy trưởng"')::jsonb
  WHERE "config"::text LIKE '%"Chỉ huy trưởng (hiện trường)"%' OR "config"::text LIKE '%"Chỉ huy trưởng Hiện trường"%';

UPDATE "BchKpiSheet" SET "snapshot" = replace(replace("snapshot"::text,
  '"Chỉ huy trưởng (hiện trường)"', '"Chỉ huy trưởng"'), '"Chỉ huy trưởng Hiện trường"', '"Chỉ huy trưởng"')::jsonb
  WHERE "snapshot"::text LIKE '%"Chỉ huy trưởng (hiện trường)"%' OR "snapshot"::text LIKE '%"Chỉ huy trưởng Hiện trường"%';
UPDATE "SiteKpiSheet" SET "snapshot" = replace(replace("snapshot"::text,
  '"Chỉ huy trưởng (hiện trường)"', '"Chỉ huy trưởng"'), '"Chỉ huy trưởng Hiện trường"', '"Chỉ huy trưởng"')::jsonb
  WHERE "snapshot"::text LIKE '%"Chỉ huy trưởng (hiện trường)"%' OR "snapshot"::text LIKE '%"Chỉ huy trưởng Hiện trường"%';
UPDATE "BlockKpiSheet" SET "snapshot" = replace(replace("snapshot"::text,
  '"Chỉ huy trưởng (hiện trường)"', '"Chỉ huy trưởng"'), '"Chỉ huy trưởng Hiện trường"', '"Chỉ huy trưởng"')::jsonb
  WHERE "snapshot"::text LIKE '%"Chỉ huy trưởng (hiện trường)"%' OR "snapshot"::text LIKE '%"Chỉ huy trưởng Hiện trường"%';
UPDATE "EssaySheet" SET "snapshot" = replace(replace("snapshot"::text,
  '"Chỉ huy trưởng (hiện trường)"', '"Chỉ huy trưởng"'), '"Chỉ huy trưởng Hiện trường"', '"Chỉ huy trưởng"')::jsonb
  WHERE "snapshot"::text LIKE '%"Chỉ huy trưởng (hiện trường)"%' OR "snapshot"::text LIKE '%"Chỉ huy trưởng Hiện trường"%';
UPDATE "VoteBallot" SET "snapshot" = replace(replace("snapshot"::text,
  '"Chỉ huy trưởng (hiện trường)"', '"Chỉ huy trưởng"'), '"Chỉ huy trưởng Hiện trường"', '"Chỉ huy trưởng"')::jsonb
  WHERE "snapshot"::text LIKE '%"Chỉ huy trưởng (hiện trường)"%' OR "snapshot"::text LIKE '%"Chỉ huy trưởng Hiện trường"%';
