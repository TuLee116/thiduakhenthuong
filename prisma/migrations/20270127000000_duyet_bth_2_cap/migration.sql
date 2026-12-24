-- Duyệt BTH 2 cấp: Cấp 2 (BKS) ghi ý kiến → chuyển Lãnh đạo; Cấp 3 (Lãnh đạo) ghi ý kiến riêng → chốt
ALTER TABLE "NominationList" ADD COLUMN "forwardedAt" TIMESTAMP(3), ADD COLUMN "finalizedAt" TIMESTAMP(3);
ALTER TABLE "Nomination" ADD COLUMN "finalNote" TEXT, ADD COLUMN "finalPriority" INTEGER, ADD COLUMN "finalReason" TEXT, ADD COLUMN "finalById" TEXT, ADD COLUMN "finalAt" TIMESTAMP(3);
