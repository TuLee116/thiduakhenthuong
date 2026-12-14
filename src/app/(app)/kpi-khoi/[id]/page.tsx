import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { getBlockView } from "@/server/services/block-kpi-sheets";
import BlockSheet from "./sheet";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const view = await guard(getBlockView(a, (await params).id));
  // key: dựng lại khi phiếu chuyển bước để cột nhập đúng người / đúng bước
  return <BlockSheet key={`${view.version}-${view.status}`} view={JSON.parse(JSON.stringify(view))} />;
}
