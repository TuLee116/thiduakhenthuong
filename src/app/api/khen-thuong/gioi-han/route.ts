import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { limitSchema, saveLimit } from "@/server/services/nomination-limits";

/** BKS (Cấp 2) đặt giới hạn trần đề xuất khen thưởng: số người + số suất từng nội dung — mỗi đơn vị / riêng đơn vị / toàn đợt */
export const POST = route(async (req) => {
  const a = await requireActor();
  return saveLimit(a, await jsonBody(req, limitSchema));
});
