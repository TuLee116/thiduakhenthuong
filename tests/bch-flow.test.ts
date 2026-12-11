import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { proposeBch } from "@/server/services/proposals";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { bchSummary, finalizeBch, forwardBch, mySubjectBchSheets, getBchView, listBchSheets, myBchTasks, reopenBch, returnBch, saveBchSheet, submitBch } from "@/server/services/bch-kpi-sheets";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import ExcelJS from "exceljs";
import { exportBchSheet } from "@/server/services/bch-kpi-excel";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** EMP (Chỉ huy trưởng – chức danh 4) ở Công trình A; đại diện cụm CHT đề xuất & chấm cấp 1; BKS = viewer; Lãnh đạo = fin */
async function opened() {
  const f = await buildFixture({ open: false });
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } });
  const pos = await prisma.position.create({ data: { code: "CHT", name: "Chỉ huy trưởng (hiện trường)" } });
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id });
  await openPeriod(f.adminA, f.period.id);
  const l1 = await actorOf(f.cht);
  const { id } = await proposeBch(l1, f.period.id, f.emp.id);
  const sheet = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } });
  return { f, sheet, l1, bks: await actorOf(f.viewer), lead: await actorOf(f.fin), subject: await actorOf(f.emp), other: await actorOf(f.empB) };
}
const t4 = BCH_KPI_B4.titles.find((t) => t.no === 4)!;
const fullInput = () => ({
  values: Object.fromEntries(t4.criteria.map((c) => [String(c.no), c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (c.norm as number) : 0])),
  notes: Object.fromEntries(t4.criteria.map((c) => [String(c.no), "Không phát sinh / có văn bản"])),
});

