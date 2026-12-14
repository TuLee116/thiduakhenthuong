import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { blockKpiSetupSchema, saveBlockKpiSetup } from "@/server/services/block-kpi";

/** Lưu mẫu KPI Khối + kế hoạch năm (chỉ khi đợt đang cấu hình) */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  await saveBlockKpiSetup(a, id, await jsonBody(req, blockKpiSetupSchema));
});
