import { assertSeePeriod, periodScope } from "@/lib/demo";
import ExcelJS from "exceljs";
import { listEssaySheets } from "./essay";
import { listBchSheets } from "./bch-kpi-sheets";
import Decimal from "decimal.js";
import { EvalKind, EvalStatus, Role, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { deptScope, type Actor } from "@/lib/auth";
import { proposeAwards, type AwardRule } from "@/lib/scoring";

export type ReportFilter = {
  periodId: string;
  kind?: EvalKind;
  blockId?: string;
  departmentId?: string;
  locationId?: string;
  siteId?: string;
  status?: EvalStatus;
  /** Xếp loại; "__none" = chưa xếp loại */
  classification?: string;
  search?: string;
};

export const STATUS_LABEL: Record<EvalStatus, string> = {
  DRAFT: "Nháp",
  IN_REVIEW: "Đang duyệt",
  RETURNED: "Trả bổ sung",
  PENDING_FINAL: "Chờ chốt",
  FINALIZED: "Đã chốt",
};

/**
 * Phạm vi dữ liệu báo cáo:
 *  - Mọi người: hồ sơ của mình + hồ sơ mình nằm trong tuyến duyệt/chốt/chấm.
 *  - BĐH chức năng, Xem báo cáo: phòng ban trong phạm vi (hoặc toàn công ty).
 *  - Quản trị, HĐQT, nhân sự có quyền Màn hình tổng (BKS), Xem báo cáo toàn công ty: xem điểm + chi tiết toàn công ty (chỉ xem).
 */
export function reportScope(actor: Actor): { where: Prisma.EvaluationWhereInput; progressOnlyAll: boolean } {
  const s = deptScope(actor, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER);
  if (s === "ALL") return { where: {}, progressOnlyAll: false };
  const or: Prisma.EvaluationWhereInput[] = [{ subjectUserId: actor.id }, { steps: { some: { approverId: actor.id } } }];
  if (s.size) or.push({ snapDepartmentId: { in: [...s] } });
  return { where: { OR: or }, progressOnlyAll: actor.roles.has(Role.ADMIN) };
}

/** Các đơn vị (khối, phòng ban, khu vực, cụm) có hồ sơ trong phạm vi người xem — dùng cho danh sách lọc */
export async function reportUnits(actor: Actor, periodId: string) {
  const sc = reportScope(actor);
  const rows = await prisma.evaluation.findMany({
    where: { AND: [sc.where, { periodId }] },
    distinct: ["snapBlockId", "snapDepartmentId", "snapLocationId", "snapSiteId"],
    select: { snapBlockId: true, snapDepartmentId: true, snapLocationId: true, snapSiteId: true },
  });
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
  return { blocks: uniq(rows.map((r) => r.snapBlockId)), departments: uniq(rows.map((r) => r.snapDepartmentId)), locations: uniq(rows.map((r) => r.snapLocationId)), sites: uniq(rows.map((r) => r.snapSiteId)) };
}

function filterWhere(f: ReportFilter): Prisma.EvaluationWhereInput {
  return {
    periodId: f.periodId,
    ...(f.kind ? { kind: f.kind } : {}),
    ...(f.blockId ? { snapBlockId: f.blockId } : {}),
    ...(f.departmentId ? { snapDepartmentId: f.departmentId } : {}),
    ...(f.locationId ? { snapLocationId: f.locationId } : {}),
    ...(f.siteId ? { snapSiteId: f.siteId } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.classification ? (f.classification === "__none" ? { classification: null } : { classification: f.classification }) : {}),
    ...(f.search
      ? { OR: [{ snapshot: { path: ["code"], string_contains: f.search.toUpperCase() } }, { snapshot: { path: ["fullName"], string_contains: f.search } }] }
      : {}),
  };
}

export async function progress(actor: Actor, f: ReportFilter) {
  const sc = reportScope(actor);
  const where: Prisma.EvaluationWhereInput = { AND: [sc.progressOnlyAll ? {} : sc.where, filterWhere(f), { period: periodScope(actor) }] };
  const [byStatus, byDept] = await Promise.all([
    prisma.evaluation.groupBy({ by: ["kind", "status"], where, _count: true }),
    prisma.evaluation.groupBy({ by: ["snapDepartmentId", "status"], where: { AND: [where, { kind: EvalKind.INDIVIDUAL }] }, _count: true }),
  ]);
  const depts = await prisma.department.findMany({ where: { id: { in: [...new Set(byDept.map((d) => d.snapDepartmentId))] } }, include: { block: true } });
  const table = depts
    .map((d) => {
      const counts = Object.fromEntries(Object.keys(STATUS_LABEL).map((s) => [s, 0])) as Record<EvalStatus, number>;
      byDept.filter((x) => x.snapDepartmentId === d.id).forEach((x) => (counts[x.status] = x._count));
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      return { departmentId: d.id, department: d.name, block: d.block.name, counts, total, donePct: total ? Math.round((counts.FINALIZED / total) * 100) : 0 };
    })
    .sort((a, b) => a.block.localeCompare(b.block, "vi") || a.department.localeCompare(b.department, "vi"));
  return { byStatus: byStatus.map((x) => ({ kind: x.kind, status: x.status, count: x._count })), byDept: table };
}

/**
 * Phân loại kết quả hồ sơ cá nhân ĐÃ CHỐT theo Phòng ban hoặc Cụm công trình (số người mỗi xếp loại).
 * Chỉ trong phạm vi được xem điểm; mỗi ô dẫn tới danh sách người tương ứng ở Báo cáo.
 */
export async function classificationBreakdown(actor: Actor, f: ReportFilter, by: "department" | "site") {
  const scope = deptScope(actor, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER);
  if (scope !== "ALL" && scope.size === 0) return null;
  const period = await prisma.period.findUnique({ where: { id: f.periodId }, select: { gradingRules: true } });
  const key = by === "department" ? "snapDepartmentId" : "snapSiteId";
  const where: Prisma.EvaluationWhereInput = {
    AND: [
      scope === "ALL" ? {} : { snapDepartmentId: { in: [...scope] } },
      filterWhere({ ...f, status: undefined, classification: undefined }),
      { kind: EvalKind.INDIVIDUAL, status: EvalStatus.FINALIZED, period: periodScope(actor) },
      by === "site" ? { snapSiteId: { not: null } } : {},
    ],
  };
  const groups = await prisma.evaluation.groupBy({ by: [key, "classification"], where, _count: true });
  const rules = ((period?.gradingRules ?? []) as { label: string; minPercent: number }[]).slice().sort((a, b) => b.minPercent - a.minPercent);
  const labels = [...rules.map((r) => r.label)];
  for (const g of groups) if (g.classification && !labels.includes(g.classification)) labels.push(g.classification);
  const hasNone = groups.some((g) => !g.classification);
  const ids = [...new Set(groups.map((g) => (g as Record<string, unknown>)[key] as string))];
  const names = by === "department"
    ? new Map((await prisma.department.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, block: { select: { name: true } } } })).map((d) => [d.id, { name: d.name, sub: d.block.name }]))
    : new Map((await prisma.site.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, name: true, location: { select: { name: true } } } })).map((x) => [x.id, { name: `${x.code} · ${x.name}`, sub: x.location?.name ?? "" }]));
  const rows = ids.map((id) => {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const g of groups) if ((g as Record<string, unknown>)[key] === id) { const l = g.classification ?? "__none"; counts[l] = (counts[l] ?? 0) + g._count; total += g._count; }
    return { id, name: names.get(id)?.name ?? "—", sub: names.get(id)?.sub ?? "", counts, total };
  }).sort((a, b) => a.sub.localeCompare(b.sub, "vi") || a.name.localeCompare(b.name, "vi"));
  const totals: Record<string, number> = {};
  rows.forEach((r) => Object.entries(r.counts).forEach(([l, n]) => (totals[l] = (totals[l] ?? 0) + n)));
  return { by, labels: hasNone ? [...labels, "__none"] : labels, rows, totals, total: rows.reduce((a, r) => a + r.total, 0) };
}

