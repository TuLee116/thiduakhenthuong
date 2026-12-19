import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { getSheetView, periodSummary, resetPeriodSheets, resetSheet } from "@/server/services/site-kpi-sheets";
import { commitTestFill, lastTestFill, previewTestFill, revertTestFill } from "@/server/services/site-kpi-testfill";
import { actorOf, buildFixture, expectCode } from "./helpers";

type Fx = { code: string; input: Record<string, unknown>; stages: { values: Record<string, number | "NA" | null>; iv1a: number | null; onTime: string | null }[] };
const FX21: Fx[] = JSON.parse(readFileSync(join(__dirname, "fixtures/site-kpi-v21.json"), "utf8"));
const ROWS: Record<string, number> = { "I.1": 36, "I.2": 37, "I.3": 38, "I.4": 39, "I.5": 40, "II.1": 42, "II.2": 43, "II.3": 44, "II.4": 45, "II.5": 46, "III.1": 48, "III.2": 49, "III.3": 50, "III.4": 51, "IV.1": 53, "IV.2": 55, "IV.3": 56, "IV.4": 57 };

/** File thu nhỏ theo cấu trúc "KPI_15_cum_CT_BCH_V21_du_lieu_gia_dinh": sheet 4 (Thông tin cụm) + sheet cụm 5.xx */
async function fileOf(c: Fx, code = c.code) {
  const wb = new ExcelJS.Workbook();
  const s4 = wb.addWorksheet("4. Thông tin cụm công trình");
  const i = c.input as Record<string, number | string | null>;
  s4.getRow(27).values = [null, 5, code, "Cụm Đà Nẵng còn lại", i.contractCount, i.contractValue, null, i.plan, i.actualSL, i.docValue, null, null, i.penalty, i.unresolved];
  const ws = wb.addWorksheet("5.05 Đà Nẵng còn lại");
  ws.getCell("D8").value = { formula: "'4. Thông tin cụm công trình'!$C$27", result: code } as ExcelJS.CellFormulaValue;
  ws.getCell("D9").value = "Cụm Đà Nẵng còn lại";
  ws.getCell("G20").value = 0.99; ws.getCell("G21").value = { formula: "x", result: i.explain ?? "" } as ExcelJS.CellFormulaValue;
  ws.getCell("I38").value = "Diễn giải của cụm (giả định)"; ws.getCell("I18").value = "—";
  c.stages.forEach((st, k) => {
    const col = ["G", "J", "L"][k];
    for (const [code2, r] of Object.entries(ROWS)) ws.getCell(`${col}${r}`).value = st.values[code2] === "NA" ? "Không áp dụng" : st.values[code2];
    ws.getCell(`${col}54`).value = st.iv1a; ws.getCell(`${col}30`).value = st.onTime;
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("Dữ liệu thử KPI cụm từ file giả định (quản trị)", () => {
  it("xem trước khớp mã cụm → ghi 3 cấp và chốt (điểm đúng file) → xóa dữ liệu thử khôi phục như cũ", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V21" } });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await openPeriod(f.adminA, f.period.id);
    const sheet = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    await prisma.siteKpiSheet.update({ where: { id: sheet.id }, data: { snapshot: { ...(sheet.snapshot as object), code: "KV1-DN", name: "Cụm Đà Nẵng còn lại" } } });
    const c = FX21.find((x) => x.code === "KV1-DN")!;
    const buf = await fileOf(c);

    await expectCode(previewTestFill(await actorOf(f.cht), f.period.id, "v21.xlsx", buf), "FORBIDDEN"); // chỉ quản trị đợt
    const p = await previewTestFill(f.adminA, f.period.id, "v21.xlsx", buf);
    expect(p.rows).toEqual([expect.objectContaining({ code: "KV1-DN", status: "fill", total: 79, result: "Không được xét", missing: [] })]);
    // Mã khác nhưng cùng tên cụm → khớp theo tên; khác cả tên → không có phiếu
    const byName = await previewTestFill(f.adminA, f.period.id, "v21.xlsx", await fileOf(c, "KV9-XX"));
    expect(byName.rows[0]).toMatchObject({ status: "fill", sheetId: sheet.id });
    await prisma.siteKpiSheet.update({ where: { id: sheet.id }, data: { snapshot: { ...(sheet.snapshot as object), code: "KV1-DN", name: "Cụm khác" } } });
    const miss = await previewTestFill(f.adminA, f.period.id, "v21.xlsx", await fileOf(c, "KV9-XX"));
    expect([miss.batchId, miss.rows[0].status]).toEqual([null, "missing"]);
    await prisma.siteKpiSheet.update({ where: { id: sheet.id }, data: { snapshot: { ...(sheet.snapshot as object), code: "KV1-DN", name: "Cụm Đà Nẵng còn lại" } } });

    await commitTestFill(f.adminA, p.batchId!);
    await expectCode(commitTestFill(f.adminA, p.batchId!), "CONFLICT");
    const s = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id }, include: { entries: true } });
    expect([s.status, s.stage, s.entries.length, (s.target as { plan: number }).plan]).toEqual(["FINALIZED", 2, 3, c.input.plan]);
    expect((s.entries.find((e) => e.stage === 0)!.input as { notes: Record<string, string> }).notes).toEqual({ "I.3": "Diễn giải của cụm (giả định)" });
    const sum = await periodSummary(f.adminA, f.period.id);
    expect(sum!.rows.find((r) => r.id === sheet.id)).toMatchObject({ a: 79, classification: "Không được xét", status: "FINALIZED" });
    // Phiếu đã chốt → lần điền sau bỏ qua
    expect((await previewTestFill(f.adminA, f.period.id, "v21.xlsx", buf)).rows[0].status).toBe("finalized");

    const last = (await lastTestFill(f.period.id))!;
    expect(last).toMatchObject({ batchId: p.batchId, sheets: 1 });
    await revertTestFill(f.adminA, last.batchId);
    const back = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id }, include: { entries: true } });
    expect([back.status, back.stage, back.entries.length, back.target, back.finalizedAt]).toEqual([sheet.status, sheet.stage, 0, null, null]);
    expect(await lastTestFill(f.period.id)).toBeNull();
    await expectCode(revertTestFill(f.adminA, last.batchId), "CONFLICT");
    expect(await prisma.auditLog.count({ where: { action: { in: ["sitekpi.test_filled", "sitekpi.test_reverted"] } } })).toBe(2);
  });

  it("Đánh giá lại từ đầu: quản trị xóa số liệu 3 cột, phiếu về Cấp 1; giữ Thông tin cụm; cả đợt", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V21" } });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await openPeriod(f.adminA, f.period.id);
    const sheet = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    await prisma.siteKpiSheet.update({ where: { id: sheet.id }, data: { snapshot: { ...(sheet.snapshot as object), code: "KV1-DN", name: "Cụm Đà Nẵng còn lại" } } });
    const c = FX21.find((x) => x.code === "KV1-DN")!;
    await commitTestFill(f.adminA, (await previewTestFill(f.adminA, f.period.id, "v21.xlsx", await fileOf(c))).batchId!);
    const cht = await actorOf(f.cht);
    expect((await getSheetView(f.adminA, sheet.id)).access.canReset).toBe(true);
    const cur = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } });
    await expectCode(resetSheet(cht, sheet.id, cur.version, "x"), "FORBIDDEN");
    await expectCode(resetSheet(f.adminA, sheet.id, cur.version, " "), "VALIDATION");
    await resetSheet(f.adminA, sheet.id, cur.version, "Chấm lại theo số liệu mới");
    const s1 = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id }, include: { entries: true } });
    expect([s1.status, s1.stage, s1.entries.length, s1.finalizedAt, (s1.target as { plan: number }).plan]).toEqual(["DRAFT", 0, 0, null, c.input.plan]);
    expect((await getSheetView(f.adminA, sheet.id)).access.canReset).toBe(false); // nháp trống: không cần
    expect((await prisma.auditLog.findFirstOrThrow({ where: { action: "sitekpi.reset", entityId: sheet.id } })).reason).toBe("Chấm lại theo số liệu mới");
    // Cả đợt
    await commitTestFill(f.adminA, (await previewTestFill(f.adminA, f.period.id, "v21.xlsx", await fileOf(c))).batchId!);
    await expectCode(resetPeriodSheets(cht, f.period.id, "x"), "FORBIDDEN");
    expect(await resetPeriodSheets(f.adminA, f.period.id, "Làm lại")).toEqual({ reset: 1 });
    expect((await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).status).toBe("DRAFT");
  });
});
