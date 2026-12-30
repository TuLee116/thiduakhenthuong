import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { activityAction } from "@/server/services/activity";

/** Đăng xuất / reset về "Chưa kích hoạt" nhiều tài khoản */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ action: z.enum(["logout", "reset"]), ids: z.array(z.string().min(1)).min(1, "Chưa chọn tài khoản nào").max(2000), reason: z.string().trim().min(1, "Cần nhập lý do").max(500) }));
  return activityAction(a, b.action, b.ids, b.reason);
});
