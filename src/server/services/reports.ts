/**
 * BÁO CÁO ĐỢT (quy trình đại diện đơn vị – 3 cấp), theo PHẠM VI XEM:
 *  - Toàn bộ: quản trị, HĐQT, Cấp 2 – BKS, Cấp 3 – Ban Lãnh đạo, Xem báo cáo.
 *  - Đại diện (Cấp 1): chỉ cụm / Khối-Ban được giao.
 *  Gồm: tiến độ theo cấp, phân loại kết quả, xếp hạng — KPI cụm, KPI cá nhân theo chức danh, phiếu tự luận văn phòng.
 */
import ExcelJS from "exceljs";
import { EvalStatus, PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { forbidden, notFound } from "@/lib/errors";
import { assertExcel, viewAdmin, type Actor } from "@/lib/auth";
import { isLevel2, isLevel3 } from "@/lib/levels";
import { assertSeePeriod, periodScope } from "@/lib/demo";
import { EVAL_STATUS } from "@/lib/labels";
import { viewScope } from "./access";
import { periodSummary } from "./site-kpi-sheets";
import { bchSummary } from "./bch-kpi-sheets";
import { essaySummary } from "./essay";
import { blockSummary } from "./block-kpi-sheets";
import { bchConfigSchema } from "@/server/kpi/bch-kpi";
import { awardName, awardTitles } from "./award-titles";
import { blockVoteTally } from "./votes";
import { BLOCK_KPI_ENABLED } from "@/config/features";
import { rankOf } from "./nominations";

/**
 * Giải Cá nhân Khối Phòng/Ban (không phiếu chấm): danh sách đề xuất từ BTH văn phòng — xếp hạng + ưu tiên Cấp 1, ý kiến BKS / Lãnh đạo.
 * Xem toàn bộ: mọi BTH; Cấp 1: chỉ BTH mình lập (không thấy ý kiến BKS / LĐ).
 */
async function officeNominations(actor: Actor, periodId: string, all: boolean) {
  const lists = await prisma.nominationList.findMany({ where: { periodId, unitType: "BLOCK", ...(all ? {} : { proposerId: actor.id }) }, include: { items: true } });
  if (!lists.length) return null;
  const ids = [...new Set(lists.flatMap((l) => [l.proposerId, ...l.items.map((i) => i.userId)]))];
  const [users, blocks, titles] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, titleText: true, tenureShort: true, position: { select: { name: true } }, grade: { select: { code: true } }, department: { select: { name: true } } } }),
    prisma.block.findMany({ where: { id: { in: lists.map((l) => l.unitId) } }, select: { id: true, name: true } }),
    awardTitles(),
  ]);
  const u = new Map(users.map((x) => [x.id, x]));
  const unitName = new Map(blocks.map((b) => [b.id, b.name]));
  const rows = lists.flatMap((l) => {
    const rk = rankOf(l.items);
    return l.items.map((i) => {
      const p = u.get(i.userId);
      return {
        id: i.id, listId: l.id, listStatus: l.status as "DRAFT" | "SUBMITTED" | "PENDING_FINAL" | "FINALIZED" | "RETURNED", unit: unitName.get(l.unitId) ?? "—", dept: p?.department?.name ?? "", proposer: u.get(l.proposerId)?.fullName ?? "—",
        name: p?.fullName ?? "—", position: p?.titleText || p?.position.name || "", grade: p?.grade.code ?? "", short: !!p?.tenureShort,
        rank: rk.get(i.id) ?? 0, priority: i.priority, awardCode: i.award, award: i.award ? (i.award === "KHAC" && i.awardOther ? i.awardOther : awardName(titles, i.award)) : "",
        review: all ? { note: i.reviewNote, priority: i.reviewPriority, reason: i.reviewReason } : null,
        final: all ? { note: i.finalNote, priority: i.finalPriority, reason: i.finalReason } : null,
      };
    });
  });
  return { rows, lists: lists.length, sent: lists.filter((l) => ["SUBMITTED", "PENDING_FINAL", "FINALIZED"].includes(l.status)).length, finalized: lists.filter((l) => l.status === "FINALIZED").length };
}

