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
    await createAccount(f.adminA, { fullName: "Người Một", email: "nguoimot", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, projectIds: [p1.id], roles: [] });
    const one = await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoimot@" } }, include: { projects: true } });
    expect(one).toMatchObject({ siteId: f.site.id, locationId: f.mt.id });
    expect(one.projects.map((x) => x.id)).toEqual([p1.id]);
    await expectCode(createAccount(f.adminA, { fullName: "Sai", email: "sai", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, siteId: s2.id, projectIds: [p1.id], roles: [] }), "VALIDATION");

    // Nhập Excel: cột Nơi làm việc ghi Mã CT; ghi lại lần 2 vẫn đúng (không rơi về Văn phòng)
    const r = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Người Hai", "nguoihai", "KS", "B1", "KT", "", "", "p-2"]]));
    expect(r.rows[0].errors).toEqual([]);
    await commitImport(f.adminA, r.batchId);
    const p2 = await prisma.siteProject.findUniqueOrThrow({ where: { code: "P-2" } });
    const two = await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoihai@" } }, include: { projects: true } });
    expect(two).toMatchObject({ siteId: f.site.id, locationId: f.mt.id });
    expect(two.projects.map((x) => x.id)).toEqual([p2.id]);
    const same = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Người Hai", "nguoihai", "KS", "B1", "KT", "", "", "P-2"]]));
    expect(same.rows[0].action).toBe("same");

    // Lưu lại danh sách (đổi tên) → người vẫn gắn công trình
    await prisma.$transaction((tx) => syncSiteProjects(tx, f.site, [{ code: "P-1", name: "Công trình 1 (đổi tên)" }, { code: "P-2", name: "Công trình 2" }]));
    expect((await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoimot@" } }, include: { projects: true } })).projects.map((x) => x.id)).toEqual([p1.id]);
    // Bỏ công trình còn người → chặn
    await expectCode(prisma.$transaction((tx) => syncSiteProjects(tx, f.site, [{ code: "P-2", name: "Công trình 2" }])), "VALIDATION");
    // Chuyển công trình sang cụm khác → người đổi cụm theo
    await prisma.$transaction((tx) => syncSiteProjects(tx, s2, [{ code: "P-1", name: "Công trình 1" }]));
    expect(await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "nguoimot@" } } })).toMatchObject({ siteId: s2.id });
  });

  it("kiêm nhiệm nhiều công trình (cùng hoặc khác cụm) + trọng số % qua Excel; không chuyển được công trình của người kiêm nhiệm", async () => {
    const f = await buildFixture({ open: false });
    const s2 = await prisma.site.create({ data: { code: "CT-B", name: "Cụm B", locationId: f.mt.id } });
    await prisma.$transaction(async (tx) => {
      await syncSiteProjects(tx, f.site, [{ code: "A-1", name: "CT A1" }, { code: "A-2", name: "CT A2" }, { code: "A-3", name: "CT A3" }]);
      await syncSiteProjects(tx, s2, [{ code: "B-1", name: "CT B1" }]);
    });
    // Nơi làm việc = cụm, kiêm nhiệm 2 công trình
    const r = await previewImport(f.adminA, "x.xlsx", await xlsx([
      [1, "Kiêm Một", "kiemmot", "KS", "B1", "KT", "", "", "CT-A", "A-1, a-2"],
      [2, "Kiêm Hai", "kiemhai", "KS", "B1", "KT", "", "", "A-1", "A-3"],
      [3, "Khác Cụm", "khaccum", "KS", "B1", "KT", "", "", "A-1", "B-1"],
      [4, "Sai Cụm", "saicum", "KS", "B1", "KT", "", "", "CT-B", "A-2"],
      [5, "Trọng Số", "trongso", "KS", "B1", "KT", "", "", "A-1:70", "B-1:30"],
      [6, "Vượt Số", "vuotso", "KS", "B1", "KT", "", "", "A-1", "A-2:80; B-1 (30%)"],
    ]));
    expect(r.rows[0].errors).toEqual([]);
    expect(r.rows[1].errors).toEqual([]);
    expect(r.rows[2].errors).toEqual([]); // khác cụm: được (mỗi cụm 1 phần đánh giá)
    expect(r.rows[3].errors.join()).toContain("thuộc cụm");
    expect(r.rows[4].errors).toEqual([]);
    expect(r.rows[5].errors.join()).toContain("vượt 100%");
    const w = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Trọng Số", "trongso", "KS", "B1", "KT", "", "", "A-1:70", "B-1:30"]]));
    await commitImport(f.adminA, w.batchId);
    const ts = await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "trongso@" } }, include: { projects: { orderBy: { code: "asc" } } } });
    expect([ts.siteId, ts.projects.map((x) => x.code), ts.projectWeights]).toEqual([f.site.id, ["A-1", "B-1"], { [ts.projects[0].id]: 70, [ts.projects[1].id]: 30 }]);
    // Đổi trọng số qua Excel → "cập nhật"
    const w2 = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Trọng Số", "trongso", "KS", "B1", "KT", "", "", "A-1:60", "B-1:40"]]));
    expect([w2.rows[0].action, w2.rows[0].changes]).toEqual(["update", ["Trọng số kiêm nhiệm"]]);
    const ok = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Kiêm Một", "kiemmot", "KS", "B1", "KT", "", "", "CT-A", "A-1, a-2"], [2, "Kiêm Hai", "kiemhai", "KS", "B1", "KT", "", "", "A-1", "A-3"]]));
    await commitImport(f.adminA, ok.batchId);
    const u = await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "kiemmot@" } }, include: { projects: { orderBy: { code: "asc" } } } });
    expect(u.siteId).toBe(f.site.id);
    expect(u.projects.map((x) => x.code)).toEqual(["A-1", "A-2"]);
    const u2 = await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "kiemhai@" } }, include: { projects: { orderBy: { code: "asc" } } } });
    expect(u2.projects.map((x) => x.code)).toEqual(["A-1", "A-3"]);
    // Nhập lại y nguyên: không đổi; bỏ cột kiêm nhiệm → cập nhật về 1 công trình
    const same = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Kiêm Hai", "kiemhai", "KS", "B1", "KT", "", "", "A-3", "A-1"]]));
    expect(same.rows[0].action).toBe("same");
    // Thêm tay kiêm nhiệm khác cụm: được; trọng số sai → chặn
    const [a1, b1] = await Promise.all([prisma.siteProject.findUniqueOrThrow({ where: { code: "A-1" } }), prisma.siteProject.findUniqueOrThrow({ where: { code: "B-1" } })]);
    await expectCode(createAccount(f.adminA, { fullName: "X", email: "xx", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, projectIds: [a1.id, b1.id], projectWeights: { [a1.id]: 90, [b1.id]: 20 }, roles: [] }), "VALIDATION");
    await createAccount(f.adminA, { fullName: "X", email: "xx", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, projectIds: [a1.id, b1.id], roles: [] });
    // Chuyển A-2 sang cụm B khi người kiêm nhiệm A-1 + A-2 → chặn
    await expectCode(prisma.$transaction((tx) => syncSiteProjects(tx, s2, [{ code: "B-1", name: "CT B1" }, { code: "A-2", name: "CT A2" }])), "VALIDATION");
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

