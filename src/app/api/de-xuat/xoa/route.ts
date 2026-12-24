import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { purgeBchSheets } from "@/server/services/proposals";

/** BKS / quản trị đợt xoá phiếu KPI cá nhân (mọi phần + dòng BTH) của các CBNV đã chọn — làm lại từ đầu */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ periodId: z.string().min(1), userIds: z.array(z.string().min(1)).min(1, "Chưa chọn phiếu nào").max(2000), reason: z.string().trim().min(1, "Cần nhập lý do").max(500) }));
  return purgeBchSheets(a, b.periodId, b.userIds, b.reason);
});
