import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { rangeSchema, saveRanges } from "@/server/services/nomination-limits";

/** BKS (Cấp 2) đặt giới hạn chọn cá nhân theo dải cấp bậc × giải cho Cấp 1 (mức chung / mức riêng) */
export const POST = route(async (req) => {
  const a = await requireActor();
  return saveRanges(a, await jsonBody(req, rangeSchema));
});
