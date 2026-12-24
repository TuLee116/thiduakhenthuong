import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { resetToFirstLogin } from "@/server/services/accounts";

/** Reset mật khẩu: tài khoản đăng nhập lại như lần đầu (chỉ nhập ID, tự đặt mật khẩu) */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ reason: z.string().trim().min(1, "Cần nhập lý do").max(500) }));
  return resetToFirstLogin(a, id, b.reason);
});
