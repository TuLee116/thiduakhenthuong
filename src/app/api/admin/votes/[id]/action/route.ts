import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { campaignAction } from "@/server/services/votes";

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ action: z.enum(["open", "close", "reopen", "draft"]), reason: z.string().max(500).optional() }));
  await campaignAction(a, id, b.action, b.reason);
});
