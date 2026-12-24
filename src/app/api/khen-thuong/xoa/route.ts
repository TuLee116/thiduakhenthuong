import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { purgeNominations } from "@/server/services/nominations";

/** BKS / quản trị đợt xoá người đã chọn khỏi BTH văn phòng (Cấp 1 đề xuất lại từ đầu) */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ ids: z.array(z.string().min(1)).min(1, "Chưa chọn người nào").max(2000), reason: z.string().trim().min(1, "Cần nhập lý do").max(500) }));
  return purgeNominations(a, b.ids, b.reason);
});
