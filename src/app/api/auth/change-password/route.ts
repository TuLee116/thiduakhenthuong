import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { changePassword } from "@/server/services/accounts";

export const POST = route(async (req) => {
  const a = await requireActor({ allowTemp: true });
  const b = await jsonBody(req, z.object({ current: z.string().max(200).default(""), next: z.string().min(1).max(200) }));
  await changePassword(a, b.current, b.next);
});
