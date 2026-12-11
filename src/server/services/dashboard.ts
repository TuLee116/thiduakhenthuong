import { periodScope } from "@/lib/demo";
import { myKpiSheetTasks } from "@/server/services/site-kpi-sheets";
import { myEssayTasks } from "./essay";
import { myBchTasks } from "@/server/services/bch-kpi-sheets";
import { cache } from "react";
import Decimal from "decimal.js";
import { EvalKind, EvalStatus, PeriodStatus, Role, StepStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { deptScope, type Actor } from "@/lib/auth";
import { reportScope } from "./reports";
import { myEvaluations, queue } from "./evaluations";
import { myVotes } from "./votes";

const STATUSES: EvalStatus[] = ["DRAFT", "RETURNED", "IN_REVIEW", "PENDING_FINAL", "FINALIZED"];

const dueDays = (d: Date, now: number) => Math.ceil((d.getTime() - now) / 86_400_000);
/** "còn 5 ngày" / "hạn hôm nay" / "quá hạn 2 ngày" */
export function dueText(d: Date, now = Date.now()) {
  const n = dueDays(d, now);
  return n < 0 ? `quá hạn ${-n} ngày` : n === 0 ? "hạn nộp hôm nay" : `còn ${n} ngày`;
}

/** Việc đang chờ người dùng (dùng cho chuông thông báo, số đếm trên menu, "Việc của tôi") */
export const myTasks = cache(async (actor: Actor) => {
  const has = (r: Role) => actor.roles.has(r);
  const [review, final, dept, votes, mine, kpi, bch, essay] = await Promise.all([
    has(Role.MANAGER) ? queue(actor, "review") : Promise.resolve([]),
    has(Role.FINALIZER) ? queue(actor, "final") : Promise.resolve([]),
    has(Role.FUNCTIONAL_BOARD) ? queue(actor, "dept") : Promise.resolve([]),
    myVotes(actor),
    myEvaluations(actor),
    myKpiSheetTasks(actor),
    myBchTasks(actor),
    myEssayTasks(actor),
  ]);
  const deptOpen = dept.filter((d) => d.status === "DRAFT" || d.status === "RETURNED");
  const now = Date.now();
  const selfOpen = mine.filter((e) => (e.status === "DRAFT" || e.status === "RETURNED") && e.period.status === PeriodStatus.OPEN);
  const items = [
    ...selfOpen.map((e) => ({
      key: `self-${e.id}`, href: `/ho-so/${e.id}`,
      title: e.status === "RETURNED" ? "Hồ sơ của bạn bị trả bổ sung" : "Hoàn thành tự đánh giá",
      sub: `${e.period.name} · ${dueText(e.period.submitDeadline, now)}`,
      // Bị trả, quá hạn hoặc còn ≤ 3 ngày → tô cảnh báo
      tone: e.status === "RETURNED" || dueDays(e.period.submitDeadline, now) <= 3 ? "warn" as const : "info" as const,
    })),
    ...(review.length ? [{ key: "review", href: "/danh-gia-nhan-su", title: `${review.length} hồ sơ chờ bạn duyệt`, sub: "Đánh giá nhân sự", tone: "info" as const }] : []),
    ...(final.length ? [{ key: "final", href: "/cho-chot", title: `${final.length} hồ sơ/phiếu chờ bạn chốt`, sub: "Hồ sơ chờ chốt", tone: "info" as const }] : []),
    ...(deptOpen.length ? [{ key: "dept", href: "/danh-gia-phong-ban", title: `${deptOpen.length} phiếu phòng ban cần chấm`, sub: "Đánh giá phòng ban", tone: "info" as const }] : []),
    ...kpi.map((k) => ({ key: `kpi-${k.id}`, href: `/kpi-cum/${k.id}`, title: k.status === "IN_REVIEW" ? "Kiểm tra phiếu KPI cụm" : k.status === "PENDING_FINAL" ? "Chốt phiếu KPI cụm" : k.status === "RETURNED" ? "Phiếu KPI cụm bị trả lại" : "Nhập phiếu KPI cụm", sub: k.name, tone: k.status === "RETURNED" ? "warn" as const : "info" as const })),
    ...bch.map((k) => ({ key: `bch-${k.id}`, href: `/kpi-bch/${k.id}`, title: k.status === "IN_REVIEW" ? "Duyệt phiếu KPI cá nhân theo chức danh" : k.status === "RETURNED" ? "Phiếu KPI chức danh bị trả lại" : "Chấm phiếu KPI cá nhân theo chức danh", sub: `${k.name} · ${k.title}`, tone: k.status === "RETURNED" ? "warn" as const : "info" as const })),
    ...essay.map((k) => ({ key: `essay-${k.id}`, href: `/phieu-tu-luan/${k.id}`, title: k.status === "IN_REVIEW" ? "Duyệt phiếu tự luận văn phòng" : k.status === "PENDING_FINAL" ? "Xác nhận phiếu tự luận văn phòng" : k.status === "RETURNED" ? "Phiếu tự luận bị trả lại" : `Điền phiếu tự luận ${k.unit ? "tập thể" : "cá nhân"}`, sub: k.name, tone: k.status === "RETURNED" ? "warn" as const : "info" as const })),
    ...votes.filter((v) => !v.submittedAt).map((v) => ({ key: `vote-${v.id}`, href: `/danhgia/vp/binh-chon/${v.id}`, title: "Bình chọn phòng/ban/khối chưa gửi", sub: v.name, tone: "info" as const })),
  ];
  return { kpi: kpi.length, bch: bch.length, essay: essay.length, review: review.length, final: final.length, dept: deptOpen.length, votes: votes.filter((v) => !v.submittedAt).length, self: selfOpen.length, items };
});

export type Counts = Record<EvalStatus, number> & { total: number };
const zero = (): Counts => ({ ...(Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<EvalStatus, number>), total: 0 });

/** Số liệu trang Tổng quan — tự giới hạn theo quyền xem (giống trang Báo cáo) */
export async function dashboard(actor: Actor) {
  const period =
    (await prisma.period.findFirst({ where: { status: PeriodStatus.OPEN, ...periodScope(actor) }, orderBy: { startDate: "desc" } })) ??
    (await prisma.period.findFirst({ where: { status: { in: [PeriodStatus.CLOSED, PeriodStatus.PUBLISHED] }, ...periodScope(actor) }, orderBy: { startDate: "desc" } }));
  const tasks = await myTasks(actor);
  if (!period) return { period: null, tasks } as const;

  const sc = reportScope(actor);
  const scope = deptScope(actor, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER);
  const where: Prisma.EvaluationWhereInput = { AND: [sc.progressOnlyAll ? {} : sc.where, { periodId: period.id }] };
  const scopeLabel = scope === "ALL" ? "Toàn công ty" : sc.progressOnlyAll ? "Toàn công ty · chỉ tiến độ" : scope.size ? "Các phòng ban bạn phụ trách" : "Hồ sơ của bạn và hồ sơ bạn xử lý";

  // Ai được xem điểm/xếp hạng: phạm vi BĐH / Xem báo cáo / HĐQT (giống quy tắc báo cáo)
  const scoreWhere: Prisma.EvaluationWhereInput | null =
    scope === "ALL" ? { periodId: period.id } : scope.size ? { periodId: period.id, snapDepartmentId: { in: [...scope] } } : null;

  const [byKind, byBlock, blocks] = await Promise.all([
    prisma.evaluation.groupBy({ by: ["kind", "status"], where, _count: true }),
    prisma.evaluation.groupBy({ by: ["snapBlockId", "status"], where: { AND: [where, { kind: EvalKind.INDIVIDUAL }] }, _count: true }),
    prisma.block.findMany({ select: { id: true, name: true } }),
  ]);
  const ind = zero(), dep = zero();
  byKind.forEach((x) => { const c = x.kind === EvalKind.INDIVIDUAL ? ind : dep; c[x.status] += x._count; c.total += x._count; });
  const bn = new Map(blocks.map((b) => [b.id, b.name]));
  const blockMap = new Map<string, Counts & { name: string; id: string }>();
  byBlock.forEach((x) => {
    if (!blockMap.has(x.snapBlockId)) blockMap.set(x.snapBlockId, { ...zero(), id: x.snapBlockId, name: bn.get(x.snapBlockId) ?? "—" });
    const c = blockMap.get(x.snapBlockId)!; c[x.status] += x._count; c.total += x._count;
  });
  const byBlockRows = [...blockMap.values()].sort((a, b) => b.total - a.total);

  let ranking: null | {
    avgPercent: string | null;
    departments: { id: string; name: string; block: string; avg: string; n: number; rank: number }[];
    people: { id: string; name: string; department: string; percent: string; classification: string | null; rank: number }[];
    deptCount: number;
    /** Số người cùng điểm với người thứ 10 nhưng không nằm trong top 10 (đồng hạng bị cắt) */
    tiedBeyond: number;
  } = null;
  if (scoreWhere) {
    const fin = { AND: [scoreWhere, { kind: EvalKind.INDIVIDUAL, status: EvalStatus.FINALIZED, finalPercent: { not: null } }] };
    const [overall, perDept, top, depts] = await Promise.all([
      prisma.evaluation.aggregate({ where: fin, _avg: { finalPercent: true } }),
      prisma.evaluation.groupBy({ by: ["snapDepartmentId"], where: fin, _avg: { finalPercent: true }, _count: true }),
      prisma.evaluation.findMany({ where: fin, orderBy: [{ finalPercent: "desc" }, { finalizedAt: "asc" }], take: 10, select: { id: true, snapshot: true, finalPercent: true, classification: true } }),
      prisma.department.findMany({ select: { id: true, name: true, block: { select: { name: true } } } }),
    ]);
    const dn = new Map(depts.map((d) => [d.id, d]));
    const fmt = (v: Prisma.Decimal | null) => (v === null ? null : new Decimal(v.toString()).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1));
    // Xếp hạng cạnh tranh: bằng điểm → đồng hạng (1, 2, 2, 4)
    const rankOf = <T,>(rows: T[], val: (r: T) => string) => rows.map((r, i) => ({ r, rank: i > 0 && val(rows[i - 1]) === val(r) ? -1 : i + 1 })).map((x, i, a) => ({ ...x.r, rank: x.rank === -1 ? a.slice(0, i).reverse().find((y) => y.rank !== -1)!.rank : x.rank }));
    const deptRows = perDept
      .filter((d) => d._avg.finalPercent !== null)
      .map((d) => ({ id: d.snapDepartmentId, name: dn.get(d.snapDepartmentId)?.name ?? "—", block: dn.get(d.snapDepartmentId)?.block.name ?? "", avg: fmt(d._avg.finalPercent)!, n: d._count }))
      .sort((a, b) => Number(b.avg) - Number(a.avg) || b.n - a.n);
    const people = top.map((t) => { const s = t.snapshot as Record<string, string>; return { id: t.id, name: s.fullName, department: s.department, percent: fmt(t.finalPercent)!, classification: t.classification }; });
    const last = top[top.length - 1];
    const tiedTotal = last?.finalPercent != null && top.length === 10 ? await prisma.evaluation.count({ where: { AND: [fin, { finalPercent: last.finalPercent }] } }) : 0;
    const tiedShown = last ? top.filter((t) => t.finalPercent?.equals(last.finalPercent!)).length : 0;
    ranking = {
      avgPercent: fmt(overall._avg.finalPercent),
      departments: rankOf(deptRows, (r) => r.avg).slice(0, 10),
      people: rankOf(people, (r) => r.percent),
      deptCount: deptRows.length,
      tiedBeyond: Math.max(0, tiedTotal - tiedShown),
    };
  }

  // Hoạt động gần đây: các bước duyệt/chốt trên hồ sơ của tôi hoặc hồ sơ tôi xử lý
  const steps = await prisma.evaluationStep.findMany({
    where: {
      actedAt: { not: null },
      evaluation: { periodId: period.id, OR: [{ subjectUserId: actor.id }, { steps: { some: { approverId: actor.id } } }] },
    },
    orderBy: { actedAt: "desc" },
    take: 6,
    select: { actedAt: true, status: true, isFinal: true, level: true, approver: { select: { fullName: true } }, evaluation: { select: { id: true, snapshot: true } } },
  });
  const activity = steps.map((s) => ({
    at: s.actedAt!, who: s.approver.fullName,
    what: s.status === StepStatus.RETURNED ? "trả bổ sung" : s.isFinal ? "đã chốt" : s.level === 0 ? "đã chấm" : "đã xác nhận",
    target: (s.evaluation.snapshot as Record<string, string>).fullName, href: `/ho-so/${s.evaluation.id}`,
    tone: s.status === StepStatus.RETURNED ? "warn" : s.isFinal ? "good" : "info",
  }));

  const daysLeft = Math.ceil((period.submitDeadline.getTime() - Date.now()) / 86400000);
  return { period: { id: period.id, name: period.name, status: period.status, submitDeadline: period.submitDeadline, daysLeft }, scopeLabel, ind, dep, byBlock: byBlockRows, ranking, activity, tasks, progressOnly: sc.progressOnlyAll && scope !== "ALL" } as const;
}
