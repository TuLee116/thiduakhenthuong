import { z } from "zod";
import { route } from "@/lib/http";
import { formFileAndFields, jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { invalid } from "@/lib/errors";
import { commitTestFill, previewTestFill, revertTestFill } from "@/server/services/site-kpi-testfill";
import { resetPeriodSheets } from "@/server/services/site-kpi-sheets";

/** Quản trị đợt: tải file dữ liệu giả định KPI cụm → xem trước (chưa ghi) */
export const POST = route(async (req) => {
  const a = await requireActor();
  const { file, fields } = await formFileAndFields(req, 20);
  if (!fields.periodId) throw invalid("Chưa chọn đợt");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  return previewTestFill(a, fields.periodId, file.name, Buffer.from(await file.arrayBuffer()));
});

/** Ghi (điền 3 cấp + chốt) / xóa dữ liệu thử / đánh giá lại từ đầu toàn bộ phiếu cụm của đợt */
export const PUT = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("commit"), batchId: z.string().min(1) }),
    z.object({ action: z.literal("revert"), batchId: z.string().min(1) }),
    z.object({ action: z.literal("reset"), periodId: z.string().min(1), reason: z.string().trim().min(1, "Cần nhập lý do").max(500) }),
  ]));
  if (b.action === "commit") return commitTestFill(a, b.batchId);
  if (b.action === "revert") return revertTestFill(a, b.batchId);
  return resetPeriodSheets(a, b.periodId, b.reason);
});
