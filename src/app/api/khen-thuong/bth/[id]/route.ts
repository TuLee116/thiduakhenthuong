import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { finalizeNominationList, forwardNominationList, returnNominationList, submitNominationList } from "@/server/services/nominations";

/** BTH: Cấp 1 gửi BKS · BKS chuyển Lãnh đạo · Lãnh đạo chốt · trả lại (kèm lý do) */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ action: z.enum(["submit", "return", "forward", "finalize"]), reason: z.string().max(1000).optional() }));
  if (b.action === "submit") return submitNominationList(a, id);
  if (b.action === "forward") return forwardNominationList(a, id);
  if (b.action === "finalize") return finalizeNominationList(a, id);
  return returnNominationList(a, id, b.reason ?? "");
});
