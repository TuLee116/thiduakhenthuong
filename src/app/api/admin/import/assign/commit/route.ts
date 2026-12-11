import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { commitAssignments } from "@/server/services/assignments";

/** Ghi phân công chấm (thay toàn bộ phân công cũ) */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const { batchId } = await jsonBody(req, z.object({ batchId: z.string() }));
  return commitAssignments(a, batchId);
});
