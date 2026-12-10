import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { login } from "@/server/services/accounts";
import { createSession, requestMeta, setSessionCookie } from "@/lib/session";

export const POST = route(async (req) => {
  const { code, password } = await jsonBody(req, z.object({ code: z.string().min(1).max(254), password: z.string().max(200).default("") }));
  const meta = await requestMeta();
  const r = await login(code, password, meta.ip);
  const token = await createSession(r.userId, meta);
  await setSessionCookie(token);
  // home: màn hình bắt buộc theo vai trò (HĐQT, Ban Kiểm soát → Tổng quan); null = theo trang người dùng đã chọn
  return { mustChangePassword: r.mustChangePassword, needMfa: r.needMfa };
});
