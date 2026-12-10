-- Quy trình mới: chỉ ~20 TÀI KHOẢN ĐÁNH GIÁ được đăng nhập (đại diện cụm/phòng ban, BKS, HĐQT, quản trị);
-- CBNV còn lại chỉ là danh sách được đánh giá. Đại diện đơn vị đề xuất & chấm cá nhân, BKS duyệt là chốt.
-- AlterTable
ALTER TABLE "Period" ADD COLUMN     "bchReviewerId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "evaluator" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rankText" TEXT,
ADD COLUMN     "titleText" TEXT;

-- CreateTable
CREATE TABLE "UnitRep" (
    "id" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "UnitRep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UnitRep_userId_idx" ON "UnitRep"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UnitRep_unit_unitId_userId_key" ON "UnitRep"("unit", "unitId", "userId");

-- AddForeignKey
ALTER TABLE "UnitRep" ADD CONSTRAINT "UnitRep_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Giữ quyền đăng nhập cho: chủ hệ thống, quản trị/HĐQT/xem báo cáo, người được cấp mục quản trị,
-- người đang là đánh giá/duyệt KPI chức danh hoặc lập/kiểm/chốt KPI cụm, và dữ liệu mô phỏng
UPDATE "User" SET "evaluator" = true WHERE "isOwner" OR "isDemo"
  OR "id" IN (SELECT "userId" FROM "UserRole" WHERE "role" IN ('ADMIN', 'BOARD', 'REPORT_VIEWER'))
  OR "id" IN (SELECT "userId" FROM "AdminGrant")
  OR "id" IN (SELECT "assessorId" FROM "BchKpiAssignment" UNION SELECT "reviewerId" FROM "BchKpiAssignment")
  OR "id" IN (SELECT "preparerId" FROM "SiteKpiAssignment" UNION SELECT "checkerId" FROM "SiteKpiAssignment" UNION SELECT "finalizerId" FROM "SiteKpiAssignment");
-- Thu hồi phiên đang mở của người không còn quyền đăng nhập
DELETE FROM "Session" WHERE "userId" IN (SELECT "id" FROM "User" WHERE NOT "evaluator");
