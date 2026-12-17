import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { clusterSitesSchema, setClusterKpiSites } from "@/server/services/cluster-kpi-sites";

/** Chọn cụm công trình được chấm KPI tập thể (BKS / quản trị) */
export const PUT = route(async (req) => {
  const a = await requireActor();
  return setClusterKpiSites(a, await jsonBody(req, clusterSitesSchema));
});
