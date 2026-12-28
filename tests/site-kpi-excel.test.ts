import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { closePeriod, openPeriod, publishPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { approveSheet, finalizeSheet, getSheetView, saveSheet, submitSheet } from "@/server/services/site-kpi-sheets";
import { exportSiteKpiSummary, importV8ForSheet, parseV8Workbook } from "@/server/services/site-kpi-excel";
import { SITE_KPI_V8 } from "@/server/kpi/site-kpi-v8";
import { actorOf, buildFixture, expectCode, withPdf } from "./helpers";

const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/kpi-cum-v8-v02.json"), "utf8"));

/** Dựng file theo bố cục mẫu V8 (sheet "3. Bảng chấm chi tiết": cột B mã, E mục tiêu, G/I/K thực tế BCH/BKS/BLĐ) */
async function v8File(codes: string[]) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("1. Dashboard");
  const ws = wb.addWorksheet("3. Bảng chấm chi tiết");
  let r = 7;
  codes.forEach((code, k) => {
    const c = fx.clusters[k];
    const put = (b: string, cols: Record<string, unknown>) => { ws.getCell(`B${r}`).value = b; for (const [col, v] of Object.entries(cols)) ws.getCell(`${col}${r}`).value = v as ExcelJS.CellValue; r++; };
    put(`PHIẾU 0${k + 1}`, {});
    put("1.1", { G: code }); put("1.4", { G: c.info.contractCount }); put("1.5", { G: c.info.contractValue }); put("2.1", { E: c.info.plan });
    for (const [b, key] of [["2.2", "actualSL"], ["3.1", "slCum"], ["3.2", "penalty"], ["3.3", "unresolved"], ["IV.1a", "iv1a"]] as const)
      put(b, { G: c.stages.BCH[key], I: c.stages.BKS[key], K: c.stages.BLD[key] });
    for (const crit of SITE_KPI_V8.criteria) put(crit.code, { G: c.stages.BCH.tc3[crit.code], I: c.stages.BKS.tc3[crit.code], K: c.stages.BLD.tc3[crit.code] });
    r += 3;
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("KPI cụm — Excel", () => {
  it("đọc đúng phiếu theo mã cụm từ file mẫu V8 (cột BCH/BKS)", async () => {
    const buf = await v8File(["CT01", "CT02"]);
    const a = await parseV8Workbook(buf, SITE_KPI_V8, "CT02");
    expect([a.foundCode, a.matched, a.sheets, a.warnings]).toEqual(["CT02", true, 2, []]);
    expect(a.input.plan).toBe(fx.clusters[1].info.plan);
    expect(a.input.values["I.3"]).toBe(fx.clusters[1].stages.BCH.tc3["I.3"]);
    const b = await parseV8Workbook(buf, SITE_KPI_V8, "CT01", 1);
    expect(b.input.values["I.4"]).toBe(fx.clusters[0].stages.BKS.tc3["I.4"]);
    const c = await parseV8Workbook(buf, SITE_KPI_V8, "KHONG-CO");
    expect([c.foundCode, c.matched]).toEqual(["CT01", false]);
    await expectCode(parseV8Workbook(Buffer.from("không phải excel"), SITE_KPI_V8, "CT01"), "VALIDATION");
  });

  it("bố cục v02: BCH G + Diễn giải I, BKS J, BLĐ L — tự nhận theo dòng tiêu đề", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("3. Bảng chấm chi tiết");
    const c = fx.clusters[0];
    let r = 9;
    const put = (b: string, cols: Record<string, unknown>) => { ws.getCell(`B${r}`).value = b; for (const [col, v] of Object.entries(cols)) ws.getCell(`${col}${r}`).value = v as ExcelJS.CellValue; r++; };
    put("1.1", { C: "Mã cụm", G: "CT01" }); put("1.4", { G: c.info.contractCount }); put("1.5", { G: c.info.contractValue });
    ws.getCell(`G${r}`).value = "Thực tế"; ws.getCell(`H${r}`).value = "Điểm"; ws.getCell(`I${r}`).value = "Diễn giải / Mô tả";
    ws.getCell(`J${r}`).value = "Thực tế"; ws.getCell(`K${r}`).value = "Điểm"; ws.getCell(`L${r}`).value = "Thực tế"; ws.getCell(`M${r}`).value = "Điểm"; r++;
    put("2.1", { E: c.info.plan });
    put("2.2", { G: c.stages.BCH.actualSL, I: "Theo báo cáo tháng 12", J: c.stages.BKS.actualSL, L: 999 });
    for (const crit of SITE_KPI_V8.criteria) put(crit.code, { G: c.stages.BCH.tc3[crit.code], J: c.stages.BKS.tc3[crit.code], L: c.stages.BLD.tc3[crit.code] });
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const bch = await parseV8Workbook(buf, SITE_KPI_V8, "CT01", 0);
    expect(bch.layout).toBe("v02");
    expect(bch.input.notes).toEqual({ "2.2": "Theo báo cáo tháng 12" });
    expect(bch.input.values["I.4"]).toBe(c.stages.BCH.tc3["I.4"]);
    const bks = await parseV8Workbook(buf, SITE_KPI_V8, "CT01", 1);
    expect(bks.input.values["I.4"]).toBe(c.stages.BKS.tc3["I.4"]);
    expect(bks.input.notes).toBeUndefined();
    expect((await parseV8Workbook(buf, SITE_KPI_V8, "CT01", 2)).input.actualSL).toBe(999);
  });

  it("cột I/K là công thức chép cột trước chưa có kết quả → lấy giá trị cột trước; bỏ dòng 1.1 checklist", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("3. Bảng chấm chi tiết");
    ws.getCell("B5").value = "1.1"; ws.getCell("G5").value = "CT09";
    ws.getCell("B6").value = "2.2"; ws.getCell("G6").value = 1180;
    ws.getCell("I6").value = { formula: 'IF(G6="","",G6)' } as ExcelJS.CellValue;
    ws.getCell("K6").value = { formula: 'IF(I6="","",I6)' } as ExcelJS.CellValue;
    ws.getCell("B9").value = "1.1"; ws.getCell("G9").value = { formula: 'IF($G$5="","✗","✓")', result: "✓" } as ExcelJS.CellValue;
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const k = await parseV8Workbook(buf, SITE_KPI_V8, "CT09", 2);
    expect([k.sheets, k.foundCode, k.input.actualSL]).toEqual([1, "CT09", 1180]);
  });

  it("nhập file vào phiếu → chốt → xuất Excel tổng hợp; công bố đợt yêu cầu mọi phiếu KPI cụm đã chốt", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V8" } });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await openPeriod(f.adminA, f.period.id);
    const sheet = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    // Nhập Excel chỉ quản trị: người chấm thường bị chặn; quản trị kiêm người chấm cụm thì được
    await expectCode(importV8ForSheet(await actorOf(f.cht), sheet.id, await v8File(["CT-A"])), "FORBIDDEN");
    await prisma.userRole.create({ data: { userId: f.cht.id, role: "ADMIN" } });
    await prisma.adminGrant.create({ data: { userId: f.cht.id, module: "dot-xet" } });
    const [bch, bks, bld] = [await actorOf(f.cht), await actorOf(f.viewer), await actorOf(f.gd)];
    await expectCode(importV8ForSheet(bks, sheet.id, await v8File(["CT-A"])), "FORBIDDEN");
    const imp = await importV8ForSheet(bch, sheet.id, await v8File(["CT-A"]));
    expect(imp.matched).toBe(true);
    let v = (await saveSheet(bch, sheet.id, 1, imp.input)).version;
    await withPdf("SITE_KPI", sheet.id, (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).periodId);
    await submitSheet(bch, sheet.id, v);
    v = (await getSheetView(bks, sheet.id)).version; await approveSheet(bks, sheet.id, v);
    v = (await getSheetView(bld, sheet.id)).version;
    await closePeriod(f.adminA, f.period.id);
    await expectCode(publishPeriod(f.adminA, f.period.id), "VALIDATION"); // còn hồ sơ / phiếu chưa chốt
    await finalizeSheet(bld, sheet.id, v);
    const x = await exportSiteKpiSummary(f.adminA, f.period.id);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(x.buffer as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["1. Tổng hợp", "2. So sánh phạt (TC2)", "3. Chi tiết tiêu chí", "Thông tin"]);
    const row = wb.getWorksheet("1. Tổng hợp")!.getRow(2);
    expect(row.getCell(2).value).toBe("CT-A");
    // 1 cụm: bình quân phạt = chính nó → 4.1 = 60 × (1 − 1/2) = 30; TC3/TC1 theo cột BCH của CT01
    expect(typeof row.getCell(11).value).toBe("number");
    await expectCode(exportSiteKpiSummary(await actorOf(f.empB), f.period.id), "FORBIDDEN");
  });
});