type Row = Awaited<ReturnType<typeof queryRows>>[number];

async function queryRows(actor: Actor, f: ReportFilter, page?: { skip: number; take: number }) {
  const sc = reportScope(actor);
  const where: Prisma.EvaluationWhereInput = { AND: [sc.progressOnlyAll ? {} : sc.where, filterWhere(f), { period: periodScope(actor) }] };
  return prisma.evaluation.findMany({
    where,
    include: { steps: { select: { approverId: true } }, period: { select: { awardRules: true } } },
    orderBy: [{ kind: "desc" }, { snapDepartmentId: "asc" }, { createdAt: "asc" }],
    ...(page ?? {}),
  });
}

function rowView(actor: Actor, r: Row) {
  const s = deptScope(actor, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER);
  const scoped = s === "ALL" || s.has(r.snapDepartmentId);
  const approver = r.steps.some((x) => x.approverId === actor.id);
  const subject = r.subjectUserId === actor.id;
  const canSeeScores = scoped || approver || (subject && r.published);
  const snap = r.snapshot as Record<string, string | null>;
  const pct = r.finalPercent ? new Decimal(r.finalPercent.toString()) : null;
  return {
    id: r.id,
    kind: r.kind,
    code: snap.code,
    fullName: snap.fullName,
    block: snap.block,
    department: snap.department,
    location: snap.location ?? null,
    site: snap.site ?? null,
    position: snap.position ?? null,
    status: r.status,
    published: r.published,
    canOpen: scoped || approver || subject,
    selfScore: canSeeScores || subject ? r.selfScore?.toString() ?? null : null,
    finalScore: canSeeScores ? r.finalScore?.toString() ?? null : null,
    finalPercent: canSeeScores ? r.finalPercent?.toString() ?? null : null,
    classification: canSeeScores ? r.classification : null,
    awards: canSeeScores && r.status === EvalStatus.FINALIZED ? proposeAwards(r.kind, pct, r.classification, (r.period.awardRules ?? []) as AwardRule[]) : [],
  };
}

