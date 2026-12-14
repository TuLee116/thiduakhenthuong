-- Bình chọn: chọn đích danh người bình chọn (tài khoản đánh giá)
ALTER TABLE "VoteCampaign" ADD COLUMN "voterUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
