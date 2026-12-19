import { attachment } from "@/lib/download";
import { route } from "@/lib/http";
import { formFileAndFields } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { invalid } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { exportSiteTargets, readSiteTargets } from "@/server/services/site-target-excel";

/** Xuất bảng Thông tin cụm công trình ra Excel (BKS / quản trị đợt) */
export const GET = route(async (req) => {
  const a = await requireActor();
  const periodId = new URL(req.url).searchParams.get("periodId");
  if (!periodId) throw invalid("Chưa chọn đợt");
  const r = await exportSiteTargets(a, periodId);
  await audit({ actorId: a.id, action: "sitekpi.target_exported", entityType: "Period", entityId: periodId, after: { rows: r.rows } });
  return new Response(new Uint8Array(r.buffer), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": attachment(r.fileName), "Cache-Control": "no-store",
  } });
});

/** Đọc file Thông tin cụm đã điền → trả số liệu để xem trước (chưa ghi; bấm Lưu thông tin cụm mới ghi) */
export const POST = route(async (req) => {
  const a = await requireActor();
  const { file, fields } = await formFileAndFields(req, 10);
  if (!fields.periodId) throw invalid("Chưa chọn đợt");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  return readSiteTargets(a, fields.periodId, Buffer.from(await file.arrayBuffer()));
});
