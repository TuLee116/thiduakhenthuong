-- Phiếu KPI cá nhân 3 cấp: Đại diện (cấp 1) → BKS (cấp 2, điều chỉnh nếu có) → Lãnh đạo (cấp 3, xác nhận = cấp 2)
-- AlterTable
ALTER TABLE "BchKpiAssignment" ADD COLUMN     "approverId" TEXT;

-- AlterTable
ALTER TABLE "BchKpiSheet" ADD COLUMN     "approverId" TEXT;

-- AlterTable
ALTER TABLE "Period" ADD COLUMN     "bchApproverId" TEXT;

