-- Cơ cấu tổ chức chuẩn Tân Minh Nhân (chạy một lần, không ghi đè dữ liệu đã có cùng mã)
--   Văn phòng: Ban Kiểm soát + 6 Khối (mỗi khối kèm 1 phòng ban cùng tên để gán người ngay)
--   Công trình: Khu vực 1–5 (Cụm công trình thêm sau trong Quản trị → Tổ chức)

INSERT INTO "Block" ("id", "code", "name", "active") VALUES
  (gen_random_uuid()::text, 'BKS',   'Ban Kiểm soát', true),
  (gen_random_uuid()::text, 'KTKH',  'Khối Kinh tế - Kế hoạch', true),
  (gen_random_uuid()::text, 'TCKT',  'Khối Tài chính - Kế toán', true),
  (gen_random_uuid()::text, 'HCNS',  'Khối Hành chính Nhân sự - Tổng hợp', true),
  (gen_random_uuid()::text, 'CNCDS', 'Khối Công nghệ và Chuyển đổi số', true),
  (gen_random_uuid()::text, 'KYTH',  'Khối Kỹ thuật', true),
  (gen_random_uuid()::text, 'HTNT',  'Khối Hoàn thiện Nội thất', true)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "Department" ("id", "code", "name", "blockId", "active")
SELECT gen_random_uuid()::text, b."code", b."name", b."id", true
FROM "Block" b
WHERE b."code" IN ('BKS', 'KTKH', 'TCKT', 'HCNS', 'CNCDS', 'KYTH', 'HTNT')
ON CONFLICT ("code") DO NOTHING;

-- Văn phòng (đổi tên mặc định cũ "Văn phòng công ty" nếu có)
UPDATE "Location" SET "name" = 'Văn phòng' WHERE "code" = 'VP' AND "name" = 'Văn phòng công ty';
INSERT INTO "Location" ("id", "code", "name", "type", "active") VALUES
  (gen_random_uuid()::text, 'VP',  'Văn phòng', 'OFFICE', true),
  (gen_random_uuid()::text, 'KV1', 'Khu vực 1 (Đà Nẵng)', 'CLUSTER', true),
  (gen_random_uuid()::text, 'KV2', 'Khu vực 2 (Sài Gòn - Vũng Tàu)', 'CLUSTER', true),
  (gen_random_uuid()::text, 'KV3', 'Khu vực 3 (Còn lại)', 'CLUSTER', true),
  (gen_random_uuid()::text, 'KV4', 'Khu vực 4 (Phú Quốc)', 'CLUSTER', true),
  (gen_random_uuid()::text, 'KV5', 'Khu vực 5 (Nhà tư)', 'CLUSTER', true)
ON CONFLICT ("code") DO NOTHING;

-- Danh mục tạm khi khởi tạo quản trị → chuyển người sang Ban Kiểm soát, ngừng dùng mục tạm
UPDATE "User" SET "departmentId" = (SELECT "id" FROM "Department" WHERE "code" = 'BKS')
WHERE "departmentId" = (SELECT "id" FROM "Department" WHERE "code" = 'QTHT');
UPDATE "Department" SET "active" = false WHERE "code" = 'QTHT' AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."departmentId" = "Department"."id");
UPDATE "Block" SET "active" = false WHERE "code" = 'QTHT' AND NOT EXISTS (SELECT 1 FROM "Department" d WHERE d."blockId" = "Block"."id" AND d."active");
