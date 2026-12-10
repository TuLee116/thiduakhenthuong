import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { setEvaluator } from "@/server/services/accounts";

/** Bật/tắt tài khoản đánh giá (được đăng nhập) + chức danh / cấp bậc tự nhập */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ evaluator: z.boolean(), titleText: z.string().max(120).nullable().optional(), rankText: z.string().max(60).nullable().optional() }));
  await setEvaluator(a, id, b);
});
