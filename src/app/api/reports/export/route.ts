import { EvalKind, EvalStatus } from "@prisma/client";
import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { forbidden, invalid } from "@/lib/errors";
import { canSeeOverview } from "@/server/services/access";
import { audit } from "@/lib/audit";
import { exportResults } from "@/server/services/reports";

export const GET = route(async (req) => {
  const a = await requireActor();
  if (!(await canSeeOverview(a))) throw forbidden("Chỉ Ban Kiểm soát / HĐQT xem báo cáo");
  const q = new URL(req.url).searchParams;
  const periodId = q.get("periodId");
  if (!periodId) throw invalid("Chưa chọn đợt");
  const f = {
    periodId,
    kind: (q.get("kind") as EvalKind) || undefined,
    blockId: q.get("blockId") || undefined,
    departmentId: q.get("departmentId") || undefined,
    locationId: q.get("locationId") || undefined,
    siteId: q.get("siteId") || undefined,
    status: (q.get("status") as EvalStatus) || undefined,
  };
  const r = await exportResults(a, f);
  await audit({ actorId: a.id, action: "report.exported", entityType: "Period", entityId: periodId, after: { filter: f, rows: r.count } });
  return new Response(new Uint8Array(r.buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${r.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});
