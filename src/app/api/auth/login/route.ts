import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { login } from "@/server/services/accounts";
import { createSession, requestMeta, setSessionCookie } from "@/lib/session";

export const POST = route(async (req) => {
  const { code, password } = await jsonBody(req, z.object({ code: z.string().min(1).max(254), password: z.string().min(1).max(200) }));
  const meta = await requestMeta();
  const r = await login(code, password, meta.ip);
  const token = await createSession(r.userId, meta);
  await setSessionCookie(token);
  return { mustChangePassword: r.mustChangePassword, needMfa: r.needMfa };
});
