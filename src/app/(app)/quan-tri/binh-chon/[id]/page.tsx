import { sortByGrade } from "@/lib/text";
import { isSimPeriod } from "@/lib/demo";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { campaignTargets, participation } from "@/server/services/votes";
import VoteConfigForm from "./form";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await prisma.voteCampaign.findUnique({ where: { id }, include: { period: { select: { name: true, isDemo: true, code: true } } } });
  if (!c) notFound();
  const [depts, blocks, grades, positions, part, targets] = await Promise.all([
    prisma.department.findMany({ where: { active: true, isDirect: false, isDemo: isSimPeriod(c.period) }, include: { block: true }, orderBy: [{ block: { name: "asc" } }, { name: "asc" }] }),
    prisma.block.findMany({ where: { active: true, isDemo: isSimPeriod(c.period) }, orderBy: { name: "asc" } }),
    prisma.grade.findMany({ where: { active: true }, orderBy: [{ level: "desc" }, { code: "asc" }], include: { _count: { select: { users: { where: { active: true, isDemo: isSimPeriod(c.period) } } } } } }),
    prisma.position.findMany({ where: { active: true, isDemo: isSimPeriod(c.period) }, include: { defaultGrade: true, _count: { select: { users: { where: { active: true } } } } } }).then(sortByGrade),
    participation(id),
    campaignTargets(c),
  ]);
  return (
    <VoteConfigForm
      campaign={JSON.parse(JSON.stringify({ ...c, scoreMin: c.scoreMin.toString(), scoreMax: c.scoreMax.toString() }))}
      depts={depts.map((d) => ({ id: d.id, label: `${d.name} (${d.block.name})`, n: 0 }))}
      blocks={blocks.map((b) => ({ id: b.id, label: b.name, n: 0 }))}
      grades={grades.map((g) => ({ id: g.id, label: `${g.code} – ${g.name}`, n: g._count.users }))}
      positions={positions.map((p) => ({ id: p.id, label: `${p.code} – ${p.name}`, n: p._count.users }))}
      participation={JSON.parse(JSON.stringify(part))}
      targetCount={targets.length}
    />
  );
}
