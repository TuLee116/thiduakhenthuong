-- CreateTable
CREATE TABLE "CustomAward" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CA_NHAN',
    "criteria" JSONB NOT NULL DEFAULT '[]',
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomAward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomAward_periodId_idx" ON "CustomAward"("periodId");

-- AddForeignKey
ALTER TABLE "CustomAward" ADD CONSTRAINT "CustomAward_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

