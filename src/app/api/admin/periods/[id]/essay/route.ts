import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { savePeriodEssay } from "@/server/services/essay";

/** Chọn mẫu phiếu tự luận văn phòng (cá nhân / tập thể) cho đợt */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  await savePeriodEssay(a, id, await jsonBody(req, z.object({ individualId: z.string().nullable(), unitId: z.string().nullable() })));
  return { ok: true };
});
