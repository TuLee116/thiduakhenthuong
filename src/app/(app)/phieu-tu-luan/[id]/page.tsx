import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { getEssayView } from "@/server/services/essay";
import EssayForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const v = await guard(getEssayView(a, (await params).id));
  return <EssayForm view={JSON.parse(JSON.stringify(v))} />;
}
