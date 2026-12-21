-- Cá nhân Phòng/Ban: chỉ điền phiếu đề xuất, không có phiếu KPI / tự luận cá nhân.
-- Bỏ liên kết phiếu tự luận khỏi dòng BTH Phòng/Ban; xoá phiếu tự luận cá nhân còn Nháp, chưa nhập gì, đã từng gắn với BTH.
CREATE TEMP TABLE _ess ON COMMIT DROP AS
  SELECT DISTINCT n."sheetId" AS id FROM "Nomination" n JOIN "NominationList" l ON l.id = n."listId"
  WHERE l."unitType" = 'BLOCK' AND n."sheetType" = 'ESSAY' AND n."sheetId" IS NOT NULL;
UPDATE "Nomination" n SET "sheetId" = NULL FROM "NominationList" l WHERE l.id = n."listId" AND l."unitType" = 'BLOCK' AND n."sheetType" = 'ESSAY';
DELETE FROM "EssaySheet" s USING _ess e
  WHERE s.id = e.id AND s."subjectType" = 'USER' AND s.status = 'DRAFT' AND NOT EXISTS (SELECT 1 FROM "EssayEntry" x WHERE x."sheetId" = s.id);
