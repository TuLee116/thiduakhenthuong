-- Giới hạn chọn cá nhân theo dải cấp bậc × giải cho từng Cấp 1: [{ from, to, award, max }]
ALTER TABLE "NominationLimit" ADD COLUMN "rangeCaps" JSONB NOT NULL DEFAULT '[]';
