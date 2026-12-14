import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { getEssayView } from "@/server/services/essay";
import EssayForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ban?: string }> }) {
  const a = await guard(requireActor());
  const v = await guard(getEssayView(a, (await params).id, { part: (await searchParams).ban === "cap1" }));
  return <EssayForm view={JSON.parse(JSON.stringify(v))} />;
}
