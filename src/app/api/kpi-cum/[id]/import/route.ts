import { route } from "@/lib/http";
import { invalid } from "@/lib/errors";
import { requireActor } from "@/lib/auth";
import { importV8ForSheet } from "@/server/services/site-kpi-excel";

/** Đọc file mẫu V8 → trả số liệu cho cột đang xử lý (người dùng xem lại rồi Lưu) */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw invalid("Chưa chọn file");
  if (file.size > 15 * 1024 * 1024) throw invalid("File tối đa 15 MB");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx (mẫu KPI cụm V8)");
  return importV8ForSheet(a, id, Buffer.from(await file.arrayBuffer()));
});
