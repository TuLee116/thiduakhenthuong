-- Kiêm nhiệm: mỗi người chấm được phân công 1 phiếu KPI chức danh RIÊNG (thay cho chấm chung 1 phiếu).

-- 1 người có thể có nhiều phiếu cùng cụm (mỗi người chấm 1 phiếu) → bỏ ràng buộc 1 phiếu / cụm
DROP INDEX IF EXISTS "BchKpiSheet_periodId_userId_siteId_key";

-- Tách phiếu đang chấm chung (chưa chốt): phiếu cũ giữ cho người lập (giữ nguyên số liệu, trạng thái),
-- mỗi người chấm còn lại nhận 1 phiếu nháp riêng (cùng cấu hình chức danh), trọng số chia đều.
INSERT INTO "BchKpiSheet" ("id", "periodId", "userId", "titleNo", "siteId", "weight", "config", "snapshot", "status", "stage",
  "assessorId", "assessorIds", "reviewerId", "approverId", "dkkc", "version", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, s."periodId", s."userId", s."titleNo", s."siteId",
  round(COALESCE(s."weight", 100) / cardinality(s."assessorIds"), 2), s."config", s."snapshot", 'DRAFT', 0,
  x.aid, ARRAY[x.aid], s."reviewerId", s."approverId", '{}'::jsonb, 1, now(), now()
FROM "BchKpiSheet" s CROSS JOIN LATERAL unnest(s."assessorIds") AS x(aid)
WHERE s."status" <> 'FINALIZED' AND cardinality(s."assessorIds") > 1 AND x.aid <> s."assessorId";

UPDATE "BchKpiSheet" SET
  "weight" = round(COALESCE("weight", 100) / cardinality("assessorIds"), 2),
  "assessorIds" = ARRAY["assessorId"]
WHERE "status" <> 'FINALIZED' AND cardinality("assessorIds") > 1;
