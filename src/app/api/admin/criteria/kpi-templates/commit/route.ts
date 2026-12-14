import { route } from "@/lib/http";
import { formFileAndFields } from "@/lib/body";
import { invalid } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { commitTemplate } from "@/server/services/kpi-template-excel";

/** Ghi mẫu KPI đã sửa thành phiên bản mới (kiểm tra lại toàn bộ trước khi ghi) */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const { file, fields } = await formFileAndFields(req, 5);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  if (fields.kind !== "site" && fields.kind !== "block") throw invalid("Loại mẫu không hợp lệ");
  return commitTemplate(a, fields.kind, fields.baseId ?? "", Buffer.from(await file.arrayBuffer()), { name: fields.name ?? "", replace: fields.replace === "1" });
});
