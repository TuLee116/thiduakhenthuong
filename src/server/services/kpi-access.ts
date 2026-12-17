/**
 * Quyền sửa mẫu KPI (nội dung tiêu chí, hạn mức / định mức, điểm chuẩn, trọng số) và đặt mẫu mặc định:
 * quản trị mục "Hệ quy chiếu" hoặc Ban Kiểm soát (vai trò Cấp 2).
 */
import { canAdmin, type Actor } from "@/lib/auth";
import { forbidden } from "@/lib/errors";
import { isLevel2 } from "@/lib/levels";

export const canEditKpi = (a: Actor) => canAdmin(a, "tieu-chi") || isLevel2(a);
export function assertKpiEditor(a: Actor) {
  if (!canEditKpi(a)) throw forbidden("Chỉ Ban Kiểm soát / quản trị Hệ quy chiếu sửa mẫu KPI");
}
