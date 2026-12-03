import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import PlaceView from "../place-view";

export default async function Page({ searchParams }: { searchParams: Promise<{ tat_ca?: string }> }) {
  const a = await guard(requireActor());
  return <PlaceView actor={a} place="CLUSTER" all={(await searchParams).tat_ca === "1"} />;
}
