-- AlterTable
ALTER TABLE "BchKpiTemplate" ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "BlockKpiTemplate" ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SiteKpiTemplate" ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false;


-- Mặc định: mẫu mới nhất theo file final (Cụm V20, Cá nhân B5 v02, Khối V08)
UPDATE "SiteKpiTemplate" SET "isDefault" = ("code" = 'V20');
UPDATE "BchKpiTemplate" SET "isDefault" = ("code" = 'B5');
UPDATE "BlockKpiTemplate" SET "isDefault" = ("code" = 'PB7-V08');
