-- Kiêm nhiệm nhiều cụm: mỗi cụm 1 phần phiếu KPI chức danh (đại diện cụm đó chấm), trọng số theo thời gian làm việc.

-- Trọng số (%) từng công trình kiêm nhiệm của CBNV
ALTER TABLE "User" ADD COLUMN "projectWeights" JSONB NOT NULL DEFAULT '{}';

-- Phiếu KPI chức danh: thêm trọng số phần; 1 người có thể có nhiều phiếu (mỗi cụm 1 phiếu) trong 1 đợt
ALTER TABLE "BchKpiSheet" ADD COLUMN "weight" DECIMAL(5,2);
DROP INDEX "BchKpiSheet_periodId_userId_key";
CREATE INDEX "BchKpiSheet_periodId_userId_idx" ON "BchKpiSheet"("periodId", "userId");
CREATE UNIQUE INDEX "BchKpiSheet_periodId_userId_siteId_key" ON "BchKpiSheet"("periodId", "userId", "siteId");

-- Bảng phân công tạm (chỉ phản chiếu phiếu đã tạo) — không còn dùng; dữ liệu đã có đủ trong BchKpiSheet
ALTER TABLE "BchKpiAssignment" DROP CONSTRAINT "BchKpiAssignment_periodId_fkey";
DROP TABLE "BchKpiAssignment";
