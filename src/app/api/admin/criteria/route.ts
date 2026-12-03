import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { criterionSchema, saveCriteriaVersion } from "@/server/services/periods";

const schema = z.object({
  setId: z.string(),
  versionId: z.string().optional(),
  note: z.string().max(1000).optional(),
  appliesTo: z.object({ positionIds: z.array(z.string()).optional(), gradeIds: z.array(z.string()).optional() }),
  criteria: z.array(criterionSchema).min(1).max(100),
});

export const POST = route(async (req) => {
  const a = await requireAdmin();
  return { versionId: await saveCriteriaVersion(a, await jsonBody(req, schema)) };
});
