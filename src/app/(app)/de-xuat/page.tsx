import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { proposalBoard } from "@/server/services/proposals";

export const dynamic = "force-dynamic";

/** Trang cũ "Đề xuất CBNV" → đánh giá trực tiếp ở Cá nhân Công trình / Cá nhân Phòng/Ban */
export default async function Page() {
  const a = await guard(requireActor());
  const b = await proposalBoard(a);
  redirect(b.periods.some((pp) => pp.sites.length) || !b.periods.some((pp) => pp.blocks.length) ? "/kpi-bch" : "/phieu-tu-luan");
}
