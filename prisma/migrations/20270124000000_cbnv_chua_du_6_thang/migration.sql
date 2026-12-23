-- CBNV chưa đủ 6 tháng làm việc (theo file phân công chấm) — giới hạn danh hiệu đề xuất
ALTER TABLE "User" ADD COLUMN "tenureShort" BOOLEAN NOT NULL DEFAULT false;
