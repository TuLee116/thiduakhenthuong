import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { exportFollowUp } from "@/server/services/followup";

/** Xuất Excel danh sách đôn đốc của đợt (?dot=) — cùng quyền Màn hình tổng */
export const GET = route(async (req) => {
  const a = await requireActor();
  const { buffer, periodName } = await exportFollowUp(a, new URL(req.url).searchParams.get("dot") ?? undefined);
  await audit({ actorId: a.id, action: "followup.exported", entityType: "Period", entityId: null, after: { period: periodName } });
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`don-doc-${periodName || "dot-xet"}.xlsx`)}`,
      "Cache-Control": "no-store",
    },
  });
});
