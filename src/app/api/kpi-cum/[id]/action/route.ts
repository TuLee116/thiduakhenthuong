import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { approveSheet, finalizeSheet, reopenSheet, resetSheet, returnSheet, submitSheet } from "@/server/services/site-kpi-sheets";

const schema = z.object({ action: z.enum(["submit", "approve", "finalize", "return", "reopen", "reset"]), version: z.number().int(), text: z.string().max(2000).optional() });

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, schema);
  switch (b.action) {
    case "submit": return submitSheet(a, id, b.version);
    case "approve": return approveSheet(a, id, b.version, b.text);
    case "finalize": return finalizeSheet(a, id, b.version, b.text);
    case "return": return returnSheet(a, id, b.version, b.text ?? "");
    case "reopen": return reopenSheet(a, id, b.version, b.text ?? "");
    case "reset": return resetSheet(a, id, b.version, b.text ?? "");
  }
});
