import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { approve, finalize, reopen, returnForRevision, submit } from "@/server/services/evaluations";

const schema = z.object({
  action: z.enum(["submit", "approve", "return", "finalize", "reopen"]),
  version: z.number().int(),
  text: z.string().max(2000).optional(),
});

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, schema);
  switch (b.action) {
    case "submit": return submit(a, id, b.version);
    case "approve": return approve(a, id, b.version, b.text);
    case "return": return returnForRevision(a, id, b.version, b.text ?? "");
    case "finalize": return finalize(a, id, b.version, b.text);
    case "reopen": return reopen(a, id, b.version, b.text ?? "");
  }
});
