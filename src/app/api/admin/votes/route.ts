import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { createCampaign } from "@/server/services/votes";

export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ periodId: z.string().min(1), name: z.string().max(200).optional() }));
  const c = await createCampaign(a, b.periodId, b.name);
  return { id: c.id };
});
