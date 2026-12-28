/**
 * RÀ SOÁT DỮ LIỆU (Quản trị → Nhập dữ liệu đánh giá → 3 · Kiểm tra dữ liệu) — đọc thẳng CSDL, KHÔNG sửa gì.
 * Tìm trước các trường hợp làm Cấp 1 không chọn / không gửi được, xuất Excel để sửa rồi nhập lại ở bước 1.
 */
import ExcelJS from "exceljs";
import { PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertAdmin, type Actor } from "@/lib/auth";
import { nameKey } from "@/lib/text";
import { evaluatorsFromNote } from "./assignments";
import { isOtherAward } from "./award-titles";
import { buildTemplate } from "./importExcel";

export type CheckLevel = "bad" | "warn" | "info";
export type CheckRow = { userId: string; name: string; code: string; position: string; place: string; evaluators: string; detail: string };
export type CheckGroup = { key: string; level: CheckLevel; title: string; effect: string; fix: string; rows: CheckRow[] };

export async function dataCheck(actor: Actor) {
  assertAdmin(actor);
  const [users, reps, lists, sites, blocks] = await Promise.all([
    prisma.user.findMany({
      where: { active: true, deletedAt: null, isDemo: false },
      select: { id: true, code: true, fullName: true, email: true, note: true, evaluator: true, tenureShort: true, siteId: true, site: { select: { name: true } }, titleText: true,
        position: { select: { name: true, bchTitleNo: true } }, department: { select: { name: true, blockId: true } },
        location: { select: { name: true, type: true, sites: { select: { id: true, name: true }, orderBy: { code: "asc" }, take: 1 } } },
        projects: { select: { siteId: true, code: true }, orderBy: { order: "asc" } },
        assignsReceived: { orderBy: { createdAt: "asc" }, select: { weight: true, evaluatorId: true, evaluator: { select: { fullName: true, evaluator: true, active: true, deletedAt: true } } } } },
      orderBy: { fullName: "asc" },
    }),
    prisma.unitRep.findMany({ where: { unit: "SITE" }, select: { userId: true, unitId: true } }),
    prisma.nominationList.findMany({ where: { period: { isDemo: false, status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } }, include: { period: { select: { name: true, bchKpiTemplateId: true } }, items: true } }),
    prisma.site.findMany({ select: { id: true, name: true, code: true }, orderBy: { code: "asc" } }),
    prisma.block.findMany({ select: { id: true, name: true } }),
  ]);
  type U = (typeof users)[number];
  const byId = new Map(users.map((u) => [u.id, u]));
  const siteName = new Map(sites.map((s) => [s.id, s.name])), unitName = new Map([...siteName, ...blocks.map((b) => [b.id, b.name] as const)]);
  /** Cụm khung chọn của người chấm đang tạm xếp (cùng quy tắc với proposalBoard) */
  const guess = (u: U, ev: string) => sites.find((s) => reps.some((r) => r.userId === ev && r.unitId === s.id))?.id ?? u.location.sites[0]?.id ?? null;
  const homeOf = (u: U, ev: string) => u.siteId ?? u.projects[0]?.siteId ?? (u.location.type === "CLUSTER" ? guess(u, ev) : null);
  const row = (u: U, detail: string): CheckRow => ({ userId: u.id, name: u.fullName, code: u.code, position: u.titleText || u.position.name, place: u.site?.name ?? (u.projects.length ? u.projects.map((p) => p.code).join(", ") : u.location.name), evaluators: u.assignsReceived.map((a) => a.evaluator.fullName).join(", "), detail });
  const isSite = (u: U) => !!u.siteId || u.projects.length > 0 || u.location.type === "CLUSTER";

  const area = users.filter((u) => !u.siteId && !u.projects.length && u.location.type === "CLUSTER")
    .map((u) => row(u, u.assignsReceived.length ? `Đang tạm xếp: ${[...new Set(u.assignsReceived.map((a) => { const g = guess(u, a.evaluatorId); return g ? siteName.get(g) ?? "—" : "chưa có cụm"; }))].join(" / ")}` : "Chưa có người chấm"));
  const title = users.filter((u) => isSite(u) && !u.position.bchTitleNo && !u.tenureShort && u.assignsReceived.length).map((u) => row(u, `Chức vụ “${u.position.name}” chưa gắn chức danh KPI`));
  const evOff = users.flatMap((u) => { const x = u.assignsReceived.filter((a) => !a.evaluator.evaluator || !a.evaluator.active || a.evaluator.deletedAt); return x.length ? [row(u, `Không đăng nhập được: ${x.map((a) => a.evaluator.fullName).join(", ")}`)] : []; });
  const noEv = users.filter((u) => !u.assignsReceived.length && !u.evaluator && !evaluatorsFromNote(u.note)?.skip).map((u) => row(u, "Không ai được phân công chấm"));
  const weight = users.flatMap((u) => {
    const ws = u.assignsReceived.map((a) => (a.weight === null ? null : Number(a.weight)));
    if (ws.length < 2 || ws.every((w) => w === null)) return [];
    const sum = ws.reduce<number>((t, w) => t + (w ?? 0), 0);
    return ws.some((w) => w === null) || Math.abs(sum - 100) > 0.5 ? [row(u, `Trọng số: ${ws.map((w) => w ?? "trống").join(" + ")} = ${Math.round(sum * 100) / 100}%`)] : [];
  });
  const names = new Map<string, U[]>();
  users.forEach((u) => names.set(nameKey(u.fullName), [...(names.get(nameKey(u.fullName)) ?? []), u]));
  const dup = [...names.values()].filter((x) => x.length > 1).flatMap((x) => x.map((u) => row(u, `${x.length} người cùng tên (mã ${x.map((y) => y.code).join(", ")})`)));
  const noMail = users.filter((u) => !u.email).map((u) => row(u, "Chưa có email"));

  // Danh sách đề xuất (BTH) của đợt đang chạy
  const gone = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(lists.flatMap((l) => [l.proposerId, ...l.items.map((i) => i.userId)]))].filter((id) => !byId.has(id)) } }, select: { id: true, fullName: true, code: true } })).map((x) => [x.id, x]));
  const pname = (id: string) => byId.get(id)?.fullName ?? gone.get(id)?.fullName ?? "—";
  const bchIds = lists.flatMap((l) => l.items.filter((i) => i.sheetType === "BCH" && i.sheetId).map((i) => i.sheetId!));
  const alive = new Set((await prisma.bchKpiSheet.findMany({ where: { id: { in: bchIds } }, select: { id: true } })).map((x) => x.id));
  const bth: CheckRow[] = [];
  const others = new Map<string, Map<string, string>>(), seen = new Set<string>();
  for (const l of lists) {
    const where = `BTH ${unitName.get(l.unitId) ?? "—"} của ${pname(l.proposerId)} (${l.period.name})`;
    if (!l.items.length && !["DRAFT", "RETURNED"].includes(l.status)) bth.push({ userId: "", name: "—", code: "", position: "", place: unitName.get(l.unitId) ?? "—", evaluators: pname(l.proposerId), detail: `${where}: đã gửi nhưng không còn ai` });
    for (const i of l.items) {
      const u = byId.get(i.userId);
      const why: string[] = [];
      if (!u) why.push("người này đã khoá / đã xoá");
      else {
        if (!u.assignsReceived.some((a) => a.evaluatorId === l.proposerId)) why.push("không còn được phân công cho người đề xuất");
        else {
          const home = homeOf(u, l.proposerId), unit = home && l.period.bchKpiTemplateId ? home : u.department.blockId;
          if (unit !== l.unitId) why.push(`nay thuộc ${unitName.get(unit) ?? "—"}`);
        }
        if (i.sheetType === "BCH" && !u.tenureShort && (!i.sheetId || !alive.has(i.sheetId))) why.push("thiếu phiếu KPI");
      }
      const k = `${l.periodId}:${l.proposerId}:${i.userId}`;
      if (seen.has(k)) why.push("bị đề xuất 2 lần bởi cùng 1 người chấm"); else seen.add(k);
      if (why.length) { const g = gone.get(i.userId); bth.push(u ? row(u, `${where}: ${why.join("; ")}`) : { userId: i.userId, name: g?.fullName ?? "—", code: g?.code ?? "", position: "", place: "", evaluators: pname(l.proposerId), detail: `${where}: ${why.join("; ")}` }); }
      if (isOtherAward(i.award)) { const p = `${l.periodId}:${l.proposerId}`; others.set(p, (others.get(p) ?? new Map()).set(i.userId, u?.fullName ?? pname(i.userId))); }
    }
  }
  for (const [k, m] of others) if (m.size > 1) bth.push({ userId: "", name: [...m.values()].join(", "), code: "", position: "", place: "", evaluators: pname(k.split(":")[1]), detail: `${pname(k.split(":")[1])} chọn ${m.size} người cho giải khác (chỉ được 1) — phải giữ lại 1 người mới gửi BKS được` });

  const old = await prisma.bchKpiSheet.findMany({ where: { status: { not: "FINALIZED" }, period: { isDemo: false, status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } }, select: { userId: true, assessorIds: true } });
  for (const x of old) {
    const u = byId.get(x.userId), evs = u?.assignsReceived.map((a) => a.evaluatorId) ?? [];
    if (u && evs.length && !x.assessorIds.some((id) => evs.includes(id))) bth.push(row(u, `Còn phiếu KPI của người chấm cũ ${x.assessorIds.map(pname).join(", ")} (không còn được phân công) — BKS xoá phiếu nếu không dùng`));
  }

  const groups: CheckGroup[] = [
    { key: "khu-vuc", level: "bad", title: "Chỉ ghi Khu vực, chưa gắn cụm", effect: "Hệ thống tự xếp tạm vào một cụm, có thể sai cụm.", fix: "Tải Excel, chọn đúng cụm ở cột Nơi làm việc rồi nhập lại ở bước 1.", rows: area },
    { key: "chuc-danh", level: "bad", title: "Chức vụ chưa gắn chức danh KPI", effect: "Cấp 1 không chọn được người này.", fix: "Quản trị → Hệ quy chiếu → KPI cá nhân: gắn chức vụ với chức danh; hoặc sửa cột Chức vụ.", rows: title },
    { key: "nguoi-cham", level: "bad", title: "Người chấm không đăng nhập được", effect: "Không ai chấm được phần này.", fix: "Quản trị → Tài khoản: cấp tài khoản đánh giá, hoặc phân công người khác ở bước 2.", rows: evOff },
    { key: "bth", level: "bad", title: "Danh sách đề xuất bị lệch", effect: "Cấp 1 không thấy hoặc không gửi được người này.", fix: "Đã gửi: BKS trả lại hoặc xoá đề xuất. Đang lập: Cấp 1 mở lại trang đề xuất.", rows: bth },
    { key: "chua-phan-cong", level: "warn", title: "Chưa có người chấm", effect: "Không ai thấy để đề xuất.", fix: "Phân công ở bước 2. Bỏ qua nếu thuộc diện Lãnh đạo / Không xét.", rows: noEv },
    { key: "trong-so", level: "warn", title: "Trọng số kiêm nhiệm không đủ 100%", effect: "Hệ thống bỏ trọng số đã nhập và tự chia.", fix: "Sửa cột Phân bổ trọng số rồi nhập lại ở bước 2.", rows: weight },
    { key: "trung-ten", level: "warn", title: "Trùng họ tên", effect: "Nhập Excel dễ ghi nhầm người.", fix: "Người bị nhập 2 lần: xoá bớt. Hai người khác nhau: ghi Mã CBNV khi nhập.", rows: dup },
    { key: "email", level: "info", title: "Chưa có email", effect: "Không ảnh hưởng việc được chấm; chỉ không đăng nhập bình chọn được.", fix: "Điền cột ID đăng nhập nếu người này cần bình chọn.", rows: noMail },
  ];
  return { total: users.length, groups };
}