describe("Đợt dùng KPI cá nhân theo chức danh", () => {
  it("kiểm tra đợt: cảnh báo cụm chưa có đại diện và chức danh chưa gắn chức vụ (không cần phân công trước)", async () => {
    const { validatePeriod } = await import("@/server/services/periods");
    const f = await buildFixture({ open: false });
    const tpl = await prisma.bchKpiTemplate.findFirstOrThrow({ where: { code: "B4" } });
    const chtPos = await prisma.position.create({ data: { code: "CHT-KPI", name: "Chỉ huy trưởng KPI", bchTitleNo: 4 } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: chtPos.id } }); // emp thuộc phòng A (đối tượng đợt)
    await prisma.period.update({ where: { id: f.period.id }, data: { bchKpiTemplateId: tpl.id } });
    await prisma.unitRep.deleteMany({ where: { unit: "SITE" } });
    const { issues, ok } = await validatePeriod(f.period.id);
    expect(ok).toBe(true); // chỉ cảnh báo
    const msgs = issues.map((i) => `${i.message} ${i.ref ?? ""}`).join("\n");
    expect(msgs).toContain("cụm chưa có đại diện (Cấp 1)"); // đại diện cụm đề xuất trong đợt — không cần phân công trước
    expect(msgs).toContain("32 chức danh chưa gắn chức vụ");
  });
});
