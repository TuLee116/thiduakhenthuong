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
});
