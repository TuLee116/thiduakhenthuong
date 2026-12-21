import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { repKinds } from "@/server/services/proposals";

export const dynamic = "force-dynamic";

/** Trang cũ "Đề xuất CBNV" → BTH đề xuất khen thưởng ở Cá nhân Công trình / Cá nhân Khối Phòng/Ban */
export default async function Page() {
  const a = await guard(requireActor());
  const k = await repKinds(a);
  redirect(k.site || !k.block ? "/kpi-bch" : "/phieu-tu-luan");
}
