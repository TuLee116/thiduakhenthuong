-- CreateTable
CREATE TABLE "NominationList" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "unitType" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "proposerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "returnReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NominationList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Nomination" (
    "id" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sheetType" TEXT NOT NULL,
    "sheetId" TEXT,
    "award" TEXT NOT NULL DEFAULT 'XS',
    "awardOther" TEXT,
    "priority" INTEGER,
    "form" JSONB NOT NULL DEFAULT '{}',
    "reviewNote" TEXT,
    "reviewPriority" INTEGER,
    "reviewReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Nomination_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NominationList_proposerId_idx" ON "NominationList"("proposerId");

-- CreateIndex
CREATE UNIQUE INDEX "NominationList_periodId_unitType_unitId_proposerId_key" ON "NominationList"("periodId", "unitType", "unitId", "proposerId");

-- CreateIndex
CREATE UNIQUE INDEX "Nomination_listId_userId_key" ON "Nomination"("listId", "userId");

-- AddForeignKey
ALTER TABLE "NominationList" ADD CONSTRAINT "NominationList_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Nomination" ADD CONSTRAINT "Nomination_listId_fkey" FOREIGN KEY ("listId") REFERENCES "NominationList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

