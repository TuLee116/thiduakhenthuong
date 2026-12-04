-- Đơn vị "trực thuộc Khối/Ban": người thuộc thẳng Khối/Ban (không qua phòng ban nào) được gán vào đơn vị ẩn này.
-- Không còn hiển thị như một phòng ban trùng tên trong danh mục Phòng ban.
ALTER TABLE "Department" ADD COLUMN "isDirect" BOOLEAN NOT NULL DEFAULT false;

-- Các "phòng ban cùng tên khối" tạo lúc khởi tạo cơ cấu → đánh dấu là đơn vị trực thuộc
UPDATE "Department" d SET "isDirect" = true
FROM "Block" b
WHERE d."blockId" = b."id" AND d."code" = b."code";

-- Hội đồng Quản trị: cấp Ban (ngang Khối), không thuộc Khối nào
INSERT INTO "Block" ("id", "code", "name", "active") VALUES (gen_random_uuid()::text, 'HDQT', 'Hội đồng Quản trị', true)
ON CONFLICT ("code") DO NOTHING;

-- Mỗi Khối/Ban đang dùng chưa có đơn vị trực thuộc → tạo (mã = mã Khối, nếu trùng mã phòng ban khác thì thêm hậu tố -TT)
INSERT INTO "Department" ("id", "code", "name", "blockId", "active", "isDirect")
SELECT gen_random_uuid()::text,
       CASE WHEN EXISTS (SELECT 1 FROM "Department" x WHERE x."code" = b."code") THEN b."code" || '-TT' ELSE b."code" END,
       b."name", b."id", b."active", true
FROM "Block" b
WHERE NOT EXISTS (SELECT 1 FROM "Department" d WHERE d."blockId" = b."id" AND d."isDirect");
