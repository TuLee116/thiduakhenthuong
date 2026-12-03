import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { setActive } from "@/server/services/accounts";

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ active: z.boolean(), reason: z.string().trim().min(1, "Cần nhập lý do").max(500) }));
  await setActive(a, id, b.active, b.reason);
});
