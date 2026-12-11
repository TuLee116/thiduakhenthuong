import { route } from "@/lib/http";
import { formFile } from "@/lib/body";
import { invalid } from "@/lib/errors";
import { requireActor } from "@/lib/auth";
import { importBchForSheet } from "@/server/services/bch-kpi-sheets";

/** Đọc file mẫu KPI cá nhân theo chức danh → số liệu cột đang xử lý (người dùng xem lại rồi Lưu) */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const file = await formFile(req, 15);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx (mẫu KPI cá nhân theo chức danh)");
  return importBchForSheet(a, id, Buffer.from(await file.arrayBuffer()));
});
