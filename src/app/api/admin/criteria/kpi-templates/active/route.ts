import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { setTemplateActive } from "@/server/services/kpi-template-excel";

/** Hiện / ẩn mẫu KPI cụm / Khối trong danh sách chọn ở Đợt xét */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ kind: z.enum(["site", "block"]), id: z.string().min(1), active: z.boolean() }));
  await setTemplateActive(a, b.kind, b.id, b.active);
  return { ok: true };
});
