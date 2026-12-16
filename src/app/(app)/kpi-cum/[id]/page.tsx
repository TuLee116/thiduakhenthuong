import { requireActor } from "@/lib/auth";
import { guard, viewOrDenied } from "@/lib/page";
import { Denied } from "@/components/denied";
import { getSheetView } from "@/server/services/site-kpi-sheets";
import SiteKpiSheet from "./sheet";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const view = await viewOrDenied(getSheetView(a, (await params).id));
  if (!view) return <Denied>Bạn không có quyền xem phiếu này (phiếu do người khác chấm hoặc không thuộc phạm vi của bạn).</Denied>;
  // key: dựng lại khi phiếu chuyển bước để cột nhập đúng người/đúng bước
  return <SiteKpiSheet key={`${view.version}-${view.status}`} view={JSON.parse(JSON.stringify(view))} />;
}
