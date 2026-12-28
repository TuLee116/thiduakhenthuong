-- Sửa dữ liệu kẹt: BTH không còn ai nhưng vẫn ghi "đã gửi BKS" (do xoá phiếu KPI / xoá tài khoản) → cả cụm bị khoá, Cấp 1 không chọn được người
-- 1) Dòng đề xuất của tài khoản đã bị xoá khỏi hệ thống (không còn người tương ứng)
DELETE FROM "Nomination" n WHERE NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = n."userId");
-- 2) BTH rỗng → mở lại cho Cấp 1 chọn. BTH còn người giữ nguyên trạng thái
UPDATE "NominationList" l SET "status" = 'DRAFT', "submittedAt" = NULL, "forwardedAt" = NULL, "finalizedAt" = NULL, "returnReason" = NULL, "updatedAt" = now()
WHERE l."status" <> 'DRAFT' AND NOT EXISTS (SELECT 1 FROM "Nomination" n WHERE n."listId" = l."id");
