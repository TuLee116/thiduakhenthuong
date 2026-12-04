-- Phân quyền theo từng mục Quản trị; chủ hệ thống = bankiemsoat

ALTER TABLE "User" ADD COLUMN "isOwner" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "AdminGrant" (
    "userId" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    CONSTRAINT "AdminGrant_pkey" PRIMARY KEY ("userId", "module")
);
ALTER TABLE "AdminGrant" ADD CONSTRAINT "AdminGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Chủ hệ thống: tài khoản bankiemsoat; nếu chưa có thì chủ quản trị được tạo sớm nhất
UPDATE "User" SET "isOwner" = true WHERE "email" = 'bankiemsoat@tanminhnhan.com.vn';
UPDATE "User" SET "isOwner" = true
WHERE "id" = (
  SELECT u."id" FROM "User" u JOIN "UserRole" r ON r."userId" = u."id" AND r."role" = 'ADMIN'
  ORDER BY u."createdAt", u."id" LIMIT 1
) AND NOT EXISTS (SELECT 1 FROM "User" WHERE "isOwner");

-- Quản trị khác đang có: giữ các mục như cũ, trừ Tổng quan (chỉ chủ hệ thống)
INSERT INTO "AdminGrant" ("userId", "module")
SELECT r."userId", m.module
FROM "UserRole" r
JOIN "User" u ON u."id" = r."userId" AND NOT u."isOwner"
CROSS JOIN (VALUES ('tai-khoan'), ('nhap-excel'), ('to-chuc'), ('tieu-chi'), ('dot-xet'), ('binh-chon'), ('bks'), ('giao-dien'), ('nhat-ky')) m(module)
WHERE r."role" = 'ADMIN'
ON CONFLICT DO NOTHING;
