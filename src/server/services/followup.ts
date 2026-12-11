import { periodScope } from "@/lib/demo";
import ExcelJS from "exceljs";
import { EvalKind, EvalStatus, PeriodStatus, StepStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/auth";
import { assertCanOpen, POLICY_KEYS } from "./access";

const DAY = 86_400_000;
const STAGE = ["BCH lập phiếu", "BKS kiểm tra", "BLĐ chốt"];
type Snap = { code?: string; fullName?: string; block?: string; department?: string; location?: string; site?: string | null; position?: string };

/**
 * Đôn đốc theo đợt xét (cùng quyền Màn hình tổng): ai chưa nộp hồ sơ, ai đang giữ hồ sơ chờ duyệt/chốt
 * (và đã chờ bao lâu), phiếu KPI cụm chưa xong đang ở tay ai.
 */
export async function followUp(actor: Actor, periodId?: string) {
  await assertCanOpen(actor, POLICY_KEYS.BKS);
  const periods = await prisma.period.findMany({
    where: { status: { not: PeriodStatus.DRAFT }, ...periodScope(actor) },
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, status: true, submitDeadline: true, openedAt: true },
  });
  const period = periods.find((p) => p.id === periodId) ?? periods[0] ?? null;
  if (!period) return { periods, period: null } as const;
  const now = Date.now();
  const daysLeft = Math.ceil((period.submitDeadline.getTime() - now) / DAY);

  const [evs, steps, sheets] = await Promise.all([
    prisma.evaluation.findMany({
      where: { periodId: period.id, kind: EvalKind.INDIVIDUAL, status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] } },
      select: { id: true, status: true, snapshot: true, returnReason: true, updatedAt: true, subjectUser: { select: { email: true, active: true, lastLoginAt: true } } },
    }),
    prisma.evaluationStep.findMany({
      where: { status: StepStatus.PENDING, evaluation: { periodId: period.id } },
      select: {
        level: true, isFinal: true, approverId: true,
        approver: { select: { fullName: true, email: true, active: true, position: { select: { name: true } }, department: { select: { name: true } } } },
        evaluation: { select: { kind: true, submittedAt: true, steps: { select: { level: true, actedAt: true } } } },
      },
    }),
    prisma.siteKpiSheet.findMany({
      where: { periodId: period.id, status: { not: EvalStatus.FINALIZED } },
      select: {
        id: true, status: true, stage: true, snapshot: true, updatedAt: true, preparerId: true, checkerId: true, finalizerId: true,
      },
    }),
  ]);

  // 1. Chưa nộp hồ sơ (nháp / bị trả bổ sung)
  const notSubmitted = evs
    .map((e) => {
      const s = e.snapshot as Snap;
      return {
        id: e.id, status: e.status, fullName: s.fullName ?? "", code: s.code ?? "", email: e.subjectUser?.email ?? "",
        block: s.block ?? "", department: s.department ?? "", place: s.site ?? s.location ?? "", position: s.position ?? "",
        returnReason: e.returnReason, neverLoggedIn: !e.subjectUser?.lastLoginAt, locked: e.subjectUser?.active === false,
      };
    })
    .sort((a, b) => a.block.localeCompare(b.block, "vi") || a.department.localeCompare(b.department, "vi") || a.fullName.localeCompare(b.fullName, "vi"));

  // 2. Tồn đọng theo người duyệt / chốt — "chờ từ" = lúc cấp trước xử lý xong (cấp 1: lúc nộp; phiếu phòng ban: lúc mở đợt)
  const opened = period.openedAt?.getTime() ?? now;
  const byApprover = new Map<string, { approverId: string; fullName: string; email: string; position: string; department: string; locked: boolean; review: number; final: number; dept: number; oldestDays: number }>();
  for (const st of steps) {
    const prev = st.evaluation.steps.find((x) => x.level === st.level - 1)?.actedAt;
    const since = (st.level > 1 && prev ? prev : st.evaluation.submittedAt)?.getTime() ?? opened;
    const days = Math.max(0, Math.floor((now - since) / DAY));
    const row = byApprover.get(st.approverId) ?? {
      approverId: st.approverId, fullName: st.approver.fullName, email: st.approver.email ?? "", position: st.approver.position.name,
      department: st.approver.department.name, locked: !st.approver.active, review: 0, final: 0, dept: 0, oldestDays: 0,
    };
    if (st.evaluation.kind === EvalKind.DEPARTMENT && st.level === 0) row.dept++;
    else if (st.isFinal) row.final++;
    else row.review++;
    row.oldestDays = Math.max(row.oldestDays, days);
    byApprover.set(st.approverId, row);
  }
  const backlog = [...byApprover.values()].sort((a, b) => b.oldestDays - a.oldestDays || b.review + b.final + b.dept - (a.review + a.final + a.dept));

  // 3. Phiếu KPI cụm chưa chốt — đang ở bước nào, ai giữ
  const holderIds = [...new Set(sheets.map((s) => [s.preparerId, s.checkerId, s.finalizerId][s.stage]).filter((x): x is string => !!x))];
  const holders = new Map((await prisma.user.findMany({ where: { id: { in: holderIds } }, select: { id: true, fullName: true, email: true } })).map((u) => [u.id, u]));
  const kpi = sheets.map((s) => {
    const snap = s.snapshot as { code?: string; name?: string; location?: string };
    const hid = [s.preparerId, s.checkerId, s.finalizerId][s.stage];
    const holder = hid ? holders.get(hid) ?? null : null;
    return {
      id: s.id, code: snap.code ?? "", name: snap.name ?? "", location: snap.location ?? "", status: s.status, step: STAGE[s.stage] ?? "",
      holder: holder?.fullName ?? "(chưa phân công)", holderEmail: holder?.email ?? "", idleDays: Math.max(0, Math.floor((now - s.updatedAt.getTime()) / DAY)),
    };
  });

  // 4. Phiếu KPI cá nhân theo chức danh chưa duyệt — cấp 1 đang giữ (nháp/bị trả) hoặc BKS đang duyệt
  const bchSheets = await prisma.bchKpiSheet.findMany({
    where: { periodId: period.id, status: { not: EvalStatus.FINALIZED } },
    select: { id: true, status: true, snapshot: true, updatedAt: true, assessorId: true, reviewerId: true },
    orderBy: { updatedAt: "asc" },
  });
  const bchHolderIds = [...new Set(bchSheets.map((s) => (s.status === EvalStatus.IN_REVIEW ? s.reviewerId : s.assessorId)))];
  const bchHolders = new Map((await prisma.user.findMany({ where: { id: { in: bchHolderIds } }, select: { id: true, fullName: true, email: true } })).map((u) => [u.id, u]));
  const bch = bchSheets.map((s) => {
    const snap = s.snapshot as { fullName?: string; code?: string; title?: { no: number; name: string }; site?: { code: string; name: string } | null };
    const h = bchHolders.get(s.status === EvalStatus.IN_REVIEW ? s.reviewerId : s.assessorId);
    return {
      id: s.id, fullName: snap.fullName ?? "", code: snap.code ?? "", title: snap.title ? `${snap.title.no}. ${snap.title.name}` : "", site: snap.site?.code ?? "", status: s.status,
      step: s.status === EvalStatus.IN_REVIEW ? "BKS duyệt" : "Cấp 1 chấm", holder: h?.fullName ?? "(chưa phân công)", holderEmail: h?.email ?? "",
      idleDays: Math.max(0, Math.floor((now - s.updatedAt.getTime()) / DAY)),
    };
  });

  return {
    periods, period: { ...period, daysLeft },
    notSubmitted, backlog, kpi, bch,
    totals: {
      notSubmitted: notSubmitted.length, returned: notSubmitted.filter((x) => x.status === EvalStatus.RETURNED).length,
      neverLoggedIn: notSubmitted.filter((x) => x.neverLoggedIn).length,
      pendingSteps: steps.length, approvers: backlog.length, overdue7: backlog.filter((x) => x.oldestDays >= 7).length, kpi: kpi.length, bch: bch.length,
    },
  } as const;
}

