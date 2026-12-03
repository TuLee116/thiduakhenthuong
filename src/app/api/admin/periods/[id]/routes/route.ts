import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { routeRuleSchema, saveRouteRules } from "@/server/services/periods";

export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  await saveRouteRules(a, id, await jsonBody(req, z.array(routeRuleSchema).max(500)));
});
