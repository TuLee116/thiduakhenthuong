import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { rulesSchema, saveRules } from "@/server/services/nomination-limits";

/** BKS (Cấp 2) lưu danh sách quy tắc giới hạn đề xuất của đợt + loại đơn vị (phạm vi · cấp bậc · giải · tối đa) */
export const POST = route(async (req) => {
  const a = await requireActor();
  return saveRules(a, await jsonBody(req, rulesSchema));
});
