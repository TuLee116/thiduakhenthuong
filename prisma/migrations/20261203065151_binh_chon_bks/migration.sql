-- CreateEnum
CREATE TYPE "VoteStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "VoteTargetType" AS ENUM ('DEPARTMENT', 'BLOCK');

-- CreateTable
CREATE TABLE "AccessPolicy" (
    "key" TEXT NOT NULL,
    "gradeIds" TEXT[],
    "positionIds" TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "AccessPolicy_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "VoteCampaign" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "VoteStatus" NOT NULL DEFAULT 'DRAFT',
    "rules" TEXT,
    "scoreMin" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "scoreMax" DECIMAL(8,2) NOT NULL DEFAULT 100,
    "decimals" INTEGER NOT NULL DEFAULT 0,
    "targetTypes" "VoteTargetType"[],
    "departmentIds" TEXT[],
    "blockIds" TEXT[],
    "requireAll" BOOLEAN NOT NULL DEFAULT true,
    "minTargets" INTEGER NOT NULL DEFAULT 1,
    "excludeOwnUnit" BOOLEAN NOT NULL DEFAULT false,
    "voterGradeIds" TEXT[],
    "voterPositionIds" TEXT[],
    "openedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoteCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoteBallot" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "voterId" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoteBallot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoteEntry" (
    "id" TEXT NOT NULL,
    "ballotId" TEXT NOT NULL,
    "targetType" "VoteTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "score" DECIMAL(8,2) NOT NULL,
    "comment" TEXT,

    CONSTRAINT "VoteEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VoteCampaign_periodId_key" ON "VoteCampaign"("periodId");

-- CreateIndex
CREATE UNIQUE INDEX "VoteBallot_campaignId_voterId_key" ON "VoteBallot"("campaignId", "voterId");

-- CreateIndex
CREATE INDEX "VoteEntry_targetType_targetId_idx" ON "VoteEntry"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "VoteEntry_ballotId_targetType_targetId_key" ON "VoteEntry"("ballotId", "targetType", "targetId");

-- AddForeignKey
ALTER TABLE "VoteCampaign" ADD CONSTRAINT "VoteCampaign_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoteBallot" ADD CONSTRAINT "VoteBallot_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "VoteCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoteBallot" ADD CONSTRAINT "VoteBallot_voterId_fkey" FOREIGN KEY ("voterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoteEntry" ADD CONSTRAINT "VoteEntry_ballotId_fkey" FOREIGN KEY ("ballotId") REFERENCES "VoteBallot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
