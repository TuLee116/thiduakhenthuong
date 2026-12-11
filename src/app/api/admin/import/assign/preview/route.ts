import { route } from "@/lib/http";
import { formFile } from "@/lib/body";
import { invalid } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { previewAssignments } from "@/server/services/assignments";

/** Xem trước phân công chấm từ file danh sách CBNV (cột "Người đánh giá") — chưa ghi gì */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const file = await formFile(req, 10);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  return previewAssignments(a, file.name, Buffer.from(await file.arrayBuffer()));
});
