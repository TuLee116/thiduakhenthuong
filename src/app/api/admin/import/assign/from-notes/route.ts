import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { previewAssignmentsFromNotes } from "@/server/services/assignments";

/** Xem trước phân công lấy từ Ghi chú “NĐG: …” của danh sách ① (chưa ghi gì) */
export const POST = route(async () => {
  const a = await requireAdmin();
  return previewAssignmentsFromNotes(a);
});
