import { route } from "@/lib/http";
import { formFileAndFields } from "@/lib/body";
import { invalid } from "@/lib/errors";
import { requireActor } from "@/lib/auth";
import { previewTemplate } from "@/server/services/kpi-template-excel";

/** Xem trước mẫu KPI đã sửa (kiểm tra + liệt kê thay đổi) — chưa ghi gì */
export const POST = route(async (req) => {
  const a = await requireActor();
  const { file, fields } = await formFileAndFields(req, 5);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  if (fields.kind !== "site" && fields.kind !== "block") throw invalid("Loại mẫu không hợp lệ");
  return previewTemplate(a, fields.kind, fields.baseId ?? "", Buffer.from(await file.arrayBuffer()));
});
