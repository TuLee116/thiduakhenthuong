import { isSimPeriod } from "@/lib/demo";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { campaignTargets, participation, VOTER_ACCOUNT } from "@/server/services/votes";
import VoteConfigForm from "./form";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await prisma.voteCampaign.findUnique({ where: { id }, include: { period: { select: { name: true, isDemo: true, code: true } } } });
  if (!c) notFound();
  const [depts, blocks, accounts, part, targets] = await Promise.all([
    prisma.department.findMany({ where: { active: true, isDirect: false, isDemo: isSimPeriod(c.period) }, include: { block: true }, orderBy: [{ block: { name: "asc" } }, { name: "asc" }] }),
    prisma.block.findMany({ where: { active: true, isDemo: isSimPeriod(c.period) }, orderBy: { name: "asc" } }),
    // Người bình chọn: chỉ Ban điều hành thuộc công trình (có cụm, công trình làm việc hoặc nơi làm việc là Khu vực/Cụm)
    prisma.user.findMany({ where: { AND: [VOTER_ACCOUNT(isSimPeriod(c.period)), { OR: [{ siteId: { not: null } }, { projects: { some: {} } }, { location: { type: "CLUSTER" } }] }] }, select: { id: true, fullName: true, titleText: true, position: { select: { name: true } }, department: { select: { name: true } }, site: { select: { name: true } } }, orderBy: { fullName: "asc" } }),
    participation(id),
    campaignTargets(c),
  ]);
  return (
    <VoteConfigForm
      campaign={JSON.parse(JSON.stringify({ ...c, scoreMin: c.scoreMin.toString(), scoreMax: c.scoreMax.toString() }))}
      depts={depts.map((d) => ({ id: d.id, label: `${d.name} (${d.block.name})`, n: 0 }))}
      blocks={blocks.map((b) => ({ id: b.id, label: b.name, n: 0 }))}
      accounts={accounts.map((u) => ({ id: u.id, label: `${u.fullName} — ${u.titleText || u.position.name} · ${u.site?.name ?? u.department.name}`, n: 0 }))}
      participation={JSON.parse(JSON.stringify(part))}
      targetCount={targets.length}
    />
  );
}
