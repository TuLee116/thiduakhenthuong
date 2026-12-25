import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { buildTemplate, commitImport, previewImport, IMPORT_COLUMNS } from "@/server/services/importExcel";
import { applyPositionDefaults } from "@/server/services/userCreate";
import { buildFixture } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture({ open: false }); });

async function xlsx(rows: (string | number | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Tài khoản");
  ws.addRow(IMPORT_COLUMNS.filter((c) => !("legacy" in c)).map((c) => c.header));
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const rolesOf = async (email: string) => (await prisma.user.findUniqueOrThrow({ where: { email }, include: { roles: true } })).roles.map((r) => r.role).sort();

describe("Nhập Excel — cập nhật theo email + vai trò mặc định theo chức vụ", () => {
  it("Khai lần đầu tạo mới; lần sau cùng email → cập nhật nơi làm việc, phòng ban, vai trò; không cấp lại mật khẩu", async () => {
    const r1 = await previewImport(f.adminA, "lan1.xlsx", await xlsx([[1, "Phạm Một", "phammot", "KS", "B1", "KT", "Người chốt", "Ghi chú 1", ""]]));
    expect(r1.summary).toEqual({ create: 1, update: 0, same: 0 });
    const c1 = await commitImport(f.adminA, r1.batchId);
    const email = "phammot@tanminhnhan.com.vn";
    const before = await prisma.user.findUniqueOrThrow({ where: { email } });

    // Lần 2: chuyển ra công trình, đổi phòng, vai trò bỏ trống = giữ nguyên, ghi chú bỏ trống = giữ
    const r2 = await previewImport(f.adminA, "lan2.xlsx", await xlsx([[1, "Phạm Một", "phammot", "KS", "B1", "QL", "", "", "Công trình A"]]));
    expect(r2.summary).toEqual({ create: 0, update: 1, same: 0 });
    expect(r2.rows[0].changes).toEqual(["Phòng ban", "Nơi làm việc"]);
    const c2 = await commitImport(f.adminA, r2.batchId);
    expect([c2.created, c2.updated, c2.credentials.length]).toEqual([0, 1, 0]);
    const after = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(after).toMatchObject({ id: before.id, code: before.code, passwordHash: before.passwordHash, departmentId: f.dB.id, locationId: f.mt.id, siteId: f.site.id, note: "Ghi chú 1" });
    expect(await rolesOf(email)).toEqual(["FINALIZER"]);
    expect(c1.credentials).toHaveLength(1);

    // Lần 3: ghi CBNV = gỡ hết vai trò (phạm vi đi kèm cũng gỡ); nhập lại y hệt → không đổi
    const r3 = await previewImport(f.adminA, "lan3.xlsx", await xlsx([[1, "Phạm Một", "phammot", "KS", "B1", "QL", "CBNV", "", "Công trình A"]]));
    expect(r3.rows[0].changes).toEqual(["Vai trò"]);
    await commitImport(f.adminA, r3.batchId);
    expect(await rolesOf(email)).toEqual([]);
    const r4 = await previewImport(f.adminA, "lan4.xlsx", await xlsx([[1, "Phạm Một", "phammot", "KS", "B1", "QL", "", "", "Công trình A"]]));
    expect(r4.summary).toEqual({ create: 0, update: 0, same: 1 });
  });

  it("Vai trò mặc định của chức vụ: tự cộng khi nhập; lưu chức vụ cấp bổ sung cho người đang giữ (chỉ thêm, không gỡ)", async () => {
    await prisma.position.create({ data: { code: "CHT", name: "Chỉ huy trưởng", defaultGradeId: f.grade.id, defaultRoles: [Role.MANAGER] } });
    const r = await previewImport(f.adminA, "cht.xlsx", await xlsx([
      [1, "CHT Mới", "chtmoi", "Chỉ huy trưởng", "", "KT", "", "", "Công trình A"],
      [2, "CHT Chốt", "chtchot", "CHT", "", "KT", "Người chốt", "", "Công trình A"],
    ]));
    expect(r.rows.map((x) => x.errors)).toEqual([[], []]);
    await commitImport(f.adminA, r.batchId);
    expect(await rolesOf("chtmoi@tanminhnhan.com.vn")).toEqual(["MANAGER"]);
    expect(await rolesOf("chtchot@tanminhnhan.com.vn")).toEqual(["FINALIZER", "MANAGER"]);

    // Người đang giữ chức vụ Kỹ sư (fixture) — gắn mặc định Người chốt cho Kỹ sư → tất cả được cấp bổ sung
    const holders = await prisma.user.count({ where: { positionId: f.pos.id } });
    const added = await prisma.$transaction((tx) => applyPositionDefaults(tx, f.pos.id, [Role.FINALIZER, Role.REPORT_VIEWER]));
    const withFin = await prisma.userRole.count({ where: { role: Role.FINALIZER, user: { positionId: f.pos.id } } });
    expect(withFin).toBe(holders); // Xem báo cáo cần phạm vi → không gán mặc định
    expect(added).toBeGreaterThan(0);
    expect(await prisma.userRole.count({ where: { role: Role.REPORT_VIEWER, user: { positionId: f.pos.id } } })).toBe(await prisma.userRole.count({ where: { role: Role.REPORT_VIEWER, userId: f.viewer.id } }));
  });

  it("Tải danh sách hiện có → nhập lại nguyên trạng: mọi dòng 'Không đổi', không lỗi", async () => {
    for (const u of await prisma.user.findMany()) await prisma.user.update({ where: { id: u.id }, data: { email: `${u.code.toLowerCase()}@tanminhnhan.com.vn`, note: u.code === "EMP" ? "Có ghi chú" : null } });
    await prisma.user.update({ where: { id: f.empB.id }, data: { active: false } }); // tài khoản khóa không xuất
    const buf = await buildTemplate(true);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const n = await prisma.user.count({ where: { active: true } });
    expect(wb.worksheets[0].rowCount - 1).toBe(n);
    const r = await previewImport(f.adminA, "danh-sach-cbnv.xlsx", buf);
    expect(r.rows.filter((x) => x.errors.length).map((x) => [x.data.email, x.errors])).toEqual([]);
    expect(r.summary).toEqual({ create: 0, update: 0, same: n });
  });
  it("Người được đánh giá không cần email: tạo mới không cấp mật khẩu; nhập lại theo họ tên → cập nhật; trùng tên báo lỗi", async () => {
    const r1 = await previewImport(f.adminA, "ds1.xlsx", await xlsx([[1, "Lê Văn Đánh Giá", "", "KS", "B1", "KT", "", "", ""], [2, "Trần Thị Hai", "", "KS", "B1", "KT", "", "", "Công trình A"]]));
    expect(r1).toMatchObject({ errorCount: 0, summary: { create: 2, update: 0, same: 0 } });
    const c1 = await commitImport(f.adminA, r1.batchId);
    expect(c1).toMatchObject({ created: 2, credentials: [] });
    const u = await prisma.user.findFirstOrThrow({ where: { fullName: "Lê Văn Đánh Giá" } });
    expect(u).toMatchObject({ email: null, passwordHash: null, evaluator: false });

    // Nhập lại (không email) → nhận ra theo họ tên (không phân biệt hoa thường/dấu cách), cập nhật phòng ban
    const r2 = await previewImport(f.adminA, "ds2.xlsx", await xlsx([[1, "lê văn đánh giá", "", "KS", "B1", "QL", "", "", ""], [2, "Trần Thị Hai", "", "KS", "B1", "KT", "", "", "Công trình A"]]));
    expect(r2).toMatchObject({ errorCount: 0, summary: { create: 0, update: 1, same: 1 } });
    await commitImport(f.adminA, r2.batchId);
    expect(await prisma.user.count({ where: { fullName: { in: ["Lê Văn Đánh Giá", "lê văn đánh giá"] } } })).toBe(1);

    // Bổ sung email cho người đã có (chưa có email) → cập nhật đúng người, điền email, không tạo người trùng
    const r2b = await previewImport(f.adminA, "ds2b.xlsx", await xlsx([[1, "Lê Văn Đánh Giá", "levandanhgia", "KS", "B1", "QL", "", "", ""]]));
    expect(r2b).toMatchObject({ errorCount: 0, summary: { create: 0, update: 1 } });
    expect(r2b.rows[0].changes).toContain("Thêm email");
    await commitImport(f.adminA, r2b.batchId);
    expect(await prisma.user.findMany({ where: { fullName: { in: ["Lê Văn Đánh Giá", "lê văn đánh giá"] } }, select: { id: true, email: true } })).toEqual([{ id: u.id, email: "levandanhgia@tanminhnhan.com.vn" }]);

    // Trùng tên trong file → lỗi; trùng tên trong hệ thống → phải ghi Mã CBNV
    const r3 = await previewImport(f.adminA, "ds3.xlsx", await xlsx([[1, "Trần Thị Hai", "", "KS", "B1", "KT", "", "", ""], [2, "Trần Thị Hai", "", "KS", "B1", "KT", "", "", ""]]));
    expect(r3.rows[1].errors.join()).toContain("trùng với dòng 2");
    await prisma.user.create({ data: { code: "TRUNG1", fullName: "Trần Thị Hai", positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId, locationId: u.locationId } });
    const r4 = await previewImport(f.adminA, "ds4.xlsx", await xlsx([[1, "Trần Thị Hai", "", "KS", "B1", "KT", "", "", ""]]));
    expect(r4.rows[0].errors.join()).toContain("cùng tên");

    // Khác dấu là KHÁC người (Vĩnh ≠ Vinh, Thường ≠ Thương, Thành ≠ Thanh)
    const r5 = await previewImport(f.adminA, "ds5.xlsx", await xlsx([[1, "Nhan Đình Vĩnh", "", "KS", "B1", "KT", "", "", ""], [2, "Nhan Đình Vinh", "", "KS", "B1", "KT", "", "", ""], [3, "Nguyễn Văn Thường", "", "KS", "B1", "KT", "", "", ""], [4, "Nguyễn Văn Thương", "", "KS", "B1", "KT", "", "", ""]]));
    expect(r5).toMatchObject({ errorCount: 0, summary: { create: 4 } });
  });
});
