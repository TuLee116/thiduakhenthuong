import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { bchSetupSchema, saveBchSetup } from "@/server/services/bch-kpi";

/** Chọn mẫu KPI cá nhân theo chức danh cho đợt đang cấu hình */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  await saveBchSetup(a, id, await jsonBody(req, bchSetupSchema));
  return { ok: true };
});
