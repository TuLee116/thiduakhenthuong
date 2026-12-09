import { isSimPeriod, periodScope } from "@/lib/demo";
import { EvalKind, EvalStatus, LocationType, PeriodStatus, VoteStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/auth";
import { assertCanOpen, POLICY_KEYS } from "./access";
import { voteResults, voterWhere } from "./votes";

const STATUSES = Object.values(EvalStatus);
type Counts = Record<EvalStatus, number> & { total: number; donePct: number };

const emptyCounts = (): Counts => ({ ...(Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<EvalStatus, number>), total: 0, donePct: 0 });
function add(c: Counts, s: EvalStatus, n: number) {
  c[s] += n;
  c.total += n;
  c.donePct = c.total ? Math.round((c.FINALIZED / c.total) * 1000) / 10 : 0;
}

/**
 * Màn hình tổng hệ thống (/bks) — chỉ đọc, toàn công ty, số liệu tổng hợp (không có điểm từng cá nhân).
 * Chỉ mở cho cấp bậc/chức vụ được phân quyền (AccessPolicy "BKS").
 */
export async function bksOverview(actor: Actor, periodId?: string) {
  await assertCanOpen(actor, POLICY_KEYS.BKS);
  const periods = await prisma.period.findMany({
    // Đợt đã mở, hoặc đợt (kể cả đang cấu hình) đã có cuộc bình chọn
    where: { OR: [{ status: { not: PeriodStatus.DRAFT } }, { voteCampaign: { isNot: null } }], ...periodScope(actor) },
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, status: true, startDate: true, endDate: true, submitDeadline: true, isDemo: true, code: true },
  });
  const period = periods.find((p) => p.id === periodId) ?? periods[0] ?? null;
  const [usersActive, usersChanged] = await Promise.all([
    prisma.user.count({ where: { active: true, isDemo: !!actor.isDemo } }),
    prisma.user.count({ where: { active: true, isTempPassword: false, isDemo: !!actor.isDemo } }),
  ]);
  if (!period) return { periods, period: null, users: { active: usersActive, changed: usersChanged } } as const;

  const where = { periodId: period.id };
  const [byKind, byLoc, byBlock, byClass, locs, blocks, campaign] = await Promise.all([
    prisma.evaluation.groupBy({ by: ["kind", "status"], where, _count: true }),
    prisma.evaluation.groupBy({ by: ["snapLocationId", "status"], where: { ...where, kind: EvalKind.INDIVIDUAL }, _count: true }),
    prisma.evaluation.groupBy({ by: ["snapBlockId", "kind", "status"], where, _count: true }),
    prisma.evaluation.groupBy({ by: ["kind", "classification"], where: { ...where, status: EvalStatus.FINALIZED }, _count: true }),
    prisma.location.findMany({ select: { id: true, name: true, type: true } }),
    prisma.block.findMany({ select: { id: true, name: true } }),
    prisma.voteCampaign.findUnique({ where: { periodId: period.id } }),
  ]);

  const individual = emptyCounts();
  const department = emptyCounts();
  byKind.forEach((x) => add(x.kind === EvalKind.INDIVIDUAL ? individual : department, x.status, x._count));

  // Văn phòng vs Công trình, và từng nơi bố trí
  const locMap = new Map(locs.map((l) => [l.id, l]));
  const office = emptyCounts();
  const cluster = emptyCounts();
  const perLoc = new Map<string, { id: string; name: string; type: LocationType | null; counts: Counts }>();
  for (const x of byLoc) {
    const l = x.snapLocationId ? locMap.get(x.snapLocationId) : undefined;
    if (l?.type === LocationType.CLUSTER) add(cluster, x.status, x._count);
    else add(office, x.status, x._count);
    const k = l?.id ?? "-";
    if (!perLoc.has(k)) perLoc.set(k, { id: k, name: l?.name ?? "(Chưa xác định)", type: l?.type ?? null, counts: emptyCounts() });
    add(perLoc.get(k)!.counts, x.status, x._count);
  }

  const blockName = new Map(blocks.map((b) => [b.id, b.name]));
  const perBlock = new Map<string, { id: string; name: string; individual: Counts; department: Counts }>();
  for (const x of byBlock) {
    if (!perBlock.has(x.snapBlockId)) perBlock.set(x.snapBlockId, { id: x.snapBlockId, name: blockName.get(x.snapBlockId) ?? "—", individual: emptyCounts(), department: emptyCounts() });
    const b = perBlock.get(x.snapBlockId)!;
    add(x.kind === EvalKind.INDIVIDUAL ? b.individual : b.department, x.status, x._count);
  }

  const classification = (kind: EvalKind) =>
    byClass.filter((x) => x.kind === kind).map((x) => ({ label: x.classification ?? "(Chưa xếp loại)", count: x._count })).sort((a, b) => b.count - a.count);

  let vote = null;
  if (campaign) {
    const [eligible, voted] = await Promise.all([
      prisma.user.count({ where: voterWhere(campaign, isSimPeriod(period)) }),
      prisma.voteBallot.count({ where: { campaignId: campaign.id } }),
    ]);
    vote = {
      id: campaign.id, name: campaign.name, status: campaign.status, openedAt: campaign.openedAt, closedAt: campaign.closedAt,
      eligible, voted,
      results: campaign.status === VoteStatus.CLOSED ? await voteResults(actor, campaign.id) : null,
    };
  }

  return {
    periods,
    period,
    users: { active: usersActive, changed: usersChanged },
    individual,
    department,
    office,
    cluster,
    locations: [...perLoc.values()].sort((a, b) => (a.type ?? "").localeCompare(b.type ?? "") || a.name.localeCompare(b.name, "vi")),
    blocks: [...perBlock.values()].sort((a, b) => a.name.localeCompare(b.name, "vi")),
    classIndividual: classification(EvalKind.INDIVIDUAL),
    classDepartment: classification(EvalKind.DEPARTMENT),
    vote,
  } as const;
}
