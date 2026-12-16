import { requireActor } from "@/lib/auth";
import { guard, viewOrDenied } from "@/lib/page";
import { Denied } from "@/components/denied";
import { getBchView } from "@/server/services/bch-kpi-sheets";
import BchSheet from "./sheet";
import { isRepresentative, proposalBoard } from "@/server/services/proposals";
import { sitePeers } from "../../de-xuat/board";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ban?: string }> }) {
  const a = await guard(requireActor());
  const view = await viewOrDenied(getBchView(a, (await params).id, { part: (await searchParams).ban === "cap1" }));
  if (!view) return <Denied>Bạn không có quyền xem phiếu này (phiếu do người khác chấm hoặc không thuộc phạm vi của bạn).</Denied>;
  // key: dựng lại khi phiếu chuyển bước để cột nhập đúng người/đúng bước
  // Người chấm: chọn CBNV khác ngay trong màn hình đánh giá
  const peers = (await isRepresentative(a)) ? sitePeers(await proposalBoard(a), view.period.id) : [];
  return <BchSheet key={`${view.id}-${view.version}-${view.status}`} view={JSON.parse(JSON.stringify(view))} peers={peers} />;
}
