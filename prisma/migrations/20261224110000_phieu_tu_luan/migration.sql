-- Phiếu tự luận văn phòng (mẫu do quản trị tạo): cá nhân văn phòng + tập thể phòng ban, quy trình 3 cấp
-- AlterTable
ALTER TABLE "Period" ADD COLUMN     "essayIndividualTemplateId" TEXT,
ADD COLUMN     "essayUnitTemplateId" TEXT;

-- CreateTable
CREATE TABLE "EssayTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EssayTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EssaySheet" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "status" "EvalStatus" NOT NULL DEFAULT 'DRAFT',
    "stage" INTEGER NOT NULL DEFAULT 0,
    "assessorId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "approverId" TEXT,
    "returnReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "finalizedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EssaySheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EssayEntry" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "stage" INTEGER NOT NULL,
    "input" JSONB NOT NULL,
    "byUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EssayEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EssayTemplate_code_key" ON "EssayTemplate"("code");

-- CreateIndex
CREATE INDEX "EssaySheet_assessorId_idx" ON "EssaySheet"("assessorId");

-- CreateIndex
CREATE INDEX "EssaySheet_reviewerId_idx" ON "EssaySheet"("reviewerId");

-- CreateIndex
CREATE INDEX "EssaySheet_approverId_idx" ON "EssaySheet"("approverId");

-- CreateIndex
CREATE UNIQUE INDEX "EssaySheet_periodId_subjectType_subjectId_key" ON "EssaySheet"("periodId", "subjectType", "subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "EssayEntry_sheetId_stage_key" ON "EssayEntry"("sheetId", "stage");

-- AddForeignKey
ALTER TABLE "Period" ADD CONSTRAINT "Period_essayIndividualTemplateId_fkey" FOREIGN KEY ("essayIndividualTemplateId") REFERENCES "EssayTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Period" ADD CONSTRAINT "Period_essayUnitTemplateId_fkey" FOREIGN KEY ("essayUnitTemplateId") REFERENCES "EssayTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EssaySheet" ADD CONSTRAINT "EssaySheet_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EssayEntry" ADD CONSTRAINT "EssayEntry_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "EssaySheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

