-- AlterTable
ALTER TABLE "NominationLimit" ADD COLUMN     "awardCaps" JSONB NOT NULL DEFAULT '{}';


-- Chép trần suất cũ (3 cột cố định) sang trần theo mã danh hiệu
UPDATE "NominationLimit" SET "awardCaps" = jsonb_strip_nulls(jsonb_build_object('XS', "maxXs", 'TOT', "maxTot", 'KHAC', "maxKhac"));
