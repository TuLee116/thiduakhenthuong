import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { savePositionTitles } from "@/server/services/bch-kpi";

/** Ánh xạ Chức vụ → chức danh KPI chức danh (dùng chung mọi đợt; đặt ở đây để cùng quyền mục Đợt xét) */
export const PUT = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ rows: z.array(z.object({ positionId: z.string().min(1), titleNo: z.number().int().min(1).max(200).nullable() })).max(500) }));
  await savePositionTitles(a, b.rows);
  return { ok: true };
});
