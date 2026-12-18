import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { awardTitlesSchema, saveAwardTitles } from "@/server/services/award-titles";

/** BKS / quản trị lưu danh sách danh hiệu đề xuất khen thưởng (thứ tự, tên, tên ngắn, cần ghi rõ, đang dùng) */
export const PUT = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, awardTitlesSchema);
  return saveAwardTitles(a, b);
});
