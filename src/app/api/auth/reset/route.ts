import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requestMeta } from "@/lib/session";
import { resetPasswordWithToken } from "@/server/services/accounts";

export const POST = route(async (req) => {
  const { token, password } = await jsonBody(req, z.object({ token: z.string().min(20).max(200), password: z.string().min(1).max(200) }));
  await resetPasswordWithToken(token, password, (await requestMeta()).ip);
  return { ok: true };
});
