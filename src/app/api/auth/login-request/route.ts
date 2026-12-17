import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requestMeta } from "@/lib/session";
import { requestLogin } from "@/server/services/login-requests";

/** Quên mật khẩu: gửi yêu cầu cấp lại đăng nhập cho BKS / quản trị (luôn trả cùng thông báo) */
export const POST = route(async (req) => {
  const b = await jsonBody(req, z.object({ code: z.string().trim().min(1).max(254), message: z.string().trim().max(500).optional() }));
  return requestLogin(b.code, b.message ?? null, (await requestMeta()).ip);
});
