-- GỠ HẲN LUỒNG CŨ (CBNV tự đánh giá, tuyến duyệt, bộ tiêu chí cũ, phiếu phòng ban theo bộ tiêu chí, phạm vi xem theo phòng ban, phân quyền xem theo cấp bậc/chức vụ).
-- Quy trình mới: đại diện đơn vị đề xuất & chấm theo phiếu KPI chức danh / tự luận → BKS (cấp 2) → Ban Lãnh đạo (cấp 3).
-- Trước khi xoá: lưu bản sao toàn bộ dữ liệu luồng cũ vào Nhật ký (1 bản ghi JSON, action = legacy.archived).
INSERT INTO "AuditLog" ("id", "action", "entityType", "after", "reason")
SELECT 'legacy-archive-' || to_char(now(), 'YYYYMMDDHH24MISS'), 'legacy.archived', 'System', jsonb_build_object(
  'evaluations', COALESCE((SELECT jsonb_agg(to_jsonb(e)) FROM "Evaluation" e), '[]'::jsonb),
  'evaluationSteps', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "EvaluationStep" x), '[]'::jsonb),
  'evaluationItems', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "EvaluationItem" x), '[]'::jsonb),
  'itemScores', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "ItemScore" x), '[]'::jsonb),
  'evidence', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "Evidence" x), '[]'::jsonb),
  'criteriaSets', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "CriteriaSet" x), '[]'::jsonb),
  'criteriaVersions', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "CriteriaVersion" x), '[]'::jsonb),
  'criteria', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "Criterion" x), '[]'::jsonb),
  'routeRules', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "RouteRule" x), '[]'::jsonb),
  'deptAssignments', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "DeptAssignment" x), '[]'::jsonb),
  'userScopes', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "UserScope" x), '[]'::jsonb),
  'accessPolicies', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM "AccessPolicy" x), '[]'::jsonb),
  'periodLegacy', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p."id", 'code', p."code", 'individualVersionIds', p."individualVersionIds", 'departmentVersionId', p."departmentVersionId", 'audience', p."audience", 'gradingRules', p."gradingRules", 'awardRules', p."awardRules", 'deptAggregation', p."deptAggregation", 'deptFinalizerId', p."deptFinalizerId")) FROM "Period" p), '[]'::jsonb)
), 'Gỡ luồng cũ (tự đánh giá) — bản sao trước khi xoá bảng';

-- Vai trò BĐH chức năng chỉ dùng cho luồng cũ
DELETE FROM "UserRole" WHERE "role" = 'FUNCTIONAL_BOARD';
DELETE FROM "AdminGrant" WHERE "module" = 'bks'; -- mục "Phân quyền xem" (luồng cũ) đã bỏ

-- DropForeignKey
ALTER TABLE "CriteriaVersion" DROP CONSTRAINT "CriteriaVersion_setId_fkey";

-- DropForeignKey
ALTER TABLE "Criterion" DROP CONSTRAINT "Criterion_versionId_fkey";

-- DropForeignKey
ALTER TABLE "DeptAssignment" DROP CONSTRAINT "DeptAssignment_periodId_fkey";

-- DropForeignKey
ALTER TABLE "Evaluation" DROP CONSTRAINT "Evaluation_periodId_fkey";

-- DropForeignKey
ALTER TABLE "Evaluation" DROP CONSTRAINT "Evaluation_subjectUserId_fkey";

-- DropForeignKey
ALTER TABLE "EvaluationItem" DROP CONSTRAINT "EvaluationItem_criterionId_fkey";

-- DropForeignKey
ALTER TABLE "EvaluationItem" DROP CONSTRAINT "EvaluationItem_evaluationId_fkey";

-- DropForeignKey
ALTER TABLE "EvaluationStep" DROP CONSTRAINT "EvaluationStep_approverId_fkey";

-- DropForeignKey
ALTER TABLE "EvaluationStep" DROP CONSTRAINT "EvaluationStep_evaluationId_fkey";

-- DropForeignKey
ALTER TABLE "Evidence" DROP CONSTRAINT "Evidence_evaluationId_fkey";

-- DropForeignKey
ALTER TABLE "ItemScore" DROP CONSTRAINT "ItemScore_itemId_fkey";

-- DropForeignKey
ALTER TABLE "RouteRule" DROP CONSTRAINT "RouteRule_periodId_fkey";

-- DropForeignKey
ALTER TABLE "UserScope" DROP CONSTRAINT "UserScope_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "UserScope" DROP CONSTRAINT "UserScope_userId_fkey";

-- AlterTable
ALTER TABLE "Period" DROP COLUMN "audience",
DROP COLUMN "awardRules",
DROP COLUMN "departmentVersionId",
DROP COLUMN "deptAggregation",
DROP COLUMN "deptFinalizerId",
DROP COLUMN "gradingRules",
DROP COLUMN "individualVersionIds";

-- DropTable
DROP TABLE "AccessPolicy";

-- DropTable
DROP TABLE "CriteriaSet";

-- DropTable
DROP TABLE "CriteriaVersion";

-- DropTable
DROP TABLE "Criterion";

-- DropTable
DROP TABLE "DeptAssignment";

-- DropTable
DROP TABLE "Evaluation";

-- DropTable
DROP TABLE "EvaluationItem";

-- DropTable
DROP TABLE "EvaluationStep";

-- DropTable
DROP TABLE "Evidence";

-- DropTable
DROP TABLE "ItemScore";

-- DropTable
DROP TABLE "RouteRule";

-- DropTable
DROP TABLE "UserScope";

-- DropEnum
DROP TYPE "EvalKind";

-- DropEnum
DROP TYPE "NaPolicy";

-- DropEnum
DROP TYPE "ScoreMethod";

-- DropEnum
DROP TYPE "StepStatus";

-- DropEnum
DROP TYPE "VersionStatus";

