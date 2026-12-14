-- Phiếu tự luận cá nhân — kiêm nhiệm: mỗi người chấm được phân công 1 phiếu RIÊNG, điểm chung theo trọng số.

ALTER TABLE "EssaySheet" ADD COLUMN "weight" DECIMAL(5,2);

-- 1 người có thể có nhiều phiếu trong đợt (mỗi người chấm 1 phiếu) → bỏ ràng buộc 1 phiếu / người / đợt
DROP INDEX IF EXISTS "EssaySheet_periodId_subjectType_subjectId_key";
CREATE INDEX "EssaySheet_periodId_subjectType_subjectId_idx" ON "EssaySheet"("periodId", "subjectType", "subjectId");

-- Tách phiếu cá nhân đang chấm chung (chưa chốt): phiếu cũ giữ cho người lập (giữ nguyên số liệu, trạng thái),
-- mỗi người chấm còn lại nhận 1 phiếu nháp riêng (cùng mẫu), trọng số chia đều.
INSERT INTO "EssaySheet" ("id", "periodId", "subjectType", "subjectId", "blockId", "config", "snapshot", "status", "stage",
  "assessorId", "assessorIds", "reviewerId", "approverId", "weight", "version", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, s."periodId", s."subjectType", s."subjectId", s."blockId", s."config", s."snapshot", 'DRAFT', 0,
  x.aid, ARRAY[x.aid], s."reviewerId", s."approverId", round(100.0 / cardinality(s."assessorIds"), 2), 1, now(), now()
FROM "EssaySheet" s CROSS JOIN LATERAL unnest(s."assessorIds") AS x(aid)
WHERE s."subjectType" = 'USER' AND s."status" <> 'FINALIZED' AND cardinality(s."assessorIds") > 1 AND x.aid <> s."assessorId";

UPDATE "EssaySheet" SET
  "weight" = round(100.0 / cardinality("assessorIds"), 2),
  "assessorIds" = ARRAY["assessorId"]
WHERE "subjectType" = 'USER' AND "status" <> 'FINALIZED' AND cardinality("assessorIds") > 1;
