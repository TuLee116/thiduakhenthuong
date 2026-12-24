import { requireActor } from "@/lib/auth";
import { guard, viewOrDenied } from "@/lib/page";
import { Denied, NotYet } from "@/components/denied";
import { getBlockView } from "@/server/services/block-kpi-sheets";
import BlockSheet from "./sheet";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const view = await viewOrDenied(getBlockView(a, (await params).id));
  if (!view) return <Denied title="Chưa mở được phiếu"><NotYet /></Denied>;
  // key: dựng lại khi phiếu chuyển bước để cột nhập đúng người / đúng bước
  return <BlockSheet key={`${view.version}-${view.status}`} view={JSON.parse(JSON.stringify(view))} />;
}
