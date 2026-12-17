import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { setTemplateDefault } from "@/server/services/kpi-defaults";

/** Đặt mẫu KPI mặc định (đợt mới tự chọn) — BKS / quản trị Hệ quy chiếu */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ kind: z.enum(["site", "bch", "block"]), id: z.string().min(1) }));
  return setTemplateDefault(a, b.kind, b.id);
});
