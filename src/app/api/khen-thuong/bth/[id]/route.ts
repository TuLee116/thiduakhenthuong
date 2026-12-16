import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { returnNominationList, submitNominationList } from "@/server/services/nominations";

/** BTH: Cấp 1 gửi BKS · BKS / Lãnh đạo trả lại (kèm lý do) */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ action: z.enum(["submit", "return"]), reason: z.string().max(1000).optional() }));
  return b.action === "submit" ? submitNominationList(a, id) : returnNominationList(a, id, b.reason ?? "");
});
