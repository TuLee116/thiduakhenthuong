import { route } from "@/lib/http";
import { invalid } from "@/lib/errors";
import { requireActor } from "@/lib/auth";
import { exportTemplate } from "@/server/services/kpi-template-excel";

/** Tải mẫu KPI cụm / Khối ra Excel để sửa (?kind=site|block&id=) */
export const GET = route(async (req) => {
  const a = await requireActor();
  const q = new URL(req.url).searchParams;
  const kind = q.get("kind");
  if (kind !== "site" && kind !== "block") throw invalid("Loại mẫu không hợp lệ");
  const { name, buf } = await exportTemplate(a, kind, q.get("id") ?? "");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name.replace(/[^A-Za-z0-9._-]/g, "_")}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
});
