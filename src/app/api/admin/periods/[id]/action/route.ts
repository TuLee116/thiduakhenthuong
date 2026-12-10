import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { adminFinalizePeriod, closePeriod, openPeriod, pausePeriod, publishPeriod, resumePeriod } from "@/server/services/periods";

/** Vận hành đợt: mở · đóng nộp · tạm dừng / tiếp tục · chốt đợt (chốt thay hồ sơ còn lại) · công bố */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const { action, reason } = await jsonBody(req, z.object({ action: z.enum(["open", "close", "pause", "resume", "finalize", "publish"]), reason: z.string().trim().max(500).optional() }));
  switch (action) {
    case "open": return openPeriod(a, id);
    case "close": return closePeriod(a, id);
    case "pause": return pausePeriod(a, id, reason ?? "");
    case "resume": return resumePeriod(a, id);
    case "finalize": return adminFinalizePeriod(a, id, reason ?? "");
    case "publish": return publishPeriod(a, id);
  }
});
