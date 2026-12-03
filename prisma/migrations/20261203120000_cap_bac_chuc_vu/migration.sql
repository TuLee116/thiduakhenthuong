-- Sơ đồ cấp bậc & chức vụ chuẩn (không ghi đè mã đã có)

ALTER TABLE "Position" ADD COLUMN "defaultGradeId" TEXT;
ALTER TABLE "Position" ADD CONSTRAINT "Position_defaultGradeId_fkey" FOREIGN KEY ("defaultGradeId") REFERENCES "Grade"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Cấp bậc: thứ bậc (level) càng lớn càng cao
INSERT INTO "Grade" ("id", "code", "name", "level", "active") VALUES
  (gen_random_uuid()::text, 'HDQT', 'Hội đồng Quản trị', 100, true),
  (gen_random_uuid()::text, '1',  'Ban Tổng Giám đốc', 90, true),
  (gen_random_uuid()::text, '2A', 'Ban Trợ lý, Ban Giám đốc Điều hành', 80, true),
  (gen_random_uuid()::text, '2B', 'Ban Điều hành – Giám đốc Dự án, Giám đốc Chiến lược', 70, true),
  (gen_random_uuid()::text, '2C', 'Ban Điều hành – Quản lý dự án, Trưởng phòng, Trưởng ban', 60, true),
  (gen_random_uuid()::text, '2D', 'Ban Điều hành – Chỉ huy trưởng, Phó phòng, Phó ban, Thư ký TGĐ, Chuyên viên cấp cao', 50, true),
  (gen_random_uuid()::text, '3A', 'Ban Chức năng – Trưởng bộ phận, Chỉ huy phó', 40, true),
  (gen_random_uuid()::text, '3B', 'Ban Chức năng – Chuyên viên chính, Trưởng nhóm', 30, true),
  (gen_random_uuid()::text, '4A', 'Cán bộ Quản lý – Chuyên viên, Giám sát chính', 20, true),
  (gen_random_uuid()::text, '5',  'Cán bộ Nhân viên', 10, true),
  (gen_random_uuid()::text, '6',  'Nhân viên Bảo vệ, Tạp vụ, Lái xe, Tổ trưởng tay nghề cao', 5, true)
ON CONFLICT ("code") DO NOTHING;

-- Chức vụ theo sơ đồ, kèm cấp bậc mặc định
WITH p ("code", "name", "grade") AS (VALUES
  ('CTHDQT', 'Chủ tịch Hội đồng Quản trị', 'HDQT'),
  ('TVHDQT', 'Thành viên Hội đồng Quản trị', 'HDQT'),
  ('TGD',   'Tổng Giám đốc', '1'),
  ('PTGD',  'Phó Tổng Giám đốc', '1'),
  ('TL',    'Trợ lý', '2A'),
  ('GDDH',  'Giám đốc Điều hành', '2A'),
  ('GDDA',  'Giám đốc Dự án', '2B'),
  ('GDCL',  'Giám đốc Chiến lược', '2B'),
  ('QLDA',  'Quản lý dự án', '2C'),
  ('TP',    'Trưởng phòng', '2C'),
  ('TB',    'Trưởng ban', '2C'),
  ('CHT',   'Chỉ huy trưởng', '2D'),
  ('PP',    'Phó phòng', '2D'),
  ('PB',    'Phó ban', '2D'),
  ('TKTGD', 'Thư ký Tổng Giám đốc', '2D'),
  ('CVCC',  'Chuyên viên cấp cao', '2D'),
  ('TBP',   'Trưởng bộ phận', '3A'),
  ('CHP',   'Chỉ huy phó', '3A'),
  ('CVC',   'Chuyên viên chính', '3B'),
  ('TN',    'Trưởng nhóm', '3B'),
  ('CV',    'Chuyên viên', '4A'),
  ('GSC',   'Giám sát chính', '4A'),
  ('NV',    'Nhân viên', '5'),
  ('BV',    'Nhân viên bảo vệ', '6'),
  ('TV',    'Nhân viên tạp vụ', '6'),
  ('LX',    'Lái xe', '6'),
  ('TTTNC', 'Tổ trưởng tay nghề cao', '6')
), ins AS (
  INSERT INTO "Position" ("id", "code", "name", "active")
  SELECT gen_random_uuid()::text, p."code", p."name", true FROM p
  ON CONFLICT ("code") DO NOTHING
)
SELECT 1;

-- Gắn cấp mặc định cho các chức vụ trên (chỉ khi chưa có)
UPDATE "Position" x SET "defaultGradeId" = g."id"
FROM (VALUES
  ('CTHDQT','HDQT'),('TVHDQT','HDQT'),('TGD','1'),('PTGD','1'),('TL','2A'),('GDDH','2A'),('GDDA','2B'),('GDCL','2B'),
  ('QLDA','2C'),('TP','2C'),('TB','2C'),('CHT','2D'),('PP','2D'),('PB','2D'),('TKTGD','2D'),('CVCC','2D'),
  ('TBP','3A'),('CHP','3A'),('CVC','3B'),('TN','3B'),('CV','4A'),('GSC','4A'),('NV','5'),('BV','6'),('TV','6'),('LX','6'),('TTTNC','6')
) m ("pos", "grade")
JOIN "Grade" g ON g."code" = m."grade"
WHERE x."code" = m."pos" AND x."defaultGradeId" IS NULL;
