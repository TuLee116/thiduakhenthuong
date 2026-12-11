import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { setWorkProjects } from "@/server/services/accounts";

/** Công trình làm việc / kiêm nhiệm + trọng số % thời gian */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({
    siteId: z.string().nullable().optional(),
    projectIds: z.array(z.string()).max(50),
    projectWeights: z.record(z.string(), z.number().positive().max(100)).default({}),
    reason: z.string().trim().min(1, "Cần nhập lý do").max(500),
  }));
  return setWorkProjects(a, id, b, b.reason);
});
