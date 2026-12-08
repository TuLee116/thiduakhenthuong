import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { audienceSchema, countAudience } from "@/server/services/periods";

/** Xem trước số CBNV thuộc đối tượng đang chọn (chỉ đọc, chưa lưu) */
export const POST = route<{ id: string }>(async (req) => {
  const a = await requireAdmin();
  return countAudience(a, await jsonBody(req, audienceSchema));
});
