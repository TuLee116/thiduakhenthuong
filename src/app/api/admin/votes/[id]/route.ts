import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { updateCampaign, voteConfigSchema } from "@/server/services/votes";

export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ version: z.number().int(), data: voteConfigSchema }));
  await updateCampaign(a, id, b.version, b.data);
});
