import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { createPeriod, periodInputSchema } from "@/server/services/periods";

export const POST = route(async (req) => {
  const a = await requireAdmin();
  const p = await createPeriod(a, await jsonBody(req, periodInputSchema), { defaults: true });
  return { id: p.id };
});
