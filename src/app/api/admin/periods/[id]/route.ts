import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { deletePeriod, periodInputSchema, updatePeriod } from "@/server/services/periods";
import { z } from "zod";

export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ version: z.number().int(), reason: z.string().max(500).optional(), data: periodInputSchema }));
  await updatePeriod(a, id, b.version, b.data, b.reason);
});

export const DELETE = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const hasBody = Number(req.headers.get("content-length") ?? 0) > 0;
  const b = hasBody ? await jsonBody(req, z.object({ confirmCode: z.string().max(60).optional(), reason: z.string().max(500).optional() })) : {};
  return deletePeriod(a, id, b);
});
