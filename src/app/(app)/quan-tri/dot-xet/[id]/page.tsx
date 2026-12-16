import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { isSimPeriod } from "@/lib/demo";
import { levelHolders } from "@/lib/levels";
import { listSiteKpiTemplates } from "@/server/services/site-kpi";
import { listBchTemplates, parseBchConfig } from "@/server/services/bch-kpi";
import { listBlockKpiTemplates } from "@/server/services/block-kpi";
import PeriodConfig from "./config";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await prisma.period.findUnique({ where: { id } });
  if (!p) notFound();
  const sim = isSimPeriod(p);
  const where = { periodId: id };
  const [siteTpls, bchTpls, essayTpls, holders, mapped, site, bch, essay, blockTpls, block] = await Promise.all([
    listSiteKpiTemplates(),
    listBchTemplates(),
    prisma.essayTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    levelHolders(sim),
    prisma.position.findMany({ where: { active: true, isDemo: sim, bchTitleNo: { not: null } }, select: { bchTitleNo: true } }),
    prisma.siteKpiSheet.groupBy({ by: ["status"], where: { ...where, site: { clusterKpi: true } }, _count: true }),
    prisma.bchKpiSheet.groupBy({ by: ["status"], where, _count: true }),
    prisma.essaySheet.groupBy({ by: ["status"], where, _count: true }),
    listBlockKpiTemplates(),
    prisma.blockKpiSheet.groupBy({ by: ["status"], where, _count: true }),
  ]);
  const mappedNos = new Set(mapped.map((x) => x.bchTitleNo));
  const counts: Record<string, number> = {};
  for (const r of [...site, ...bch, ...essay, ...block]) counts[r.status] = (counts[r.status] ?? 0) + r._count;
  const sum = (rows: { _count: number }[]) => rows.reduce((a, r) => a + r._count, 0);
  const { id: pid, code, name, status, version, isDemo, startDate, endDate, submitDeadline, paused, pausedAt, pausedReason } = p;
  return (
    <PeriodConfig
      period={JSON.parse(JSON.stringify({ id: pid, code, name, status, version, isDemo, startDate, endDate, submitDeadline, paused, pausedAt, pausedReason }))}
      counts={counts}
      content={{ bch: p.bchKpiTemplateId, site: p.siteKpiTemplateId, essayInd: p.essayIndividualTemplateId, essayUnit: p.essayUnitTemplateId, block: p.blockKpiTemplateId, plans: (p.blockKpiPlans ?? {}) as Record<string, number> }}
      templates={{
        bch: bchTpls.map((t) => ({ id: t.id, label: `${t.name} (${t.code})`, unmapped: parseBchConfig(t.config).titles.filter((x) => !mappedNos.has(x.no)).length })),
        site: siteTpls.map((t) => ({ id: t.id, label: `${t.name} (${t.code})` })),
        essayInd: essayTpls.filter((t) => t.kind === "INDIVIDUAL").map((t) => ({ id: t.id, label: `${t.name} (${t.code})` })),
        essayUnit: essayTpls.filter((t) => t.kind === "UNIT").map((t) => ({ id: t.id, label: `${t.name} (${t.code})` })),
        block: blockTpls.map((t) => ({ id: t.id, label: `${t.name} (${t.code})`, plans: t.plans })),
      }}
      holders={holders}
      sheets={{ site: sum(site), bch: sum(bch), essay: sum(essay), block: sum(block) }}
    />
  );
}
