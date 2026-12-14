import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { saveTemplateDirect } from "@/server/services/kpi-template-excel";

/** Sửa mẫu KPI trực tiếp trên web: dryRun = chỉ kiểm tra; không thì ghi phiên bản mới */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ kind: z.enum(["site", "block"]), baseId: z.string().min(1), config: z.unknown(), name: z.string().default(""), replace: z.boolean().default(true), dryRun: z.boolean().default(false) }));
  return saveTemplateDirect(a, b.kind, b.baseId, b.config, { name: b.name, replace: b.replace, dryRun: b.dryRun });
});
