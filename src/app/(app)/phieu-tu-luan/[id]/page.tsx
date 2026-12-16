import { prisma } from "@/lib/db";
import { guard, viewOrDenied } from "@/lib/page";
import { Denied } from "@/components/denied";
import { requireActor } from "@/lib/auth";
import { getEssayView } from "@/server/services/essay";
import EssayForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ban?: string }> }) {
  const a = await guard(requireActor());
  const v = await viewOrDenied(getEssayView(a, (await params).id, { part: (await searchParams).ban === "cap1" }));
  if (!v) return <Denied>Bạn không có quyền xem phiếu này (phiếu do người khác chấm hoặc không thuộc phạm vi của bạn).</Denied>;
  const nom = await prisma.nomination.findFirst({ where: { sheetType: "ESSAY", sheetId: v.id }, select: { id: true } });
  return <EssayForm view={JSON.parse(JSON.stringify(v))} nominationId={nom?.id ?? null} />;
}
