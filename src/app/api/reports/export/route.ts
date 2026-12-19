import { attachment } from "@/lib/download";
import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { invalid } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { exportReport } from "@/server/services/reports";

/** Xuất Excel báo cáo đợt — đúng phạm vi người xem (toàn bộ / đơn vị được giao) */
export const GET = route(async (req) => {
  const a = await requireActor();
  const periodId = new URL(req.url).searchParams.get("periodId");
  if (!periodId) throw invalid("Chưa chọn đợt");
  const r = await exportReport(a, periodId);
  await audit({ actorId: a.id, action: "report.exported", entityType: "Period", entityId: periodId });
  return new Response(new Uint8Array(r.buffer), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": attachment(r.fileName), "Cache-Control": "no-store" },
  });
});
