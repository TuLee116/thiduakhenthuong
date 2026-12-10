-- Tạm dừng đợt xét (quản trị)
ALTER TABLE "Period" ADD COLUMN "paused" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Period" ADD COLUMN "pausedAt" TIMESTAMP(3);
ALTER TABLE "Period" ADD COLUMN "pausedReason" TEXT;
