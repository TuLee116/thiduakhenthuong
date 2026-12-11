-- Cấp 2 / Cấp 3 xác định theo vai trò (Ban Kiểm soát / Ban Lãnh đạo) → bỏ ô chọn người duyệt theo đợt
-- AlterTable
ALTER TABLE "Period" DROP COLUMN "bchApproverId",
DROP COLUMN "bchReviewerId";