/** Điểm tối đa từng nhóm I–IV của mẫu KPI cá nhân (theo chức danh: khoảng nhỏ nhất – lớn nhất) — hiện ở Tổng quan cả khi chưa có phiếu */
async function bchGroupRange(templateId: string | null) {
  if (!templateId) return null;
  const t = await prisma.bchKpiTemplate.findUnique({ where: { id: templateId }, select: { config: true } });
  const c = t ? bchConfigSchema.safeParse(t.config) : null;
  if (!c?.success) return null;
  const out: Record<string, { min: number; max: number }> = {};
  for (const title of c.data.titles) for (const g of title.groups) {
    const w = title.criteria.filter((x) => x.group === g.code).reduce((a, x) => a + x.weight, 0);
    const o = out[g.code];
    out[g.code] = o ? { min: Math.min(o.min, w), max: Math.max(o.max, w) } : { min: w, max: w };
  }
  return out;
}

export const STAGE_KEYS = ["DRAFT", "RETURNED", "IN_REVIEW", "PENDING_FINAL", "FINALIZED"] as const satisfies readonly EvalStatus[];
type Progress = Record<(typeof STAGE_KEYS)[number], number> & { total: number };
const progressOf = (rows: { status: EvalStatus }[]): Progress => {
  const p = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 0, PENDING_FINAL: 0, FINALIZED: 0, total: rows.length };
  rows.forEach((r) => { p[r.status as keyof typeof p]++; });
  return p;
};
const byClass = (rows: { classification: string | null }[]) => {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(r.classification ?? "Chưa xếp loại", (m.get(r.classification ?? "Chưa xếp loại") ?? 0) + 1));
  return [...m.entries()].map(([label, n]) => ({ label, n }));
};

/** Đợt xem được (mới nhất trước) */
export async function reportPeriods(actor: Actor) {
  return prisma.period.findMany({ where: { status: { not: PeriodStatus.DRAFT }, ...periodScope(actor) }, orderBy: { startDate: "desc" }, select: { id: true, code: true, name: true, status: true, startDate: true, submitDeadline: true } });
}

export async function periodReport(actor: Actor, periodId: string) {
  const vs = await viewScope(actor);
  if (!vs.all && !vs.siteIds.length && !vs.blockIds.length && !vs.assigned) throw forbidden("Bạn chưa được giao đơn vị hay CBNV nào để xem báo cáo");
  const period = await prisma.period.findUnique({ where: { id: periodId } });
  if (!period) throw notFound("Đợt xét không tồn tại");
  assertSeePeriod(actor, period);
  const [site, bch, essay, block, officeNom] = await Promise.all([
    period.siteKpiTemplateId && (vs.all || vs.siteIds.length) ? periodSummary(actor, periodId) : Promise.resolve(null),
    period.bchKpiTemplateId && (vs.all || vs.assigned) ? bchSummary(actor, periodId) : Promise.resolve(null),
    period.essayIndividualTemplateId || period.essayUnitTemplateId ? essaySummary(actor, periodId) : Promise.resolve(null),
    BLOCK_KPI_ENABLED && period.blockKpiTemplateId && (vs.all || vs.blockIds.length) ? blockSummary(actor, periodId) : Promise.resolve(null),
    officeNominations(actor, periodId, vs.all),
  ]);
  // Năm 2026: Giải Tập thể Khối Phòng/Ban theo số phiếu bình chọn Xuất sắc / Tốt (chỉ người xem toàn bộ)
  const blockVotes = !BLOCK_KPI_ENABLED && vs.all ? await blockVoteTally(periodId) : null;
  const units = vs.all ? null : {
    sites: await prisma.site.findMany({ where: { id: { in: vs.siteIds } }, select: { code: true, name: true } }),
    blocks: await prisma.block.findMany({ where: { id: { in: vs.blockIds } }, select: { name: true } }),
    assigned: vs.assigned,
  };
  // Cấp 1 (không xem toàn bộ): chỉ tiến trình + điểm mình chấm — không xếp loại, hạng, kết quả xét thi đua, lỗi / ý kiến BKS – LĐ
  const own = !vs.all;
  const hide = <T extends object>(rows: T[]): T[] => (own ? rows.map((x) => ({ ...x, classification: null, rank: 0, overallRank: null, penaltyRank: null, award: null, flag: "", tieNote: null, ...("result" in x ? { result: null, eligible: null, pending: false } : {}) })) : rows);
  const essayInd = hide(essay?.rows.filter((r) => r.subjectType === "USER") ?? []);
  const essayUnit = hide(essay?.rows.filter((r) => r.subjectType === "BLOCK") ?? []);
  const siteRows = hide(site?.rows ?? []);
  const bchRows = hide(bch?.rows ?? []);
  if (block && own) block.rows = hide(block.rows);
  return {
    period, all: vs.all, units, own,
    /** Mở được nội dung phiếu theo lượt (Cấp 2 từ khi Cấp 1 gửi · Cấp 3 từ khi BKS chuyển · xem rộng khi đã chốt) */
    access: { l2: isLevel2(actor), l3: isLevel3(actor), admin: viewAdmin(actor), wide: !!actor.seesAllResults },
    site: site ? { rows: siteRows, progress: progressOf(siteRows), classes: own ? [] : byClass(siteRows), weights: site.config.weights, avgPenaltyRate: site.avgPenaltyRate } : null,
    bch: bch ? { rows: bchRows, totals: bch.totals, progress: progressOf(bchRows), classes: own ? [] : byClass(bchRows), groupRange: await bchGroupRange(period.bchKpiTemplateId) } : null,
    /** KPI tập thể Khối / Phòng / Ban (mẫu 7 Khối) */
    block: block ? { ...block, progress: progressOf(block.rows), classes: own ? [] : byClass(block.rows.map((x) => ({ classification: x.pending ? "Chưa đánh giá" : x.result }))) } : null,
    essayInd: essay ? { rows: essayInd, progress: progressOf(essayInd), classes: own ? [] : byClass(essayInd), sections: essay.sectionMeta.USER } : null,
    /** Giải Cá nhân Khối Phòng/Ban: danh sách đề xuất BTH văn phòng (xếp hạng + ưu tiên) */
    officeNom,
    /** Bình chọn xếp loại Khối (thay KPI Khối năm 2026) */
    blockVotes,
    essayUnit: essay ? { rows: essayUnit, progress: progressOf(essayUnit), classes: own ? [] : byClass(essayUnit), sections: essay.sectionMeta.BLOCK } : null,
  };
}
export type PeriodReport = Awaited<ReturnType<typeof periodReport>>;