export async function results(actor: Actor, f: ReportFilter, pageNo = 1) {
  const take = 50;
  const sc = reportScope(actor);
  const where: Prisma.EvaluationWhereInput = { AND: [sc.progressOnlyAll ? {} : sc.where, filterWhere(f), { period: periodScope(actor) }] };
  const [total, rows] = await Promise.all([prisma.evaluation.count({ where }), queryRows(actor, f, { skip: (pageNo - 1) * take, take })]);
  return { total, page: pageNo, pages: Math.max(1, Math.ceil(total / take)), rows: rows.map((r) => rowView(actor, r)) };
}

/** Xuất Excel theo phạm vi truy cập */
export async function exportResults(actor: Actor, f: ReportFilter) {
  const period = await prisma.period.findUniqueOrThrow({ where: { id: f.periodId } });
  assertSeePeriod(actor, period);
  const rows = (await queryRows(actor, f)).map((r) => rowView(actor, r));
  const wb = new ExcelJS.Workbook();
  wb.creator = "He thong thi dua khen thuong";
  const head = (ws: ExcelJS.Worksheet) => {
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  const ws = wb.addWorksheet("Kết quả");
  ws.columns = [
    { header: "Loại", key: "kind", width: 12 },
    { header: "Họ tên / Phòng ban", key: "fullName", width: 28 },
    { header: "Khối", key: "block", width: 18 },
    { header: "Phòng ban", key: "department", width: 22 },
    { header: "Văn phòng / Khu vực", key: "location", width: 22 },
    { header: "Cụm công trình", key: "site", width: 20 },
    { header: "Chức danh", key: "position", width: 18 },
    { header: "Trạng thái", key: "status", width: 14 },
    { header: "Điểm tự chấm", key: "selfScore", width: 12 },
    { header: "Điểm chốt", key: "finalScore", width: 12 },
    { header: "% thang điểm", key: "finalPercent", width: 12 },
    { header: "Xếp loại", key: "classification", width: 14 },
    { header: "Đề xuất danh hiệu", key: "awards", width: 30 },
    { header: "Đã công bố", key: "published", width: 10 },
  ];
  head(ws);
  for (const r of rows)
    ws.addRow({
      ...r,
      kind: r.kind === "INDIVIDUAL" ? "Cá nhân" : "Phòng ban",
      status: STATUS_LABEL[r.status],
      selfScore: r.selfScore ? Number(r.selfScore) : null,
      finalScore: r.finalScore ? Number(r.finalScore) : null,
      finalPercent: r.finalPercent ? Number(r.finalPercent) : null,
      awards: r.awards.join("; "),
      published: r.published ? "Có" : "Chưa",
    });
  const ws2 = wb.addWorksheet("Đề xuất khen thưởng");
  ws2.columns = [
    { header: "Danh hiệu", key: "award", width: 30 },
    { header: "Loại", key: "kind", width: 12 },
    { header: "Họ tên / Phòng ban", key: "fullName", width: 28 },
    { header: "Phòng ban", key: "department", width: 22 },
    { header: "% thang điểm", key: "finalPercent", width: 12 },
    { header: "Xếp loại", key: "classification", width: 14 },
  ];
  head(ws2);
  for (const r of rows)
    for (const a of r.awards)
      ws2.addRow({ award: a, kind: r.kind === "INDIVIDUAL" ? "Cá nhân" : "Phòng ban", fullName: r.fullName, department: r.department, finalPercent: r.finalPercent ? Number(r.finalPercent) : null, classification: r.classification });
  // Phiếu KPI cá nhân theo chức danh (thay hồ sơ cá nhân của 33 chức danh) — theo quyền xem phiếu
  const bch = (await listBchSheets(actor, f.periodId)).filter((r) => (!f.status || r.status === f.status) && (!f.search || r.snapshot.fullName.toLowerCase().includes(f.search.toLowerCase())));
  if (bch.length && f.kind !== "DEPARTMENT") {
    const ws3 = wb.addWorksheet("KPI cá nhân theo chức danh");
    ws3.columns = [
      { header: "Họ tên", key: "name", width: 26 }, { header: "Mã", key: "code", width: 12 }, { header: "Chức danh KPI", key: "title", width: 34 },
      { header: "Cụm công trình", key: "site", width: 28 }, { header: "Trạng thái", key: "status", width: 14 }, { header: "Điểm A", key: "a", width: 10 },
      { header: "Xếp loại", key: "cls", width: 14 }, { header: "Chính thức", key: "official", width: 10 },
    ];
    head(ws3);
    for (const r of bch) ws3.addRow({ name: r.snapshot.fullName, code: r.snapshot.code, title: `${r.snapshot.title.no}. ${r.snapshot.title.name}`, site: r.snapshot.site ? `${r.snapshot.site.code} – ${r.snapshot.site.name}` : "", status: STATUS_LABEL[r.status], a: r.a, cls: r.classification, official: r.status === "FINALIZED" ? "Có" : "Tạm tính" });
  }
  // Phiếu tự luận văn phòng (cá nhân & tập thể phòng ban)
  const essays = (await listEssaySheets(actor, f.periodId)).filter((r) => (!f.status || r.status === f.status) && (!f.search || r.snapshot.name.toLowerCase().includes(f.search.toLowerCase())));
  if (essays.length) {
    const ws4 = wb.addWorksheet("Tự luận văn phòng");
    ws4.columns = [
      { header: "Loại", key: "kind", width: 12 }, { header: "Đối tượng", key: "name", width: 28 }, { header: "Chức vụ", key: "pos", width: 22 }, { header: "Khối/Ban", key: "block", width: 28 },
      { header: "Trạng thái", key: "status", width: 14 }, { header: "Điểm", key: "total", width: 10 }, { header: "Tối đa", key: "max", width: 10 }, { header: "%", key: "pct", width: 8 },
      { header: "Xếp loại", key: "cls", width: 14 }, { header: "Chính thức", key: "official", width: 10 },
    ];
    head(ws4);
    for (const r of essays) ws4.addRow({ kind: r.subjectType === "BLOCK" ? "Tập thể" : "Cá nhân", name: r.snapshot.name, pos: r.snapshot.position ?? "", block: r.snapshot.block, status: STATUS_LABEL[r.status], total: r.max ? r.total : null, max: r.max || null, pct: r.percent, cls: r.classification, official: r.official ? "Có" : "Tạm tính" });
  }
  const info = wb.addWorksheet("Thông tin");
  info.addRows([
    ["Đợt xét", period.name],
    ["Xuất lúc", new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })],
    ["Người xuất", actor.fullName],
    ["Số dòng", rows.length],
    ["Ghi chú", period.isDemo ? "DỮ LIỆU MINH HỌA – không dùng cho quyết định khen thưởng" : "Dữ liệu theo phạm vi truy cập của người xuất"],
  ]);
  info.getColumn(1).width = 16;
  info.getColumn(2).width = 60;
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), count: rows.length, fileName: `ket-qua-${period.code}.xlsx` };
}
