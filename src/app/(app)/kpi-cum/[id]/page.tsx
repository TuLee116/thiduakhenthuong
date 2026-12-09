import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { getSheetView } from "@/server/services/site-kpi-sheets";
import SiteKpiSheet from "./sheet";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const view = await guard(getSheetView(a, (await params).id));
  // key: dựng lại khi phiếu chuyển bước để cột nhập đúng người/đúng bước
  return <SiteKpiSheet key={`${view.version}-${view.status}`} view={JSON.parse(JSON.stringify(view))} />;
}
