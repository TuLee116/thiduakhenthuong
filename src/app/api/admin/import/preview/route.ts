import { route } from "@/lib/http";
import { formFile } from "@/lib/body";
import { invalid } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { previewImport } from "@/server/services/importExcel";

export const POST = route(async (req) => {
  const a = await requireAdmin();
  const file = await formFile(req, 5);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  return previewImport(a, file.name, Buffer.from(await file.arrayBuffer()));
});
