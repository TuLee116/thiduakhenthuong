import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { savePeriodApprovers } from "@/server/services/essay";

/** BKS (cấp 2) và Lãnh đạo (cấp 3) mặc định của đợt — dùng chung mọi loại phiếu */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  await savePeriodApprovers(a, id, await jsonBody(req, z.object({ reviewerId: z.string().nullable(), approverId: z.string().nullable() })));
  return { ok: true };
});
