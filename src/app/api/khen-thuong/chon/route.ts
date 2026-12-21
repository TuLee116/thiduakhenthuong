import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { toggleNomination } from "@/server/services/nominations";

/** Cấp 1 chọn / bỏ chọn CBNV đề xuất khen thưởng (chọn → tạo phiếu KPI + dòng BTH) */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ periodId: z.string().min(1), unitType: z.enum(["SITE", "BLOCK"]), unitId: z.string().min(1), userId: z.string().min(1), on: z.boolean(), force: z.boolean().optional() }));
  return toggleNomination(a, b);
});
