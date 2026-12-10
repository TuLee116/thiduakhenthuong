import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { commitImport, IMPORT_COLUMNS, previewImport } from "@/server/services/importExcel";
import { createAccount } from "@/server/services/userCreate";
import { syncSiteProjects } from "@/server/services/site-projects";
import { bindTitlesToPositions } from "@/server/services/bch-kpi";
import { buildFixture, expectCode } from "./helpers";

async function xlsx(rows: (string | number | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Tài khoản");
  ws.addRow(IMPORT_COLUMNS.filter((c) => !("legacy" in c)).map((c) => c.header + (c.required ? " *" : "")));
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("Nơi làm việc chi tiết tới Công trình", () => {
  it("tạo tài khoản / nhập Excel theo Mã CT → cụm + khu vực theo công trình; sửa danh sách không mất người; bỏ công trình còn người bị chặn", async () => {
    const f = await buildFixture({ open: false });
    const s2 = await prisma.site.create({ data: { code: "CT-B", name: "Cụm B", locationId: f.mt.id } });
    await prisma.$transaction((tx) => syncSiteProjects(tx, f.site, [{ code: "P-1", name: "Công trình 1" }, { code: "P-2", name: "Công trình 2", parts: "Tòa A; Tòa B" }]));
    const p1 = await prisma.siteProject.findUniqueOrThrow({ where: { code: "P-1" } });

    // Thêm tay: chọn công trình → cụm/khu vực tự theo
    await createAccount(f.adminA, { fullName: "Người Một", email: "nguoimot", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, projectId: p1.id, roles: [] });
    expect(await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoimot@" } } })).toMatchObject({ projectId: p1.id, siteId: f.site.id, locationId: f.mt.id });
    await expectCode(createAccount(f.adminA, { fullName: "Sai", email: "sai", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, siteId: s2.id, projectId: p1.id, roles: [] }), "VALIDATION");

    // Nhập Excel: cột Nơi làm việc ghi Mã CT; ghi lại lần 2 vẫn đúng (không rơi về Văn phòng)
    const r = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Người Hai", "nguoihai", "KS", "B1", "KT", "", "", "p-2"]]));
    expect(r.rows[0].errors).toEqual([]);
    await commitImport(f.adminA, r.batchId);
    const p2 = await prisma.siteProject.findUniqueOrThrow({ where: { code: "P-2" } });
    expect(await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoihai@" } } })).toMatchObject({ projectId: p2.id, siteId: f.site.id, locationId: f.mt.id });
    const same = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Người Hai", "nguoihai", "KS", "B1", "KT", "", "", "P-2"]]));
    expect(same.rows[0].action).toBe("same");

    // Lưu lại danh sách (đổi tên) → người vẫn gắn công trình
    await prisma.$transaction((tx) => syncSiteProjects(tx, f.site, [{ code: "P-1", name: "Công trình 1 (đổi tên)" }, { code: "P-2", name: "Công trình 2" }]));
    expect((await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoimot@" } } })).projectId).toBe(p1.id);
    // Bỏ công trình còn người → chặn
    await expectCode(prisma.$transaction((tx) => syncSiteProjects(tx, f.site, [{ code: "P-2", name: "Công trình 2" }])), "VALIDATION");
    // Chuyển công trình sang cụm khác → người đổi cụm theo
    await prisma.$transaction((tx) => syncSiteProjects(tx, s2, [{ code: "P-1", name: "Công trình 1" }]));
    expect(await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoimot@" } } })).toMatchObject({ projectId: p1.id, siteId: s2.id });
  });

  it("gắn chức vụ cho 33 chức danh KPI: tự gắn theo tên, tạo chức vụ còn thiếu (không trùng)", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.bchKpiTemplate.findFirstOrThrow({ where: { code: "B4" } });
    await prisma.grade.create({ data: { code: "2A", name: "Cấp 2A", level: 90 } });
    const gs = await prisma.position.create({ data: { code: "GS", name: "Giám sát" } });
    // Đã có chức vụ cùng tên khác hoa/thường nhưng đang gắn chức danh khác → không tạo trùng
    await prisma.position.create({ data: { code: "GDDA", name: "GIÁM ĐỐC DỰ ÁN", bchTitleNo: 3 } });
    const a = await bindTitlesToPositions(f.adminA, tpl.id, "auto");
    expect(a.auto).toBe(1);
    expect((await prisma.position.findUniqueOrThrow({ where: { id: gs.id } })).bchTitleNo).toBe(8);
    const c = await bindTitlesToPositions(f.adminA, tpl.id, "create");
    expect(c.created).toBe(30); // 33 − Giám sát (gắn theo tên) − Quản lý dự án (GDDA đang giữ) − Giám đốc dự án (trùng tên, bỏ qua)
    expect(c.skipped.join()).toContain("2. Giám đốc dự án");
    expect(await prisma.position.count({ where: { name: { equals: "Giám đốc dự án", mode: "insensitive" } } })).toBe(1);
    const gddh = await prisma.position.findFirstOrThrow({ where: { bchTitleNo: 1 }, include: { defaultGrade: true } });
    expect(gddh).toMatchObject({ code: "CD01", name: "Giám đốc điều hành" });
    expect(gddh.defaultGrade?.code).toBe("2A");
    expect((await bindTitlesToPositions(f.adminA, tpl.id, "create")).created).toBe(0); // chạy lại không tạo trùng
    expect(await prisma.position.count({ where: { bchTitleNo: { not: null } } })).toBe(32); // chức danh 2 chờ gắn tay
  });
});
