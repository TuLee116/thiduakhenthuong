-- Chỉnh cấp bậc & chức vụ theo "Sơ đồ tổ chức phân cấp bậc các chức danh" (29/10/2026)
--   Cấp 1 tách 1A (TGĐ) / 1B (Phó TGĐ); HĐQT: Chủ tịch, Phó Chủ tịch; 2A đủ 8 chức danh;
--   bỏ cấp 6 (không đánh giá). Không xóa thứ đã có người dùng — chỉ ngừng dùng.

-- 1) Cấp 1 → 1A (giữ nguyên người đã gán), thêm 1B
UPDATE "Grade" SET "code" = '1A' WHERE "code" = '1' AND NOT EXISTS (SELECT 1 FROM "Grade" WHERE "code" = '1A');
INSERT INTO "Grade" ("id", "code", "name", "level", "active") VALUES
  (gen_random_uuid()::text, 'HDQT', 'Hội đồng Quản trị', 100, true),
  (gen_random_uuid()::text, '1A', 'Ban Tổng Giám đốc – Tổng Giám đốc', 95, true),
  (gen_random_uuid()::text, '1B', 'Ban Tổng Giám đốc – Phó Tổng Giám đốc', 90, true),
  (gen_random_uuid()::text, '2A', 'Ban Giám đốc Điều hành – Ban Trợ lý', 80, true),
  (gen_random_uuid()::text, '2B', 'Ban Điều hành – Giám đốc Dự án, Giám đốc Chiến lược kiêm Trợ lý TGĐ', 70, true),
  (gen_random_uuid()::text, '2C', 'Ban Điều hành – Quản lý dự án, Trưởng phòng, Trưởng ban', 60, true),
  (gen_random_uuid()::text, '2D', 'Ban Điều hành – Chỉ huy trưởng, Phó phòng, Phó ban, Thư ký TGĐ, Chuyên viên cấp cao', 50, true),
  (gen_random_uuid()::text, '3A', 'Ban Chức năng – Trưởng bộ phận, Chỉ huy phó', 40, true),
  (gen_random_uuid()::text, '3B', 'Ban Chức năng – Chuyên viên chính, Trưởng nhóm', 30, true),
  (gen_random_uuid()::text, '4A', 'Cán bộ Quản lý – Chuyên viên, Giám sát chính', 20, true),
  (gen_random_uuid()::text, '5',  'Cán bộ Nhân viên', 10, true)
ON CONFLICT ("code") DO NOTHING;

-- Tên & thứ bậc chuẩn cho các mã theo sơ đồ
UPDATE "Grade" g SET "name" = v."name", "level" = v."level"
FROM (VALUES
  ('HDQT', 'Hội đồng Quản trị', 100),
  ('1A', 'Ban Tổng Giám đốc – Tổng Giám đốc', 95),
  ('1B', 'Ban Tổng Giám đốc – Phó Tổng Giám đốc', 90),
  ('2A', 'Ban Giám đốc Điều hành – Ban Trợ lý', 80),
  ('2B', 'Ban Điều hành – Giám đốc Dự án, Giám đốc Chiến lược kiêm Trợ lý TGĐ', 70)
) v ("code", "name", "level")
WHERE g."code" = v."code";

