import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { env } from "@/lib/env";
import { requestMeta } from "@/lib/session";
import { requestPasswordReset } from "@/server/services/accounts";

/** Quên mật khẩu: gửi liên kết đặt lại về email (luôn trả cùng thông báo — không tiết lộ tài khoản có tồn tại) */
export const POST = route(async (req) => {
  const { code } = await jsonBody(req, z.object({ code: z.string().trim().min(1).max(254) }));
  const base = env.appUrl || req.headers.get("origin") || new URL(req.url).origin;
  await requestPasswordReset(code, (await requestMeta()).ip, base);
  return { ok: true };
});