/** Xuất Excel báo cáo đợt (đúng phạm vi người xem) */
export async function exportReport(actor: Actor, periodId: string) {
  assertExcel(actor);
  const r = await periodReport(actor, periodId);
  const wb = new ExcelJS.Workbook();
  const head = (ws: ExcelJS.Worksheet) => { ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }]; };
  const st = (s: EvalStatus) => EVAL_STATUS[s].label;
  if (r.site) {
    const ws = wb.addWorksheet("KPI cụm");
    ws.columns = [{ header: "Hạng", key: "rank", width: 7 }, { header: "Mã cụm", key: "code", width: 10 }, { header: "Cụm công trình", key: "name", width: 34 }, { header: "Khu vực", key: "loc", width: 22 }, { header: "Điểm A", key: "a", width: 10 }, { header: "Xếp loại", key: "cls", width: 16 }, { header: "Trạng thái", key: "st", width: 20 }];
    head(ws);
    for (const x of r.site.rows) ws.addRow({ rank: x.a === null ? null : x.overallRank, code: x.snapshot.code, name: x.snapshot.name, loc: x.snapshot.location, a: x.a, cls: x.classification, st: st(x.status) });
  }
  if (r.bch) {
    const ws = wb.addWorksheet("KPI cá nhân theo chức danh");
    ws.columns = [{ header: "Chức danh", key: "title", width: 34 }, { header: "Hạng trong chức danh", key: "rank", width: 10 }, { header: "Họ tên", key: "name", width: 26 }, { header: "Cụm", key: "site", width: 28 }, { header: "Điểm A", key: "a", width: 10 }, { header: "Xếp loại", key: "cls", width: 16 }, { header: "Xét thi đua", key: "award", width: 30 }, { header: "Trạng thái", key: "st", width: 20 }];
    head(ws);
    for (const x of r.bch.rows) ws.addRow({ title: `${x.snapshot.title.no}. ${x.snapshot.title.name}`, rank: x.rank, name: x.snapshot.fullName, site: x.parts.length ? `Kiêm nhiệm: ${x.parts.map((y) => `${y.assessor} ${y.weight}%`).join("; ")}${x.coverage < 99.9 ? " — thiếu phần" : ""}` : x.snapshot.site ? `${x.snapshot.site.code} – ${x.snapshot.site.name}` : "", a: x.a, cls: x.classification, award: x.award?.text ?? "", st: st(x.status) });
  }
  if (r.block) {
    const ws = wb.addWorksheet("KPI Khối - Phòng ban");
    const parts = r.block.parts ?? [];
    ws.columns = [{ header: "Hạng", key: "rank", width: 7 }, { header: "Khối", key: "name", width: 34 }, ...parts.map((p) => ({ header: `TC ${p.no} (/${p.weight})`, key: `p${p.no}`, width: 12 })), { header: "Tổng điểm", key: "total", width: 11 }, { header: "Kết quả", key: "res", width: 26 }, { header: "Trạng thái", key: "st", width: 20 }];
    head(ws);
    for (const x of r.block.rows) ws.addRow({ rank: x.rank || null, name: x.snapshot.name, ...Object.fromEntries(parts.map((p) => [`p${p.no}`, x.parts?.[p.no] ?? null])), total: x.total, res: x.result ?? "", st: st(x.status) });
  }
  if (r.officeNom?.rows.length) {
    const ws = wb.addWorksheet("Đề xuất cá nhân PB");
    const BTH = { DRAFT: "Cấp 1 đang lập", RETURNED: "Bị trả lại", SUBMITTED: "Chờ BKS duyệt", PENDING_FINAL: "Chờ Lãnh đạo chốt", FINALIZED: "Đã chốt" } as const;
    ws.columns = [{ header: "Khối / Phòng ban", key: "unit", width: 30 }, { header: "Xếp hạng", key: "rank", width: 9 }, { header: "Họ tên", key: "name", width: 26 }, { header: "Chức danh", key: "pos", width: 24 }, { header: "Cấp bậc", key: "grade", width: 9 }, { header: "Người đề xuất", key: "by", width: 24 }, { header: "Nội dung khen thưởng", key: "award", width: 30 }, { header: "Ưu tiên", key: "pr", width: 9 }, ...(r.all ? [{ header: "Ý kiến BKS (Cấp 2)", key: "note", width: 16 }, { header: "BKS điều chỉnh ưu tiên", key: "rp", width: 12 }, { header: "Lý do (BKS)", key: "reason", width: 28 }, { header: "Ý kiến Lãnh đạo (Cấp 3)", key: "fnote", width: 16 }, { header: "LĐ điều chỉnh ưu tiên", key: "fp", width: 12 }, { header: "Lý do (LĐ)", key: "freason", width: 28 }] : []), { header: "BTH", key: "st", width: 16 }];
    head(ws);
    for (const x of [...r.officeNom.rows].sort((a, b) => a.unit.localeCompare(b.unit, "vi") || a.rank - b.rank)) ws.addRow({ unit: x.unit, rank: x.rank, name: x.name, pos: x.position, grade: x.grade, by: x.proposer, award: x.award, pr: x.priority, note: x.review?.note ?? "", rp: x.review?.priority ?? null, reason: x.review?.reason ?? "", fnote: x.final?.note ?? "", fp: x.final?.priority ?? null, freason: x.final?.reason ?? "", st: BTH[x.listStatus] });
  }
  for (const [label, part] of [["Tự luận cá nhân VP", r.essayInd], ["Tự luận tập thể PB", r.essayUnit]] as const) {
    if (!part || !part.rows.length) continue;
    const ws = wb.addWorksheet(label);
    ws.columns = [{ header: "Hạng", key: "rank", width: 7 }, { header: "Đối tượng", key: "name", width: 28 }, { header: "Chức vụ", key: "pos", width: 22 }, { header: "Khối/Ban", key: "block", width: 28 }, { header: "Điểm", key: "total", width: 9 }, { header: "Tối đa", key: "max", width: 9 }, { header: "%", key: "pct", width: 8 }, { header: "Xếp loại", key: "cls", width: 16 }, { header: "Trạng thái", key: "st", width: 20 }];
    head(ws);
    for (const x of part.rows) ws.addRow({ rank: x.rank, name: x.snapshot.name, pos: [x.snapshot.position ?? "", x.parts.length ? `Kiêm nhiệm: ${x.parts.map((y) => `${y.assessor} ${y.weight}%`).join("; ")}${x.coverage < 99.9 ? " — thiếu phiếu" : ""}` : ""].filter(Boolean).join(" · "), block: x.snapshot.block, total: x.max ? x.total : null, max: x.max || null, pct: x.percent, cls: x.classification, st: st(x.status) });
  }
  const info = wb.addWorksheet("Thông tin");
  info.addRows([["Đợt xét", r.period.name], ["Mã đợt", r.period.code], ["Phạm vi", r.all ? "Toàn công ty" : [...(r.units?.sites ?? []).map((s) => `${s.code} – ${s.name}`), ...(r.units?.blocks ?? []).map((b) => b.name)].join("; ")], ["Xuất lúc", new Date().toLocaleString("vi-VN")]]);
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), fileName: `bao-cao-${r.period.code}.xlsx` };
}
