import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { saveSiteTargets, siteTargetsSchema } from "@/server/services/site-kpi-sheets";

/** BKS thiết lập target từng cụm: kế hoạch sản lượng cam kết (tỷ) / không ký cam kết */
export const PUT = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, siteTargetsSchema.extend({ periodId: z.string() }));
  return saveSiteTargets(a, b.periodId, { rows: b.rows });
});
