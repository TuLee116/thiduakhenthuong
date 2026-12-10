import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { finalizeEssay, forwardEssay, reopenEssay, returnEssay, saveEssaySheet, submitEssay } from "@/server/services/essay";

/** Lưu nội dung ở bước của mình */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ version: z.number().int(), input: z.unknown() }));
  return saveEssaySheet(a, id, b.version, b.input);
});

/** Chuyển bước: gửi BKS · gửi Lãnh đạo · chốt · trả lại · mở lại */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ action: z.enum(["submit", "forward", "finalize", "return", "reopen"]), version: z.number().int(), text: z.string().max(2000).optional() }));
  switch (b.action) {
    case "submit": return submitEssay(a, id, b.version);
    case "forward": return forwardEssay(a, id, b.version, b.text);
    case "finalize": return finalizeEssay(a, id, b.version, b.text);
    case "return": return returnEssay(a, id, b.version, b.text ?? "");
    case "reopen": return reopenEssay(a, id, b.version, b.text ?? "");
  }
});