/** Xuất Excel danh sách đôn đốc (3 trang) */
export async function exportFollowUp(actor: Actor, periodId?: string) {
  const d = await followUp(actor, periodId);
  const wb = new ExcelJS.Workbook();
  const sheet = (name: string, cols: { header: string; key: string; width: number }[], rows: Record<string, unknown>[]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols;
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE8F7" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    rows.forEach((r) => ws.addRow(r));
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  };
  if (!d.period) {
    sheet("Đôn đốc", [{ header: "Chưa có đợt xét nào được mở", key: "x", width: 40 }], []);
  } else {
    sheet("1. Chưa nộp hồ sơ", [
      { header: "STT", key: "stt", width: 6 }, { header: "Họ và tên", key: "fullName", width: 26 }, { header: "ID đăng nhập", key: "email", width: 30 },
      { header: "Khối/Ban", key: "block", width: 22 }, { header: "Phòng ban", key: "department", width: 26 }, { header: "Nơi làm việc", key: "place", width: 24 },
      { header: "Chức vụ", key: "position", width: 20 }, { header: "Tình trạng", key: "state", width: 18 }, { header: "Ghi chú", key: "note", width: 40 },
    ], d.notSubmitted.map((x, i) => ({
      ...x, stt: i + 1, state: x.status === "RETURNED" ? "Bị trả bổ sung" : "Chưa nộp",
      note: [x.neverLoggedIn && "Chưa đăng nhập lần nào", x.locked && "Tài khoản đang khóa", x.returnReason && `Lý do trả: ${x.returnReason}`].filter(Boolean).join("; "),
    })));
    sheet("2. Tồn đọng duyệt-chốt", [
      { header: "STT", key: "stt", width: 6 }, { header: "Người duyệt/chốt", key: "fullName", width: 26 }, { header: "ID đăng nhập", key: "email", width: 30 },
      { header: "Chức vụ", key: "position", width: 22 }, { header: "Phòng ban", key: "department", width: 26 }, { header: "Chờ duyệt", key: "review", width: 11 },
      { header: "Chờ chốt", key: "final", width: 10 }, { header: "Phiếu phòng ban", key: "dept", width: 15 }, { header: "Chờ lâu nhất (ngày)", key: "oldestDays", width: 18 },
    ], d.backlog.map((x, i) => ({ ...x, stt: i + 1 })));
    sheet("3. KPI cụm chưa chốt", [
      { header: "STT", key: "stt", width: 6 }, { header: "Mã cụm", key: "code", width: 12 }, { header: "Cụm công trình", key: "name", width: 32 },
      { header: "Khu vực", key: "location", width: 20 }, { header: "Đang ở bước", key: "step", width: 16 }, { header: "Người đang giữ", key: "holder", width: 26 },
      { header: "ID đăng nhập", key: "holderEmail", width: 30 }, { header: "Không thao tác (ngày)", key: "idleDays", width: 20 },
    ], d.kpi.map((x, i) => ({ ...x, stt: i + 1 })));
    if (d.bch.length) sheet("4. KPI chức danh chưa duyệt", [
      { header: "STT", key: "stt", width: 6 }, { header: "Người được đánh giá", key: "fullName", width: 26 }, { header: "Mã", key: "code", width: 12 },
      { header: "Chức danh", key: "title", width: 32 }, { header: "Cụm", key: "site", width: 10 }, { header: "Đang ở bước", key: "step", width: 14 },
      { header: "Người đang giữ", key: "holder", width: 26 }, { header: "ID đăng nhập", key: "holderEmail", width: 30 }, { header: "Không thao tác (ngày)", key: "idleDays", width: 20 },
    ], d.bch.map((x, i) => ({ ...x, stt: i + 1 })));
  }
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), periodName: d.period?.name ?? "" };
}
