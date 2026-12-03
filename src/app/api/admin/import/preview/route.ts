import { route } from "@/lib/http";
import { invalid } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { previewImport } from "@/server/services/importExcel";

export const POST = route(async (req) => {
  const a = await requireAdmin();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw invalid("Chưa chọn file");
  if (file.size > 5 * 1024 * 1024) throw invalid("File tối đa 5 MB");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  return previewImport(a, file.name, Buffer.from(await file.arrayBuffer()));
});
