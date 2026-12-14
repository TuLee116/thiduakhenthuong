import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { finalizeBlock, forwardBlock, reopenBlock, returnBlock, submitBlock } from "@/server/services/block-kpi-sheets";

const schema = z.object({ action: z.enum(["submit", "forward", "finalize", "return", "reopen"]), version: z.number().int(), text: z.string().max(2000).optional() });

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, schema);
  switch (b.action) {
    case "submit": return submitBlock(a, id, b.version);
    case "forward": return forwardBlock(a, id, b.version, b.text);
    case "finalize": return finalizeBlock(a, id, b.version, b.text);
    case "return": return returnBlock(a, id, b.version, b.text ?? "");
    case "reopen": return reopenBlock(a, id, b.version, b.text ?? "");
  }
});