describe("Phiếu KPI cá nhân BCH — cấp 1 → BKS duyệt", () => {
  it("nhập → gửi (thiếu thì chặn) → BKS sửa ô, ghi ĐKKC → duyệt; điểm A, số ô điều chỉnh; quyền xem", async () => {
    const { sheet, l1, bks, lead, subject, other } = await opened();
    expect((await myBchTasks(l1)).length).toBe(1);
    expect((await mySubjectBchSheets(subject))[0]).toMatchObject({ official: false, a: null }); // chưa duyệt → không lộ điểm
    await expectCode(getBchView(other, sheet.id), "FORBIDDEN");
    await expectCode(getBchView(subject, sheet.id), "FORBIDDEN"); // người được đánh giá chỉ xem sau khi duyệt
    await expectCode(saveBchSheet(bks, sheet.id, sheet.version, fullInput()), "FORBIDDEN"); // chưa tới lượt BKS
    let v = (await saveBchSheet(l1, sheet.id, sheet.version, { ...fullInput(), values: {} })).version;
    await expectCode(submitBch(l1, sheet.id, v), "VALIDATION");
    v = (await saveBchSheet(l1, sheet.id, v, fullInput())).version;
    await submitBch(l1, sheet.id, v);
    let view = await getBchView(bks, sheet.id);
    expect(view.status).toBe("IN_REVIEW");
    expect(view.stages[1].input?.values).toEqual(fullInput().values); // BKS nhận sẵn số liệu cấp 1
    const c = t4.criteria.find((x) => x.method === "COUNT")!;
    const input = { ...fullInput(), values: { ...fullInput().values, [c.no]: (c.norm as number) + 1 }, bksNotes: { [c.no]: "Theo BB kiểm tra 05/11" } };
    v = (await saveBchSheet(bks, sheet.id, view.version, input, { III: true })).version;
    await expectCode(finalizeBch(bks, sheet.id, v), "FORBIDDEN"); // 3 cấp: BKS không tự chốt
    await forwardBch(bks, sheet.id, v);
    await finalizeBch(lead, sheet.id, v + 1); // Cấp 3 – Ban Lãnh đạo (theo vai trò) xác nhận
    await expectCode(getBchView(subject, sheet.id), "FORBIDDEN"); // đã duyệt nhưng chưa công bố → chưa xem
    expect((await mySubjectBchSheets(subject))[0]).toMatchObject({ official: false, approved: true, a: null });
    await prisma.period.update({ where: { id: sheet.periodId }, data: { status: "PUBLISHED" } });
    view = await getBchView(subject, sheet.id); // đã công bố → người được đánh giá xem được
    expect(view.status).toBe("FINALIZED");
    expect(view.changed).toEqual([String(c.no)]);
    expect(view.stages[1].result!.cap).toBe(74); // vi phạm ĐKKC Tiến độ → tối đa 74
    expect(view.stages[1].result!.a).toBeLessThanOrEqual(74);
    expect(view.award!.text).toBe("KHÔNG XÉT – vi phạm ĐKKC");
    expect(await myBchTasks(bks)).toEqual([]);
    expect((await listBchSheets(subject)).length).toBe(1);
    const mine = await mySubjectBchSheets(subject);
    expect(mine[0]).toMatchObject({ official: true, a: view.stages[1].result!.a, award: "KHÔNG XÉT – vi phạm ĐKKC" });

    // Xuất Excel phiếu chi tiết: người được đánh giá xuất được; người ngoài bị chặn
    await expectCode(exportBchSheet(other, sheet.id), "FORBIDDEN");
    const x = await exportBchSheet(subject, sheet.id);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.buffer as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    const text: string[] = [];
    ws.eachRow((r) => r.eachCell((cell) => text.push(String(cell.value ?? ""))));
    const all = text.join("|");
    expect(all).toContain("PHIẾU ĐÁNH GIÁ KPI CÁ NHÂN");
    expect(all).toContain("Theo BB kiểm tra 05/11"); // căn cứ BKS
    expect(all).toContain("KHÔNG XÉT – vi phạm ĐKKC");
    expect(all).toContain(String(view.stages[1].result!.a));
    const critRow = ws.getRows(1, ws.rowCount)!.find((r) => r.getCell(1).value === c.no && r.getCell(2).value === c.name)!;
    expect(critRow.getCell(9).value).toBe((c.norm as number) + 1);
    expect(critRow.getCell(9).font?.color?.argb).toBe("FFDC2626"); // ô BKS sửa tô đỏ
  });

  it("trả lại về cấp 1 (bắt buộc lý do); quản trị mở lại; xét thi đua theo xếp loại KPI cụm của đợt", async () => {
    const { f, sheet, l1, bks, lead } = await opened();
    const v = (await saveBchSheet(l1, sheet.id, sheet.version, fullInput())).version;
    await submitBch(l1, sheet.id, v);
    await expectCode(returnBch(bks, sheet.id, v + 1, " "), "VALIDATION");
    await returnBch(bks, sheet.id, v + 1, "Bổ sung văn bản tiêu chí 1");
    let view = await getBchView(l1, sheet.id);
    expect([view.status, view.returnReason]).toEqual(["RETURNED", "Bổ sung văn bản tiêu chí 1"]);
    await submitBch(l1, sheet.id, view.version);
    view = await getBchView(bks, sheet.id);
    await forwardBch(bks, sheet.id, view.version);
    await finalizeBch(lead, sheet.id, view.version + 1);
    view = await getBchView(f.adminA, sheet.id);
    expect(view.award!.text).toBe("CHƯA XÉT – chưa có xếp loại cụm"); // cấp quản lý cụm, chưa có kết quả KPI cụm
    // Phiếu KPI cụm của chính cụm trong đợt: chưa chốt → vẫn chưa xét; BLĐ chốt "Cần cải thiện" → không xét
    const cfgV8 = (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V8" } })).config;
    const ss = await prisma.siteKpiSheet.create({ data: { periodId: f.period.id, siteId: f.site.id, config: cfgV8 as object, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id, snapshot: { code: "CT-A", name: "Công trình A", location: "MT" } } });
    await prisma.siteKpiEntry.create({ data: { sheetId: ss.id, stage: 2, input: { contractCount: null, contractValue: null, plan: null, actualSL: null, slCum: null, penalty: null, unresolved: null, iv1a: null, values: {} } } });
    expect((await getBchView(f.adminA, sheet.id)).award!.text).toBe("CHƯA XÉT – chưa có xếp loại cụm");
    await prisma.siteKpiSheet.update({ where: { id: ss.id }, data: { status: "FINALIZED" } });
    view = await getBchView(f.adminA, sheet.id);
    expect(view.cluster).toMatchObject({ classification: "Cần cải thiện", official: true });
    expect(view.award!.text).toBe("KHÔNG XÉT – cụm Cần cải thiện");
    await expectCode(reopenBch(l1, sheet.id, view.version, "x"), "FORBIDDEN");
    await reopenBch(f.adminA, sheet.id, view.version, "Sai số liệu");
    expect((await getBchView(bks, sheet.id)).status).toBe("IN_REVIEW");
    const s = await bchSummary(f.adminA, f.period.id);
    expect(s.rows[0]).toMatchObject({ titleNo: 4, rank: 1 });
    expect((await bchSummary(l1, f.period.id)).rows.length).toBe(1); // người chấm: phiếu CBNV mình chấm
    expect((await bchSummary(await actorOf(f.tpA), f.period.id)).rows.length).toBe(1); // kiêm nhiệm: người chấm thứ 2 cũng thấy
    expect((await bchSummary(await actorOf(f.tpB), f.period.id)).rows.length).toBe(0); // được phân công người khác → không thấy
    await expectCode(bchSummary(await actorOf(f.empB), f.period.id), "FORBIDDEN"); // không phân công, không vai trò xem

  });
});
