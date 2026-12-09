import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { exportBchSheet } from "@/server/services/bch-kpi-excel";

export const GET = route<{ id: string }>(async (_req, { id }) => {
  const a = await requireActor();
  const r = await exportBchSheet(a, id);
  await audit({ actorId: a.id, action: "bch.sheet.exported", entityType: "BchKpiSheet", entityId: id });
  return new Response(new Uint8Array(r.buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(r.fileName)}`,
      "Cache-Control": "no-store",
    },
  });
});
