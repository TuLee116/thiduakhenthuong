import { sortByGrade } from "@/lib/text";
import { isSimPeriod } from "@/lib/demo";
import { deptLabel } from "@/server/services/org";
import { loginId } from "@/lib/email";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PeriodConfig from "./config";
import { listSiteKpiTemplates } from "@/server/services/site-kpi";
import { listBchTemplates, parseBchConfig, suggestTitleNo, userLabels } from "@/server/services/bch-kpi";
import { levelHolders } from "@/lib/levels";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await prisma.period.findUnique({ where: { id }, include: { routeRules: { orderBy: { name: "asc" } }, deptAssignments: true, siteKpiAssignments: true, bchKpiAssignments: true } });
  if (!p) notFound();
  const [versions, depts, locs, sites, positions, counts, templates, sheetCount] = await Promise.all([
    prisma.criteriaVersion.findMany({ where: { status: { not: "DRAFT" }, OR: [{ set: { deletedAt: null } }, { id: { in: [...p.individualVersionIds, ...(p.departmentVersionId ? [p.departmentVersionId] : [])] } }] }, include: { set: true }, orderBy: [{ setId: "asc" }, { version: "desc" }] }),
    prisma.department.findMany({ where: { active: true, isDemo: isSimPeriod(p) }, orderBy: [{ isDirect: "desc" }, { name: "asc" }], include: { block: true } }),
    prisma.location.findMany({ where: { active: true, isDemo: isSimPeriod(p) }, orderBy: { name: "asc" } }),
    prisma.site.findMany({ where: { active: true, isDemo: isSimPeriod(p) }, orderBy: { name: "asc" } }),
    prisma.position.findMany({ where: { active: true, isDemo: isSimPeriod(p) }, include: { defaultGrade: true } }).then(sortByGrade),
    prisma.evaluation.groupBy({ by: ["status"], where: { periodId: id }, _count: true }),
    listSiteKpiTemplates(),
    prisma.siteKpiSheet.count({ where: { periodId: id } }),
  ]);
  const [bchTpls, bchSheetCount, allPositions] = await Promise.all([
    listBchTemplates(), prisma.bchKpiSheet.count({ where: { periodId: id } }),
    prisma.position.findMany({ where: { active: true, isDemo: isSimPeriod(p) }, select: { id: true, code: true, name: true, bchTitleNo: true, defaultGrade: { select: { level: true } } } }).then(sortByGrade),
  ]);
  const bchCfg = bchTpls[0] ? parseBchConfig(bchTpls[0].config) : null;
  const holders = await levelHolders(isSimPeriod(p));
  const essayTpls = await prisma.essayTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } });
  const bchLabels = await userLabels([...p.bchKpiAssignments.flatMap((a) => [a.userId, a.assessorId, a.reviewerId, a.approverId ?? ""]), p.bchReviewerId ?? "", p.bchApproverId ?? ""].filter(Boolean));
  const userIds = new Set<string>();
  p.routeRules.forEach((r) => { r.reviewerIds.forEach((x) => userIds.add(x)); userIds.add(r.finalizerId); if (r.employeeId) userIds.add(r.employeeId); });
  p.deptAssignments.forEach((a) => { userIds.add(a.evaluatorId); userIds.add(a.finalizerId); });
  if (p.deptFinalizerId) userIds.add(p.deptFinalizerId);
  p.siteKpiAssignments.forEach((a) => { userIds.add(a.preparerId); userIds.add(a.checkerId); userIds.add(a.finalizerId); });
  const users = await prisma.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, code: true, email: true, fullName: true } });
  const labels = Object.fromEntries(users.map((u) => [u.id, `${u.fullName} (${u.email ? loginId(u.email) : u.code})`]));
  return (
    <PeriodConfig
      period={JSON.parse(JSON.stringify(p))}
      labels={labels}
      counts={Object.fromEntries(counts.map((c) => [c.status, c._count]))}
      versions={versions.map((v) => ({ id: v.id, label: `${v.set.name} v${v.version}${v.status === "LOCKED" ? " (đã khóa)" : ""}`, kind: v.set.kind }))}
      depts={depts.map((d) => ({ id: d.id, label: deptLabel(d), group: d.block.name }))}
      locs={locs.map((l) => ({ id: l.id, label: l.name }))}
      sites={sites.map((s) => ({ id: s.id, label: s.code ? `${s.code} – ${s.name}` : s.name, parent: s.locationId, group: locs.find((l) => l.id === s.locationId)?.name }))}
      siteKpi={{ templateId: p.siteKpiTemplateId, assignments: p.siteKpiAssignments.map(({ siteId, preparerId, checkerId, finalizerId }) => ({ siteId, preparerId, checkerId, finalizerId })), templates: templates.map((t) => ({ id: t.id, label: t.name })), sheetCount }}
      positions={positions.map((x) => ({ id: x.id, label: `${x.code} – ${x.name}` }))}
      flow={{
        ...holders,
        essay: { individualId: p.essayIndividualTemplateId, unitId: p.essayUnitTemplateId, templates: essayTpls.map((t) => ({ id: t.id, label: `${t.name} (${t.code})`, kind: t.kind })) },
      }}
      bch={{
        templateId: p.bchKpiTemplateId, sheetCount: bchSheetCount, labels: bchLabels, reviewerId: p.bchReviewerId, approverId: p.bchApproverId,
        templates: bchTpls.map((t) => ({ id: t.id, label: t.name, titles: parseBchConfig(t.config).titles.map((x) => ({ no: x.no, name: x.name, section: x.section, assessor: x.assessor })) })),
        assignments: p.bchKpiAssignments.map(({ userId, titleNo, siteId, assessorId, reviewerId, approverId }) => ({ userId, titleNo, siteId, assessorId, reviewerId, approverId })),
        positions: allPositions.map((x) => ({ id: x.id, label: `${x.code} – ${x.name}`, name: x.name, titleNo: x.bchTitleNo, suggest: bchCfg ? suggestTitleNo(bchCfg, x.name) : null })),
        sites: sites.map((s) => ({ id: s.id, label: s.code ? `${s.code} – ${s.name}` : s.name })),
      }}
    />
  );
}
