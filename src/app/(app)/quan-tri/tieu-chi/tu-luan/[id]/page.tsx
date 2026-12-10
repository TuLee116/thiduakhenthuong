import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import EssayEditor from "./editor";

export const dynamic = "force-dynamic";

/** Soạn mẫu phiếu tự luận (id = "moi" để tạo mới; ?from=<id> để sao chép) */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; kind?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const srcId = id === "moi" ? sp.from : id;
  const src = srcId ? await prisma.essayTemplate.findUnique({ where: { id: srcId } }) : null;
  if (id !== "moi" && !src) notFound();
  const locked = src && id !== "moi" ? await prisma.period.count({ where: { status: { not: "DRAFT" }, OR: [{ essayIndividualTemplateId: src.id }, { essayUnitTemplateId: src.id }] } }) : 0;
  return (
    <EssayEditor
      id={id === "moi" ? null : id}
      locked={locked > 0}
      init={src ? { code: id === "moi" ? `${src.code}-2` : src.code, name: id === "moi" ? `${src.name} (bản sao)` : src.name, kind: src.kind as "INDIVIDUAL" | "UNIT", config: JSON.parse(JSON.stringify(src.config)) } : null}
      kind={sp.kind === "UNIT" ? "UNIT" : "INDIVIDUAL"}
    />
  );
}
