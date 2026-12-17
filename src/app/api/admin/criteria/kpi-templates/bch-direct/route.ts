import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { saveBchTemplateDirect } from "@/server/services/kpi-defaults";

/** Sửa mẫu KPI cá nhân theo chức danh trên web: dryRun = chỉ kiểm tra; không thì ghi phiên bản mới */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ baseId: z.string().min(1), config: z.unknown(), name: z.string().default(""), replace: z.boolean().default(true), dryRun: z.boolean().default(false) }));
  return saveBchTemplateDirect(a, b.baseId, b.config, { name: b.name, replace: b.replace, dryRun: b.dryRun });
});
