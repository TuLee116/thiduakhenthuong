import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { env } from "@/lib/env";
import { createSession, requestMeta, setSessionCookie } from "@/lib/session";
import { bootstrapAdminWeb, setupSchema } from "@/server/services/setup";

export const POST = route(async (req) => {
  const b = await jsonBody(req, setupSchema);
  const meta = await requestMeta();
  const r = await bootstrapAdminWeb(b, meta.ip);
  // Đăng nhập luôn cho người vừa khởi tạo
  await setSessionCookie(await createSession(r.userId, meta));
  return { next: env.adminMfaRequired ? "/xac-thuc-mfa" : "/quan-tri" };
});
