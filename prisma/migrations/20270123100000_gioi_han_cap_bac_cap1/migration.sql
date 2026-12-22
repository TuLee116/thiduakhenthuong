-- Giới hạn đề xuất theo cấp bậc (gradeCaps) — dòng theo Cấp 1 dùng unitId "@" / "@<id>" (không đổi cấu trúc)
ALTER TABLE "NominationLimit" ADD COLUMN "gradeCaps" JSONB NOT NULL DEFAULT '{}';
