import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { createAccount, manualAccountSchema } from "@/server/services/userCreate";

/** Thêm tài khoản thủ công — trả mật khẩu tạm MỘT lần */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  return createAccount(a, await jsonBody(req, manualAccountSchema));
});
