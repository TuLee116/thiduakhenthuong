-- Bình chọn Khối/Phòng/Ban: kiểu xếp loại Xuất sắc / Tốt / Không đánh giá (Tiêu chí 3 KPI Khối).
-- CreateEnum
CREATE TYPE "VoteMode" AS ENUM ('SCORE', 'GRADE');

-- AlterTable
ALTER TABLE "VoteCampaign" ADD COLUMN     "mode" "VoteMode" NOT NULL DEFAULT 'SCORE';

