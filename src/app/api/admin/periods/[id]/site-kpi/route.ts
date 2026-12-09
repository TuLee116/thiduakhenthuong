import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { saveSiteKpiSetup, siteKpiSetupSchema } from "@/server/services/site-kpi";

/** Lưu mẫu KPI cụm + phân công theo cụm (chỉ khi đợt đang cấu hình) */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  await saveSiteKpiSetup(a, id, await jsonBody(req, siteKpiSetupSchema));
});
