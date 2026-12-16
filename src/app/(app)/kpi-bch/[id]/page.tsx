import { requireActor } from "@/lib/auth";
import { guard, viewOrDenied } from "@/lib/page";
import { Denied } from "@/components/denied";
import { getBchView } from "@/server/services/bch-kpi-sheets";
import BchSheet from "./sheet";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ban?: string }> }) {
  const a = await guard(requireActor());
  const view = await viewOrDenied(getBchView(a, (await params).id, { part: (await searchParams).ban === "cap1" }));
  if (!view) return <Denied>Bạn không có quyền xem phiếu này (phiếu do người khác chấm hoặc không thuộc phạm vi của bạn).</Denied>;
  // key: dựng lại khi phiếu chuyển bước để cột nhập đúng người/đúng bước
  return <BchSheet key={`${view.version}-${view.status}`} view={JSON.parse(JSON.stringify(view))} />;
}
