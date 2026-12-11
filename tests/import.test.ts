import { beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { buildTemplate, commitImport, previewImport, IMPORT_COLUMNS } from "@/server/services/importExcel";
import { createAccount, loginHistory } from "@/server/services/userCreate";
import { listAccounts, login } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeAll(async () => {
  f = await buildFixture({ open: false });
  await prisma.location.create({ data: { code: "MB", name: "Cụm miền Bắc", type: "CLUSTER" } });
});

/** File theo MẪU MỚI: STT | Họ và tên | ID đăng nhập | Chức vụ | Cấp bậc | Phòng ban | Vai trò | Ghi chú | Nơi làm việc */
async function xlsx(rows: (string | number | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Tài khoản");
  ws.addRow(IMPORT_COLUMNS.filter((c) => !("legacy" in c)).map((c) => c.header + (c.required ? " *" : "")));
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
/** File theo MẪU CŨ: Mã CBNV | Họ và tên | Email | Mã chức danh | Mã cấp bậc | Mã phòng ban | Mã nơi bố trí | Mã công trình | Vai trò bổ sung */
async function legacy(rows: (string | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("CBNV");
  ws.addRow(["Mã CBNV *", "Họ và tên *", "Email", "Mã chức danh *", "Mã cấp bậc *", "Mã phòng ban *", "Mã nơi bố trí (VP/Cụm) *", "Mã công trình", "Vai trò bổ sung (QL, BDH, CHOT, XEMBC)"]);
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("Nhập Excel – mẫu mới (7 trường + Ghi chú)", () => {
  it("File mẫu: đúng thứ tự cột, kèm hướng dẫn và các trang danh mục", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildTemplate()) as unknown as ArrayBuffer);
    const head = (wb.worksheets[0].getRow(1).values as string[]).slice(1);
    expect(head).toEqual(["STT", "Họ và tên *", "ID đăng nhập (email)", "Chức vụ *", "Cấp bậc", "Phòng ban *", "Vai trò", "Ghi chú", "Nơi làm việc (bỏ trống = Văn phòng)", "Công trình kiêm nhiệm (Mã CT:% thời gian)"]);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tài khoản", "Hướng dẫn", "DM Chức vụ", "DM Cấp bậc", "DM Phòng ban", "DM Nơi làm việc"]);
  });

  it("Ghi theo TÊN danh mục (không dấu/hoa thường đều được), vai trò tiếng Việt, ghi chú, nơi làm việc mặc định", async () => {
    const r = await previewImport(f.adminA, "moi.xlsx", await xlsx([
      [1, "Lê Văn Một", "levanmot", "kỹ sư", "B1", "phong ky thuat", "CBQL/BCH, Người chốt", "Kiêm nhiệm", ""],
      [2, "Lê Văn Hai", "levanhai@tanminhnhan.com.vn", "KS", "b1", "QL", "", "", "Công trình A"],
    ]));
    expect(r.rows.map((x) => x.errors)).toEqual([[], []]);
    const c = await commitImport(f.adminA, r.batchId);
    expect(c.credentials.map((x) => x.loginId)).toEqual(["levanmot", "levanhai"]);
    const u1 = await prisma.user.findUniqueOrThrow({ where: { email: "levanmot@tanminhnhan.com.vn" }, include: { roles: true } });
    expect(u1.roles.map((x) => x.role).sort()).toEqual(["FINALIZER", "MANAGER"]);
    expect(u1).toMatchObject({ note: "Kiêm nhiệm", departmentId: f.dA.id, locationId: f.vp.id, siteId: null });
    expect(u1.code).toMatch(/^NV\d{5}$/); // mã nội bộ tự sinh
    const u2 = await prisma.user.findUniqueOrThrow({ where: { email: "levanhai@tanminhnhan.com.vn" } });
    expect(u2).toMatchObject({ departmentId: f.dB.id, locationId: f.mt.id, siteId: f.site.id }); // công trình → cụm của nó
    // CBNV nhập từ Excel chỉ là danh sách được đánh giá → không đăng nhập được; bật "tài khoản đánh giá" thì được
    await expectCode(login("levanmot", c.credentials[0].tempPassword, "9.9.9.9"), "UNAUTHENTICATED");
    expect(u1.evaluator).toBe(false);
    await prisma.user.update({ where: { id: u1.id }, data: { evaluator: true } });
    expect((await login("levanmot", c.credentials[0].tempPassword, "9.9.9.9")).mustChangePassword).toBe(true);
    // Lô nhập không lưu mật khẩu; không ghi lại lần 2; chỉ quản trị
    const batch = await prisma.importBatch.findUniqueOrThrow({ where: { id: r.batchId } });
    expect(JSON.stringify(batch.rows)).not.toContain(c.credentials[0].tempPassword);
    await expectCode(commitImport(f.adminA, r.batchId), "VALIDATION");
    const r2 = await previewImport(f.adminA, "x.xlsx", await xlsx([[1, "Ba", "ba", "KS", "B1", "KT", "", "", ""]]));
    await expectCode(commitImport(await actorOf(f.tpA), r2.batchId), "FORBIDDEN");
  });

  it("Báo lỗi từng dòng: thiếu trường, email trùng trong file, không có trong danh mục, vai trò sai (email đã có → cập nhật, không lỗi)", async () => {
    await prisma.user.update({ where: { id: f.empVP.id }, data: { email: "da.co@tanminhnhan.com.vn" } });
    const r = await previewImport(f.adminA, "loi.xlsx", await xlsx([
      [1, "", "", "KS", "B1", "KT", "", "", ""],
      [2, "Trùng 1", "trung", "KS", "B1", "KT", "", "", ""],
      [3, "Trùng 2", "TRUNG@tanminhnhan.com.vn", "KS", "B1", "KT", "", "", ""],
      [4, "Đã có", "da.co", "KS", "B1", "KT", "", "", ""],
      [5, "Sai DM", "saidm", "Giám đốc vũ trụ", "Z9", "Phòng Không Tồn Tại", "Quản trị", "", "Công trình Z"],
    ]));
    const e = r.rows.map((x) => x.errors.join(" | "));
    expect(e[0]).toBe('Thiếu "Họ và tên"'); // ID đăng nhập không bắt buộc (người được đánh giá không đăng nhập)
    expect(e[1]).toBe("");
    expect(e[2]).toMatch(/Email trùng với dòng 3/);
    expect(e[3]).toBe("");
    expect(r.rows[3].action).toBe("update"); // email đã có → cập nhật người đó
    expect(e[4]).toMatch(/Chức vụ "Giám đốc vũ trụ" không có trong danh mục/);
    expect(e[4]).toMatch(/Cấp bậc "Z9"/);
    expect(e[4]).toMatch(/Phòng ban "Phòng Không Tồn Tại"/);
    expect(e[4]).toMatch(/Nơi làm việc "Công trình Z"/);
    expect(e[4]).toMatch(/Vai trò "Quản trị" không hợp lệ/); // không cấp quyền quản trị qua Excel
    await expectCode(commitImport(f.adminA, r.batchId), "VALIDATION");
    expect(await prisma.user.count({ where: { fullName: "Trùng 1" } })).toBe(0);
  });

  it("Bỏ trống Cấp bậc → lấy cấp mặc định của chức vụ; chức vụ chưa gắn cấp → báo lỗi", async () => {
    const g2c = await prisma.grade.create({ data: { code: "2C", name: "Ban Điều hành", level: 60 } });
    const tp = await prisma.position.create({ data: { code: "TP", name: "Trưởng phòng", defaultGradeId: g2c.id } });
    const r = await previewImport(f.adminA, "cap.xlsx", await xlsx([
      [1, "Trưởng A", "truonga", "Trưởng phòng", "", "KT", "", "", ""],
      [2, "Kỹ sư B", "kysub", "Kỹ sư", "", "KT", "", "", ""],
    ]));
    expect(r.rows[0].errors).toEqual([]);
    expect(r.rows[0].data.grade).toBe("2C");
    expect(r.rows[1].errors.join()).toMatch(/chưa gắn cấp mặc định/);
    const ok = await previewImport(f.adminA, "cap2.xlsx", await xlsx([[1, "Trưởng A", "truonga", "Trưởng phòng", "", "KT", "", "", ""]]));
    await commitImport(f.adminA, ok.batchId);
    expect((await prisma.user.findUniqueOrThrow({ where: { email: "truonga@tanminhnhan.com.vn" } })).gradeId).toBe(g2c.id);
    expect(tp.defaultGradeId).toBe(g2c.id);
  });

  it("Đọc được file mẫu CŨ (cột mã)", async () => {
    const r = await previewImport(f.adminA, "cu.xlsx", await legacy([
      ["cu01", "Người cũ", "nguoicu", "KS", "B1", "KT", "MT", "CT-A", "QL, CHOT"],
      ["CU02", "Sai cụm", "saicum", "KS", "B1", "KT", "MB", "CT-A", ""],
    ]));
    expect(r.rows[0].errors).toEqual([]);
    expect(r.rows[1].errors.join()).toMatch(/không thuộc/);
  });
});

describe("Thêm tài khoản thủ công & danh sách", () => {
  it("Tạo thủ công: ID → email công ty, mặc định Văn phòng, mật khẩu tạm 1 lần; chặn trùng", async () => {
    const c = await createAccount(f.adminA, { fullName: "Thủ Công", email: "thucong", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, roles: ["MANAGER"], note: "Mới vào" });
    expect(c.loginId).toBe("thucong");
    const u = await prisma.user.findUniqueOrThrow({ where: { email: "thucong@tanminhnhan.com.vn" }, include: { roles: true } });
    expect(u).toMatchObject({ locationId: f.vp.id, note: "Mới vào", isTempPassword: true });
    expect(u.roles.map((x) => x.role)).toEqual(["MANAGER"]);
    await expectCode(createAccount(f.adminA, { fullName: "Trùng", email: "THUCONG", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, roles: [] }), "VALIDATION");
    await expectCode(createAccount(await actorOf(f.tpA), { fullName: "X", email: "x", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, roles: [] }), "FORBIDDEN");
    // Công trình phải thuộc nơi làm việc đã chọn
    await expectCode(createAccount(f.adminA, { fullName: "Y", email: "y", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.vp.id, siteId: f.site.id, roles: [] }), "VALIDATION");

    await login("thucong", c.tempPassword, "4.3.2.1");
    await expectCode(login("thucong", "sai", "4.3.2.1"), "UNAUTHENTICATED");
    const h = await loginHistory(f.adminA, u.id);
    expect(h.map((x) => [x.label, x.ok])).toEqual([["Đăng nhập sai", false], ["Đăng nhập", true]]);
    expect(h[0].ip).toBe("4.3.2.1");
    await expectCode(loginHistory(await actorOf(f.tpA), u.id), "FORBIDDEN");

    const list = await listAccounts(f.adminA, { search: "thucong" });
    expect(list.rows.map((x) => [x.fullName, x.loginId, x.position, x.grade, x.note])).toEqual([["Thủ Công", "thucong", "Kỹ sư", "B1", "Mới vào"]]);
  });
});
