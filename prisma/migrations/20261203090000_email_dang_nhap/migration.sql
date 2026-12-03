-- Đăng nhập bằng email: chuẩn hóa và bắt buộc không trùng

-- 1) Chuẩn hóa: bỏ khoảng trắng, chữ thường; chuỗi rỗng → NULL
UPDATE "User" SET "email" = NULLIF(lower(btrim("email")), '') WHERE "email" IS NOT NULL;

-- 2) Email trùng (dữ liệu cũ): giữ cho tài khoản tạo sớm nhất, các tài khoản còn lại bỏ email
--    (vẫn đăng nhập được bằng mã nội bộ; quản trị bổ sung email sau)
UPDATE "User" u SET "email" = NULL
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "email" ORDER BY "createdAt", "id") AS rn
  FROM "User" WHERE "email" IS NOT NULL
) d
WHERE u."id" = d."id" AND d.rn > 1;

-- 3) Không trùng
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
