import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { closePeriod, openPeriod, publishPeriod } from "@/server/services/periods";

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const { action } = await jsonBody(req, z.object({ action: z.enum(["open", "close", "publish"]) }));
  if (action === "open") return openPeriod(a, id);
  if (action === "close") return closePeriod(a, id);
  return publishPeriod(a, id);
});
