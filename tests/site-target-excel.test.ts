import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { exportSiteTargets, readSiteTargets } from "@/server/services/site-target-excel";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Excel Thông tin cụm công trình (BKS)", () => {
  it("BKS xuất file → điền ô vàng (tỷ đồng, dấu phẩy) → nhập lại đọc đúng theo mã cụm; Cấp 1 không được", async () => {
    const f = await buildFixture({ open: false });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V20" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const s = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    const [bks, bch] = await Promise.all([actorOf(f.viewer), actorOf(f.cht)]);
    await expectCode(exportSiteTargets(bch, f.period.id), "FORBIDDEN");
    const x = await exportSiteTargets(bks, f.period.id);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(x.buffer as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect(ws.getRow(6).getCell(1).value).toBe("CT-A");
    const row = ws.getRow(6);
    row.getCell(3).value = 3; row.getCell(4).value = "343,12"; row.getCell(5).value = 148.34; row.getCell(7).value = 137.95;
    row.getCell(8).value = "1.234,5"; row.getCell(9).value = 0.63; row.getCell(10).value = "abc"; row.getCell(11).value = "Phù hợp"; row.getCell(12).value = "Ghi chú";
    const back = Buffer.from(await wb.xlsx.writeBuffer());
    await expectCode(readSiteTargets(bch, f.period.id, back), "FORBIDDEN");
    const r = await readSiteTargets(bks, f.period.id, back);
    expect(r.read).toBe(1);
    expect(r.rows[s.id]).toMatchObject({ contractCount: 3, contractValue: 343.12, plan: 148.34, actualSL: 137.95, docValue: 1234.5, penalty: 0.63, unresolved: null, noCommit: false, explain: "Phù hợp", note: "Ghi chú" });
    expect(r.warnings.join(" ")).toMatch(/không phải số/);
  });

  it("đọc thẳng sheet 4 của file KPI cụm (chỉ dòng cụm; công thức lấy kết quả; “Không áp dụng” = không ký cam kết)", async () => {
    const f = await buildFixture({ open: false });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V20" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const s = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("4. Thông tin cụm công trình");
    ws.getRow(6).values = [null, "STT", "MÃ CỤM", "KHU VỰC / CỤM CÔNG TRÌNH / CÔNG TRÌNH", "SỐ CÔNG TRÌNH"];
    ws.getRow(8).values = [null, "I", "KHU VỰC I. THỬ", null, 9];
    ws.getRow(9).values = [null, 1, "CT-A", "Cụm thử", { formula: "COUNTA(D10:D11)", result: 2 }, { formula: "SUM(F10:F11)", result: 50.5 }, 40, { formula: "SUM(H10:H11)", result: 30 }, 25.25, 20, "Không áp dụng", null, 1.5, 0.5, null, "Người A", "Giải trình không phù hợp", "Nhận xét thử"];
    ws.getRow(10).values = [null, "1.1", null, "Công trình thử 1", null, 30, 20, 20, 15];
    ws.getRow(11).values = [null, "1.2", null, "Công trình thử 2", null, 20.5, 20, 10, 10.25];
    const r = await readSiteTargets(await actorOf(f.viewer), f.period.id, Buffer.from(await wb.xlsx.writeBuffer()));
    expect(r.read).toBe(1);
    expect(r.rows[s.id]).toMatchObject({ contractCount: 2, contractValue: 50.5, plan: 30, actualSL: 25.25, docValue: 20, penalty: 1.5, unresolved: 0.5, noCommit: true, explain: "Không phù hợp", note: "Nhận xét thử" });
    expect(r.warnings).toEqual([]);
  });
});