-- 2) Chức danh theo sơ đồ
INSERT INTO "Position" ("id", "code", "name", "active") VALUES
  (gen_random_uuid()::text, 'CTHDQT',  'Chủ tịch Hội đồng Quản trị', true),
  (gen_random_uuid()::text, 'PCTHDQT', 'Phó Chủ tịch Hội đồng Quản trị', true),
  (gen_random_uuid()::text, 'TGD',     'Tổng Giám đốc', true),
  (gen_random_uuid()::text, 'PTGD',    'Phó Tổng Giám đốc', true),
  (gen_random_uuid()::text, 'CVPTL',   'Chánh văn phòng kiêm Trợ lý Chủ tịch HĐQT', true),
  (gen_random_uuid()::text, 'GDTCKT',  'Giám đốc Tài chính - Kế toán', true),
  (gen_random_uuid()::text, 'GDNSTH',  'Giám đốc Nhân sự - Tổng hợp', true),
  (gen_random_uuid()::text, 'GDKTKH',  'Giám đốc Khối Kinh tế - Kế hoạch', true),
  (gen_random_uuid()::text, 'GDHTNT',  'Giám đốc Khối Hoàn thiện - Nội thất', true),
  (gen_random_uuid()::text, 'GDKKT',   'Giám đốc Khối Kỹ thuật', true),
  (gen_random_uuid()::text, 'GDCNCDS', 'Giám đốc Khối Công nghệ và Chuyển đổi số', true),
  (gen_random_uuid()::text, 'GDDH',    'Giám đốc Điều hành', true),
  (gen_random_uuid()::text, 'GDDA',    'Giám đốc Dự án', true),
  (gen_random_uuid()::text, 'GDCL',    'Giám đốc Chiến lược kiêm Trợ lý TGĐ', true)
ON CONFLICT ("code") DO NOTHING;
UPDATE "Position" SET "name" = 'Giám đốc Chiến lược kiêm Trợ lý TGĐ' WHERE "code" = 'GDCL' AND "name" = 'Giám đốc Chiến lược';

-- Cấp mặc định (ghi đè cho các mã thuộc sơ đồ)
UPDATE "Position" x SET "defaultGradeId" = g."id"
FROM (VALUES
  ('CTHDQT','HDQT'),('PCTHDQT','HDQT'),('TGD','1A'),('PTGD','1B'),
  ('CVPTL','2A'),('GDTCKT','2A'),('GDNSTH','2A'),('GDKTKH','2A'),('GDHTNT','2A'),('GDKKT','2A'),('GDCNCDS','2A'),('GDDH','2A'),
  ('GDDA','2B'),('GDCL','2B')
) m ("pos", "grade")
JOIN "Grade" g ON g."code" = m."grade"
WHERE x."code" = m."pos";

-- Phó TGĐ đang ở cấp 1A (do tách cấp 1) → 1B
UPDATE "User" u SET "gradeId" = (SELECT "id" FROM "Grade" WHERE "code" = '1B')
FROM "Position" p
WHERE u."positionId" = p."id" AND p."code" = 'PTGD' AND u."gradeId" = (SELECT "id" FROM "Grade" WHERE "code" = '1A');

-- 3) Bỏ chức danh không có trong sơ đồ (Thành viên HĐQT, Trợ lý) và cấp 6 cùng chức danh của cấp 6
--    Chưa ai dùng → xóa; đã có người → ngừng dùng
CREATE TEMP TABLE _bo_pos AS
SELECT p."id" FROM "Position" p
LEFT JOIN "Grade" g ON g."id" = p."defaultGradeId"
WHERE p."code" IN ('TVHDQT', 'TL') OR (g."code" = '6' AND p."code" IN ('BV', 'TV', 'LX', 'TTTNC'));

DELETE FROM "Position" p WHERE p."id" IN (SELECT "id" FROM _bo_pos) AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."positionId" = p."id");
UPDATE "Position" SET "active" = false WHERE "id" IN (SELECT "id" FROM _bo_pos);

UPDATE "Position" SET "defaultGradeId" = NULL
WHERE "defaultGradeId" = (SELECT "id" FROM "Grade" WHERE "code" = '6')
  AND EXISTS (SELECT 1 FROM "Grade" WHERE "code" = '6' AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."gradeId" = "Grade"."id"));
DELETE FROM "Grade" g WHERE g."code" = '6'
  AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."gradeId" = g."id")
  AND NOT EXISTS (SELECT 1 FROM "Position" p WHERE p."defaultGradeId" = g."id");
UPDATE "Grade" SET "active" = false WHERE "code" = '6';

DROP TABLE _bo_pos;
