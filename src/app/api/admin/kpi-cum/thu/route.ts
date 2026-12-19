import { z } from "zod";
import { route } from "@/lib/http";
import { formFileAndFields, jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { invalid } from "@/lib/errors";
import { commitTestFill, previewTestFill, revertTestFill } from "@/server/services/site-kpi-testfill";

/** Quản trị đợt: tải file dữ liệu giả định KPI cụm → xem trước (chưa ghi) */
export const POST = route(async (req) => {
  const a = await requireActor();
  const { file, fields } = await formFileAndFields(req, 20);
  if (!fields.periodId) throw invalid("Chưa chọn đợt");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  return previewTestFill(a, fields.periodId, file.name, Buffer.from(await file.arrayBuffer()));
});

/** Ghi (điền 3 cấp + chốt) hoặc xóa dữ liệu thử */
export const PUT = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ batchId: z.string().min(1), action: z.enum(["commit", "revert"]) }));
  return b.action === "commit" ? commitTestFill(a, b.batchId) : revertTestFill(a, b.batchId);
});
