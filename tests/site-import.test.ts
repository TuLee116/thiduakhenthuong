import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { commitSiteImport, previewSiteImport } from "@/server/services/site-import";
import { deleteOrgItem } from "@/server/services/org";
import { buildFixture, expectCode } from "./helpers";

/** File giả lập bố cục sheet "Thông tin cụm công trình" (dữ liệu giả) */
async function file(rows: (string | number | null)[][]) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("1. Khác").getCell("A1").value = "x";
  const ws = wb.addWorksheet("6. Thông tin cụm công trình");
  ws.getCell("D2").value = "THÔNG TIN CỤM CÔNG TRÌNH";
  ws.getRow(7).values = [null, "STT", "MÃ CỤM", "KHU VỰC / CỤM CÔNG TRÌNH / CÔNG TRÌNH (BCH)", "MÃ CT", "SỐ CÔNG TRÌNH"];
  rows.forEach((r, i) => { ws.getRow(8 + i).values = [null, ...r]; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const SAMPLE: (string | number | null)[][] = [
  ["A1", "KHU VỰC I. THỬ A"],
  ["I", "TC01", "Cụm Thử 1", null, 2],
  [1, null, "Công trình X - 2025", "KVX-1"],
  [2, null, "Công trình Y", "KVX-2"],
  ["1.1", null, "  Tòa A"], ["1.2", null, "Tòa B"],
  ["A2", "KHU VỰC II. THỬ B"],
  ["I", "TC02", "Cụm Thử 2", null, 1],
  [1, null, "Công trình Z", "KVY-1"],
  [null, "CỘNG: 2 khu vực · 2 cụm · 3 công trình", null, null, 3],
];

describe("Nhập Cụm công trình từ Excel", () => {
  it("xem trước → ghi; nhập lại không đổi; sửa file → cập nhật, thay danh sách công trình", async () => {
    const f = await buildFixture();
    await prisma.location.createMany({ data: [{ code: "KV1", name: "Khu vực 1", type: "CLUSTER" }, { code: "KV2", name: "Khu vực 2", type: "CLUSTER" }] });
    const p = await previewSiteImport(f.adminA, await file(SAMPLE));
    expect(p.errors).toEqual([]);
    expect(p.totals).toEqual({ areas: 2, clusters: 2, projects: 3 });
    expect(p.areas[0].clusters[0]).toMatchObject({ code: "TC01", name: "Cụm Thử 1", action: "create" });
    expect(p.areas[0].clusters[0].projects[1]).toMatchObject({ code: "KVX-2", parts: ["Tòa A", "Tòa B"] });
    expect(await commitSiteImport(f.adminA, await file(SAMPLE), "x.xlsx")).toMatchObject({ created: 2, updated: 0, projects: 3 });
    const s1 = await prisma.site.findUniqueOrThrow({ where: { code: "TC01" }, include: { location: true, projects: { orderBy: { order: "asc" } } } });
    expect(s1.location.code).toBe("KV1");
    expect(s1.projects.map((x) => [x.code, x.name, x.parts])).toEqual([["KVX-1", "Công trình X - 2025", null], ["KVX-2", "Công trình Y", "Tòa A; Tòa B"]]);
    // Nhập lại y nguyên: không đổi
    const again = await previewSiteImport(f.adminA, await file(SAMPLE));
    expect(again.areas.flatMap((a) => a.clusters.map((c) => c.action))).toEqual(["same", "same"]);
    // Đổi tên cụm, bớt công trình, chuyển KVY-1 sang TC01
    const v2 = [["A1", "KHU VỰC I"], ["I", "TC01", "Cụm Thử 1 mới", null, 2], [1, null, "Công trình X - 2025", "KVX-1"], [2, null, "Công trình Z", "KVY-1"]];
    const p2 = await previewSiteImport(f.adminA, await file(v2));
    expect(p2.areas[0].clusters[0].action).toBe("update");
    expect(p2.warnings.join()).toContain("chuyển từ cụm TC02 sang TC01");
    await commitSiteImport(f.adminA, await file(v2), "x.xlsx");
    expect((await prisma.siteProject.findMany({ where: { site: { code: "TC01" } }, orderBy: { order: "asc" } })).map((x) => x.code)).toEqual(["KVX-1", "KVY-1"]);
    expect(await prisma.siteProject.count({ where: { site: { code: "TC02" } } })).toBe(0); // TC02 vẫn giữ (không có trong file)
    expect(await prisma.site.count({ where: { code: "TC02" } })).toBe(1);
    // Xoá cụm: công trình xoá theo
    await deleteOrgItem(f.adminA, "site", s1.id);
    expect(await prisma.siteProject.count({ where: { code: { in: ["KVX-1", "KVY-1"] } } })).toBe(0);
  });

  it("báo lỗi: thiếu khu vực KV, thiếu mã CT, mã lặp; không ghi khi còn lỗi; số công trình lệch → cảnh báo", async () => {
    const f = await buildFixture();
    await prisma.location.create({ data: { code: "KV1", name: "Khu vực 1", type: "CLUSTER" } });
    const bad = [["A1", "KV I"], ["I", "TC01", "Cụm 1", null, 5], [1, null, "CT A", "M-1"], [2, null, "CT B", null], ["II", "TC01", "Cụm lặp"], [1, null, "CT C", "M-1"], ["A3", "KV III"], ["I", "TC03", "Cụm 3"]];
    const p = await previewSiteImport(f.adminA, await file(bad));
    const e = p.errors.join("\n");
    expect(e).toContain("thiếu MÃ CT");
    expect(e).toContain("Mã cụm TC01 lặp");
    expect(e).toContain("Mã CT M-1 lặp");
    expect(e).toContain("KV3");
    expect(p.warnings.join()).toContain("ghi 5");
    await expectCode(commitSiteImport(f.adminA, await file(bad), "x.xlsx"), "VALIDATION");
    expect(await prisma.site.count({ where: { code: { startsWith: "TC" } } })).toBe(0);
    await expectCode(previewSiteImport(f.adminA, Buffer.from("not excel")), "VALIDATION");
  });
});

/** File giả lập bố cục sheet 4 của file KPI cụm (KPI_xx_cum_CT_BCH_V…): không có cột MÃ CT — dữ liệu giả */
async function kpiFile(rows: (string | number | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("4. Thông tin cụm công trình");
  ws.getCell("D2").value = "THÔNG TIN CỤM CÔNG TRÌNH";
  ws.getRow(6).values = [null, "STT", "MÃ CỤM", "KHU VỰC / CỤM CÔNG TRÌNH / CÔNG TRÌNH", "SỐ CÔNG TRÌNH", "GIÁ TRỊ HỢP ĐỒNG ĐÃ KÝ"];
  rows.forEach((r, i) => { ws.getRow(8 + i).values = [null, ...r]; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("Nhập cụm từ file KPI cụm (gộp cụm, khớp công trình theo tên)", () => {
  it("giữ mã công trình cũ theo tên, công trình mới tự đặt mã; ngừng dùng cụm không có trong file, người đi theo công trình", async () => {
    const f = await buildFixture();
    await prisma.site.update({ where: { id: f.site.id }, data: { active: false } }); // cụm mẫu của fixture: ngoài phạm vi thử
    const kv1 = await prisma.location.create({ data: { code: "KV1", name: "Khu vực 1", type: "CLUSTER" } });
    const a = await prisma.site.create({ data: { code: "QA-A", name: "Cụm Thử A", locationId: kv1.id } });
    const b = await prisma.site.create({ data: { code: "QA-B", name: "Cụm Thử B", locationId: kv1.id } });
    await prisma.siteProject.createMany({ data: [{ code: "P1", name: "Công trình Một - 2025", siteId: a.id }, { code: "P2", name: "Công trình Hai", siteId: b.id }, { code: "P3", name: "Công trình Ba - 2024", siteId: b.id }] });
    const p2 = await prisma.siteProject.findUniqueOrThrow({ where: { code: "P2" } });
    const p3 = await prisma.siteProject.findUniqueOrThrow({ where: { code: "P3" } });
    // Người thuộc cụm B, làm 2 công trình của B (kiêm nhiệm) → sau gộp cùng cụm A
    await prisma.user.update({ where: { id: f.emp.id }, data: { siteId: b.id, locationId: kv1.id, projects: { set: [{ id: p2.id }, { id: p3.id }] } } });
    await prisma.unitRep.create({ data: { unit: "SITE", unitId: b.id, userId: f.cht.id } });
    // Người chỉ gắn cụm B (chưa gắn công trình) → chuyển sang cụm nhận phần lớn công trình của B
    await prisma.user.update({ where: { id: f.empB.id }, data: { siteId: b.id, locationId: kv1.id, projects: { set: [] } } });
    // Phiếu KPI cụm B đã có số liệu (đã chốt)
    const sheetB = await prisma.siteKpiSheet.create({ data: { periodId: f.period.id, siteId: b.id, config: {}, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id, status: "FINALIZED" } });
    // Cụm cũ Q-OLD đổi mã theo file (khớp theo tên)
    const old = await prisma.site.create({ data: { code: "Q-OLD", name: "Cụm Thử C", locationId: kv1.id } });
    const rows = [
      ["I", "KHU VỰC I. THỬ"],
      [1, "QA-A", "Cụm Thử A", 4],
      ["1.1", null, "Công trình Một - 2025"], ["1.2", null, "Công trình Hai"], ["1.3", null, "Công trình Ba - 2026"], ["1.4", null, "Công trình Bốn mới"],
      [2, "QA-C", "Cụm Thử C", 0],
      ["TỔNG CỘNG: 1 khu vực · 2 cụm công trình"],
    ];
    expect((await previewSiteImport(f.adminA, await kpiFile(rows))).retired[0]).toMatchObject({ code: "QA-B", selected: false });
    const p = await previewSiteImport(f.adminA, await kpiFile(rows), { codes: "all" });
    expect(p.layout).toBe("kpi");
    expect(p.retired.map((x) => [x.code, x.people])).toEqual([["QA-B", 2]]);
    expect(p.areas[0].clusters[0].projects.map((x) => [x.code, x.matched])).toEqual([["P1", "exact"], ["P2", "exact"], ["P3", "loose"], ["QA-A-01", "new"]]);
    expect(p.areas[0].clusters[1]).toMatchObject({ code: "QA-C", renameFrom: "Q-OLD", action: "update" });

    expect(p.retired[0]).toMatchObject({ main: "QA-A", dataSheets: 1 });
    expect(p.errors.join()).toContain("phiếu KPI cụm của");
    expect(p.warnings.join()).toContain("QA-B → QA-A: 1 người chưa gắn công trình");
    const pd = await previewSiteImport(f.adminA, await kpiFile(rows), { codes: ["QA-B"], dropData: true });
    expect([pd.errors, pd.dropData, pd.warnings.join().includes("ĐÃ CÓ SỐ LIỆU")]).toEqual([[], true, true]);
    await expectCode(commitSiteImport(f.adminA, await kpiFile(rows), "kpi.xlsx", { codes: "all" }), "VALIDATION");
    const r = await commitSiteImport(f.adminA, await kpiFile(rows), "kpi.xlsx", { codes: ["QA-B"], dropData: true });
    expect(await prisma.siteKpiSheet.count({ where: { id: sheetB.id } })).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: f.empB.id } })).siteId).toBe(a.id);
    expect(r).toMatchObject({ retired: 1, projects: 4 });
    expect((await prisma.siteProject.findMany({ where: { siteId: a.id }, orderBy: { order: "asc" } })).map((x) => [x.code, x.name])).toEqual([["P1", "Công trình Một - 2025"], ["P2", "Công trình Hai"], ["P3", "Công trình Ba - 2026"], ["QA-A-01", "Công trình Bốn mới"]]);
    const emp = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id }, include: { projects: true } });
    expect([emp.siteId, emp.projects.map((x) => x.code).sort()]).toEqual([a.id, ["P2", "P3"]]);
    expect(await prisma.site.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ active: false });
    expect(await prisma.unitRep.count({ where: { unitId: b.id } })).toBe(0);
    expect((await prisma.site.findUniqueOrThrow({ where: { id: old.id } })).code).toBe("QA-C");
    // Nhập lại: không đổi, không còn cụm để ngừng dùng
    const again = await previewSiteImport(f.adminA, await kpiFile(rows), { codes: "all" });
    expect([again.areas[0].clusters.map((c) => c.action), again.retired.length]).toEqual([["same", "same"], 0]);
  });

  it("ngừng dùng: chặn khi còn người không có công trình trong file", async () => {
    const f = await buildFixture();
    const kv1 = await prisma.location.create({ data: { code: "KV1", name: "Khu vực 1", type: "CLUSTER" } });
    await prisma.site.update({ where: { id: f.site.id }, data: { active: false } });
    const b = await prisma.site.create({ data: { code: "QB-X", name: "Cụm bỏ", locationId: kv1.id } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { siteId: b.id, projects: { set: [] } } });
    const buf = await kpiFile([["I", "KHU VỰC I"], [1, "QB-Y", "Cụm giữ", 1], ["1.1", null, "Công trình Y"]]);
    expect((await previewSiteImport(f.adminA, buf, { codes: [] })).errors).toEqual([]); // không ngừng dùng → không chặn
    const p = await previewSiteImport(f.adminA, buf, { codes: ["QB-X"] });
    expect(p.errors.join()).toContain("QB-X (ngừng dùng): không có công trình nào trong file, còn 1 người");
    await expectCode(commitSiteImport(f.adminA, buf, "x.xlsx", { codes: ["QB-X"] }), "VALIDATION");
  });
});
