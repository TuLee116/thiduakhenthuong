import { attachment } from "@/lib/download";
import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { invalid } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { exportSiteKpiSummary } from "@/server/services/site-kpi-excel";

export const GET = route(async (req) => {
  const a = await requireActor();
  const periodId = new URL(req.url).searchParams.get("periodId");
  if (!periodId) throw invalid("Chưa chọn đợt");
  const r = await exportSiteKpiSummary(a, periodId);
  await audit({ actorId: a.id, action: "sitekpi.exported", entityType: "Period", entityId: periodId, after: { rows: r.rows } });
  return new Response(new Uint8Array(r.buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": attachment(r.fileName),
      "Cache-Control": "no-store",
    },
  });
});