const LEVEL: Record<CheckLevel, string> = { bad: "Cần sửa", warn: "Rà soát", info: "Tham khảo" };

/** Excel: trang 1 đúng mẫu nhập của bước 1 (chỉ người cần sửa ở hồ sơ) → sửa rồi tải lên thẳng; các trang sau là chi tiết */
export async function dataCheckExcel(actor: Actor): Promise<Buffer> {
  const { groups, total } = await dataCheck(actor);
  const why = new Map<string, CheckRow[]>();
  for (const g of groups.filter((x) => ["khu-vuc", "chuc-danh"].includes(x.key))) for (const r of g.rows) why.set(r.userId, [...(why.get(r.userId) ?? []), r]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await buildTemplate(true, { heads: ["Mã CBNV", "Lý do cần sửa", "Người chấm"], rows: new Map([...why].map(([id, rs]) => [id, [rs[0].code, rs.map((r) => r.detail).join("; "), rs[0].evaluators]])) })) as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  const head = Array.from(ws.getRow(1).values as ExcelJS.CellValue[], (v) => String(v ?? "")); // Array.from: mảng có ô rỗng ở đầu
  // Ô chọn cụm sẵn ở cột Nơi làm việc
  const sites = await prisma.site.findMany({ where: { active: true }, select: { name: true }, orderBy: { code: "asc" } });
  const dm = wb.addWorksheet("DS cụm"); dm.columns = [{ header: "Cụm công trình", width: 40 }]; sites.forEach((s) => dm.addRow([s.name]));
  const pc = head.findIndex((v) => v.startsWith("Nơi làm việc")), cc = head.indexOf("Mã CBNV");
  const area = new Set(groups[0].rows.map((r) => r.code));
  for (let i = 2; i <= ws.rowCount; i++) {
    if (!area.has(String(ws.getCell(i, cc).value ?? ""))) continue;
    const c = ws.getCell(i, pc);
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF3C4" } };
    if (sites.length) c.dataValidation = { type: "list", allowBlank: true, showErrorMessage: false, formulae: [`'DS cụm'!$A$2:$A$${sites.length + 1}`] };
  }
  const sum = wb.addWorksheet("Tổng hợp");
  sum.columns = [{ header: "Mức", width: 12 }, { header: "Vấn đề", width: 38 }, { header: "Số trường hợp", width: 14 }, { header: "Ảnh hưởng", width: 52 }, { header: "Cách xử lý", width: 70 }];
  groups.forEach((g) => sum.addRow([LEVEL[g.level], g.title, g.rows.length, g.effect, g.fix]));
  sum.addRow([]); sum.addRow(["", "CBNV đang hoạt động", total]);
  const all = wb.addWorksheet("Chi tiết");
  all.columns = [{ header: "Mức", width: 12 }, { header: "Vấn đề", width: 34 }, { header: "Mã CBNV", width: 12 }, { header: "Họ và tên", width: 28 }, { header: "Chức vụ", width: 26 }, { header: "Nơi làm việc", width: 28 }, { header: "Người chấm", width: 34 }, { header: "Chi tiết", width: 80 }];
  groups.forEach((g) => g.rows.forEach((r) => all.addRow([LEVEL[g.level], g.title, r.code, r.name, r.position, r.place, r.evaluators, r.detail])));
  for (const w of [sum, all, dm]) { w.getRow(1).font = { bold: true }; w.views = [{ state: "frozen", ySplit: 1 }]; }
  all.autoFilter = { from: "A1", to: "H1" };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
