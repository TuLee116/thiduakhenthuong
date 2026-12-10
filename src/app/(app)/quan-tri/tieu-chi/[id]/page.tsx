import { sortByGrade } from "@/lib/text";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import CriteriaEditor, { type EditorCriterion } from "./editor";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ set?: string; from?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const sourceId = id === "moi" ? sp.from : id;
  const source = sourceId ? await prisma.criteriaVersion.findUnique({ where: { id: sourceId }, include: { criteria: { orderBy: { order: "asc" } }, set: true } }) : null;
  const setId = id === "moi" ? sp.set : source?.setId;
  if (!setId) notFound();
  const set = await prisma.criteriaSet.findUnique({ where: { id: setId } });
  if (!set) notFound();
  if (id !== "moi" && !source) notFound();
  const [positions, grades] = await Promise.all([prisma.position.findMany({ where: { active: true }, include: { defaultGrade: true } }).then(sortByGrade), prisma.grade.findMany({ where: { active: true }, orderBy: { level: "desc" } })]);
  const criteria: EditorCriterion[] = (source?.criteria ?? []).map((c) => ({
    code: c.code, name: c.name, description: c.description ?? "", evidenceSource: c.evidenceSource ?? "", maxScore: Number(c.maxScore), weight: Number(c.weight),
    method: c.method, params: c.params as Record<string, unknown>, decimals: c.decimals, naPolicy: c.naPolicy, allowNa: c.allowNa, requireEvidence: c.requireEvidence,
  }));
  return (
    <CriteriaEditor
      setId={set.id}
      setName={set.name}
      versionId={id === "moi" ? undefined : id}
      version={id === "moi" ? null : source!.version}
      readOnly={id !== "moi" && source!.status !== "DRAFT"}
      appliesTo={(source?.appliesTo as { positionIds?: string[]; gradeIds?: string[] }) ?? {}}
      note={id === "moi" ? "" : source?.note ?? ""}
      criteria={criteria}
      positions={positions.map((p) => ({ id: p.id, label: `${p.code} – ${p.name}` }))}
      grades={grades.map((g) => ({ id: g.id, label: `${g.code} – ${g.name}` }))}
    />
  );
}
