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
    expect(p2.warnings.join()).toContain("KVY-1 đang thuộc cụm TC02");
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
