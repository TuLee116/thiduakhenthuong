import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { clearLoginLocks, listLoginLocks } from "@/server/services/accounts";

export const GET = route(async () => listLoginLocks(await requireAdmin()));
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ key: z.string().max(300).nullable() }));
  return clearLoginLocks(a, b.key);
});
