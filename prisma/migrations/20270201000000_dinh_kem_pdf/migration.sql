-- Bản in PDF đính kèm trước khi gửi BKS (KPI tập thể cụm · BTH đề xuất cá nhân công trình). Nội dung tệp lưu ngay trong CSDL → sao lưu cùng dữ liệu
CREATE TABLE "Attachment" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "refId" TEXT NOT NULL,
  "periodId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "uploadedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "replacedAt" TIMESTAMP(3),
  CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Attachment_kind_refId_idx" ON "Attachment"("kind", "refId");
CREATE INDEX "Attachment_periodId_idx" ON "Attachment"("periodId");
-- Mỗi phiếu / BTH chỉ có 1 tệp đang dùng
CREATE UNIQUE INDEX "Attachment_active_key" ON "Attachment"("kind", "refId") WHERE "replacedAt" IS NULL;
-- PDF đã nén sẵn: lưu ngoài dòng, không nén lại
ALTER TABLE "Attachment" ALTER COLUMN "data" SET STORAGE EXTERNAL;
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;
