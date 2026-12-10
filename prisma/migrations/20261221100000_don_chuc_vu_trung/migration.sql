-- Dọn chức vụ TRÙNG TÊN do nút "Tạo chức vụ cho chức danh còn thiếu" (mã CDxx) tạo ra khi đã có chức vụ cùng tên
-- (khác hoa/thường) → nhập Excel báo "trùng tên trong danh mục".
-- Chỉ xoá chức vụ mã CDxx KHÔNG có ai giữ; chức danh KPI chuyển sang chức vụ gốc (nếu chức vụ gốc chưa gắn).
CREATE TEMP TABLE "_dup" AS
SELECT p."id" AS "cdId", p."bchTitleNo" AS "no", q."id" AS "keepId"
FROM "Position" p
JOIN LATERAL (
  SELECT q."id" FROM "Position" q
  WHERE q."id" <> p."id" AND q."isDemo" = false AND lower(btrim(q."name")) = lower(btrim(p."name"))
    AND q."code" !~ '^CD[0-9]{2}(-[0-9]+)?$'
  ORDER BY q."active" DESC LIMIT 1
) q ON true
WHERE p."code" ~ '^CD[0-9]{2}(-[0-9]+)?$' AND p."isDemo" = false
  AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."positionId" = p."id");

UPDATE "Position" q SET "bchTitleNo" = d."no", "active" = true
FROM "_dup" d WHERE q."id" = d."keepId" AND q."bchTitleNo" IS NULL AND d."no" IS NOT NULL;

UPDATE "RouteRule" SET "positionId" = NULL WHERE "positionId" IN (SELECT "cdId" FROM "_dup");
UPDATE "AccessPolicy" SET "positionIds" = ARRAY(SELECT e FROM unnest("positionIds") e WHERE e NOT IN (SELECT "cdId" FROM "_dup"))
  WHERE "positionIds" && ARRAY(SELECT "cdId" FROM "_dup");
UPDATE "VoteCampaign" SET "voterPositionIds" = ARRAY(SELECT e FROM unnest("voterPositionIds") e WHERE e NOT IN (SELECT "cdId" FROM "_dup"))
  WHERE "voterPositionIds" && ARRAY(SELECT "cdId" FROM "_dup");
DELETE FROM "Position" WHERE "id" IN (SELECT "cdId" FROM "_dup");
DROP TABLE "_dup";
