import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import PlaceGuard from "../place-guard";

export default async function Page({ searchParams }: { searchParams: Promise<{ tat_ca?: string }> }) {
  const a = await guard(requireActor());
  return <PlaceGuard actor={a} place="CLUSTER" all={(await searchParams).tat_ca === "1"} />;
}
