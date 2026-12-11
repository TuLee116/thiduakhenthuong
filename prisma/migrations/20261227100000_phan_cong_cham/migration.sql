-- Phân công chấm cá nhân (người chấm → CBNV) + danh sách người chấm Cấp 1 trên phiếu
CREATE TABLE "EvalAssign" (
    "evaluatorId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EvalAssign_pkey" PRIMARY KEY ("evaluatorId","userId")
);
CREATE INDEX "EvalAssign_userId_idx" ON "EvalAssign"("userId");
ALTER TABLE "EvalAssign" ADD CONSTRAINT "EvalAssign_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EvalAssign" ADD CONSTRAINT "EvalAssign_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BchKpiSheet" ADD COLUMN "assessorIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "EssaySheet" ADD COLUMN "assessorIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
-- Phiếu đã có: người chấm cấp 1 hiện tại
UPDATE "BchKpiSheet" SET "assessorIds" = ARRAY["assessorId"];
UPDATE "EssaySheet" SET "assessorIds" = ARRAY["assessorId"];
CREATE INDEX "BchKpiSheet_assessorIds_idx" ON "BchKpiSheet" USING GIN ("assessorIds");
CREATE INDEX "EssaySheet_assessorIds_idx" ON "EssaySheet" USING GIN ("assessorIds");
