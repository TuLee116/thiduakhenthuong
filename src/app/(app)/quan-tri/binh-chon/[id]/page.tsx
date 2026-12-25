import { isSimPeriod } from "@/lib/demo";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { campaignTargets, participation, SITE_EXEC } from "@/server/services/votes";
import VoteConfigForm from "./form";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await prisma.voteCampaign.findUnique({ where: { id }, include: { period: { select: { name: true, isDemo: true, code: true } } } });
  if (!c) notFound();
  const [depts, blocks, accounts, part, targets] = await Promise.all([
    prisma.department.findMany({ where: { active: true, isDirect: false, isDemo: isSimPeriod(c.period) }, include: { block: true }, orderBy: [{ block: { name: "asc" } }, { name: "asc" }] }),
    prisma.block.findMany({ where: { active: true, isDemo: isSimPeriod(c.period) }, orderBy: { name: "asc" } }),
    // Người bình chọn: Ban Điều hành (cấp bậc) thuộc công trình
    prisma.user.findMany({ where: SITE_EXEC(isSimPeriod(c.period)), select: { id: true, fullName: true, email: true, titleText: true, grade: { select: { code: true } }, position: { select: { name: true } }, department: { select: { name: true } }, site: { select: { name: true } } }, orderBy: { fullName: "asc" } }),
    participation(id),
    campaignTargets(c),
  ]);
  return (
    <VoteConfigForm
      campaign={JSON.parse(JSON.stringify({ ...c, scoreMin: c.scoreMin.toString(), scoreMax: c.scoreMax.toString() }))}
      depts={depts.map((d) => ({ id: d.id, label: `${d.name} (${d.block.name})`, n: 0 }))}
      blocks={blocks.map((b) => ({ id: b.id, label: b.name, n: 0 }))}
      accounts={accounts.map((u) => ({ id: u.id, label: `${u.fullName} — ${u.titleText || u.position.name} (${u.grade.code}) · ${u.site?.name ?? u.department.name}${u.email ? "" : " · chưa có email"}`, n: 0 }))}
      participation={JSON.parse(JSON.stringify(part))}
      targetCount={targets.length}
    />
  );
}
