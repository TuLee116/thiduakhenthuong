-- CreateTable
CREATE TABLE "NominationLimit" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "unitType" TEXT NOT NULL,
    "unitId" TEXT NOT NULL DEFAULT '',
    "maxPeople" INTEGER,
    "maxXs" INTEGER,
    "maxTot" INTEGER,
    "maxKhac" INTEGER,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NominationLimit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NominationLimit_periodId_unitType_unitId_key" ON "NominationLimit"("periodId", "unitType", "unitId");

-- AddForeignKey
ALTER TABLE "NominationLimit" ADD CONSTRAINT "NominationLimit_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

