import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { saveScores } from "@/server/services/evaluations";

const num = z.number().finite().nullable().optional();
const schema = z.object({
  version: z.number().int(),
  stage: z.number().int().min(0),
  items: z
    .array(
      z.object({
        criterionId: z.string(),
        input: z.object({ value: num, numerator: num, denominator: num, na: z.boolean().optional() }),
        note: z.string().max(2000).nullable().optional(),
      }),
    )
    .max(200),
});

export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, schema);
  return saveScores(a, id, b.version, b.stage, b.items);
});
