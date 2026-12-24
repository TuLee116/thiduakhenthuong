import { requireActor } from "@/lib/auth";
import { guard, viewOrDenied } from "@/lib/page";
import { Denied } from "@/components/denied";
import { getNomination } from "@/server/services/nominations";
import NominationForm from "./form";
import { awardTitles } from "@/server/services/award-titles";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const [v, awards] = await Promise.all([viewOrDenied(getNomination(a, (await params).id)), awardTitles()]);
  if (!v) return <Denied>Bạn không có quyền xem phiếu đề xuất này.</Denied>;
  return <NominationForm key={v.id} view={JSON.parse(JSON.stringify(v))} awards={awards} />;
}
