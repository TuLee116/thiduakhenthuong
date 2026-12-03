import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { requestMeta } from "@/lib/session";
import { mfaVerify } from "@/server/services/accounts";

export const POST = route(async (req) => {
  const a = await requireActor();
  const { otp } = await jsonBody(req, z.object({ otp: z.string().min(6).max(10) }));
  await mfaVerify(a, otp, (await requestMeta()).ip);
});
