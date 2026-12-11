import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { bindTitlesToPositions, savePositionTitles } from "@/server/services/bch-kpi";

/** Gắn Chức vụ ↔ chức danh KPI chức danh: rows = gắn tay; auto/create = tự gắn theo tên / tạo chức vụ còn thiếu */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.union([
    z.object({ action: z.literal("map"), rows: z.array(z.object({ positionId: z.string().min(1), titleNo: z.number().int().min(1).max(200).nullable() })).max(500) }),
    z.object({ action: z.enum(["auto", "create"]), templateId: z.string().min(1) }),
  ]));
  if (b.action === "map") { await savePositionTitles(a, b.rows); return { ok: true }; }
  return bindTitlesToPositions(a, b.templateId, b.action);
});
