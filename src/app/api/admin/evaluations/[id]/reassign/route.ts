import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { reassignStep } from "@/server/services/evaluations";

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ level: z.number().int().min(0), approverId: z.string(), reason: z.string().trim().min(1) }));
  await reassignStep(a, id, b.level, b.approverId, b.reason);
});
