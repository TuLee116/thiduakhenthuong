import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { finalizeBch, forwardBch, reopenBch, returnBch, submitBch } from "@/server/services/bch-kpi-sheets";

const schema = z.object({ action: z.enum(["submit", "forward", "finalize", "return", "reopen"]), version: z.number().int(), text: z.string().max(2000).optional() });

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, schema);
  switch (b.action) {
    case "submit": return submitBch(a, id, b.version);
    case "forward": return forwardBch(a, id, b.version, b.text);
    case "finalize": return finalizeBch(a, id, b.version, b.text);
    case "return": return returnBch(a, id, b.version, b.text ?? "");
    case "reopen": return reopenBch(a, id, b.version, b.text ?? "");
  }
});
