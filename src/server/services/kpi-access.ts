/**
 * Quyền sửa mẫu KPI (nội dung tiêu chí, hạn mức / định mức, điểm chuẩn, trọng số) và đặt mẫu mặc định:
 * chỉ người được cấp quyền quản trị mục "Hệ quy chiếu" (thành viên BKS không có quyền này thì không thấy).
 */
import { canAdmin, type Actor } from "@/lib/auth";
import { forbidden } from "@/lib/errors";

/** Sửa mẫu KPI: chỉ người được cấp quyền quản trị mục Hệ quy chiếu */
export const canEditKpi = (a: Actor) => canAdmin(a, "tieu-chi");
export function assertKpiEditor(a: Actor) {
  if (!canEditKpi(a)) throw forbidden("Chỉ người được cấp quyền quản trị Hệ quy chiếu sửa mẫu KPI");
}
