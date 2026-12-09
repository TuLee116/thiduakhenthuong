import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { invalid } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { exportBchSummary } from "@/server/services/bch-kpi-sheets";

export const GET = route(async (req) => {
  const a = await requireActor();
  const periodId = new URL(req.url).searchParams.get("periodId");
  if (!periodId) throw invalid("Chưa chọn đợt");
  const r = await exportBchSummary(a, periodId);
  await audit({ actorId: a.id, action: "bch.exported", entityType: "Period", entityId: periodId, after: { period: r.periodName } });
  return new Response(new Uint8Array(r.buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`kpi-ca-nhan-bch-${r.periodName}.xlsx`)}`,
      "Cache-Control": "no-store",
    },
  });
});
