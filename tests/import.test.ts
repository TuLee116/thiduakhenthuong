import { beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { buildTemplate, commitImport, previewImport, IMPORT_COLUMNS } from "@/server/services/importExcel";
import { login } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeAll(async () => {
  f = await buildFixture({ open: false });
  await prisma.location.create({ data: { code: "MB", name: "Cụm miền Bắc", type: "CLUSTER" } });
});

async function xlsx(rows: (string | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("CBNV");
  // Thứ tự cột theo file mẫu cũ (Mã CBNV, Họ tên, Email…) — kiểm tra luôn khả năng đọc file cũ
  ws.addRow(["Mã CBNV *", "Họ và tên *", "Email", "Mã chức danh *", "Mã cấp bậc *", "Mã phòng ban *", "Mã nơi bố trí (VP/Cụm) *", "Mã công trình", "Vai trò bổ sung (QL, BDH, CHOT, XEMBC)"]);
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("Nhập Excel", () => {
  it("File mẫu đọc lại được và có đủ cột", async () => {
    const buf = await buildTemplate();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets[0].getRow(1).cellCount).toBe(IMPORT_COLUMNS.length);
  });

  it("Báo lỗi từng dòng: mã trùng trong file, mã đã tồn tại, sai đơn vị, công trình không thuộc cụm", async () => {
    const buf = await xlsx([
      ["NEW1", "Người mới 1", "a@x.vn", "KS", "B1", "KT", "MT", "CT-A", "QL"],
      ["NEW1", "Trùng mã", "", "KS", "B1", "KT", "VP", "", ""],
      ["EMP", "Mã đã có", "", "KS", "B1", "KT", "VP", "", ""],
      ["NEW2", "Sai phòng", "", "KS", "B1", "SAI", "VP", "", ""],
      ["NEW3", "Sai công trình", "", "KS", "B1", "KT", "MB", "CT-A", ""],
      ["NEW4", "", "email sai", "KS", "B1", "KT", "VP", "", "ADMIN"],
    ]);
    const r = await previewImport(f.adminA, "test.xlsx", buf);
    expect(r.total).toBe(6);
    expect(r.errorCount).toBe(5);
    const err = (i: number) => r.rows[i].errors.join(" | ");
    expect(r.rows[0].errors).toEqual([]);
    expect(err(1)).toMatch(/trùng với dòng 2/);
    expect(err(2)).toMatch(/đã tồn tại/);
    expect(err(3)).toMatch(/phòng ban "SAI"/);
    expect(err(4)).toMatch(/không thuộc/);
    expect(err(5)).toMatch(/Họ và tên/);
    expect(err(5)).toMatch(/Email/);
    expect(err(5)).toMatch(/Vai trò "ADMIN"/); // không cấp quyền quản trị qua Excel
    await expectCode(commitImport(f.adminA, r.batchId), "VALIDATION");
    expect(await prisma.user.count({ where: { code: "NEW1" } })).toBe(0);
  });

  it("Ghi khi hợp lệ: tạo tài khoản, mã tạm hiển thị 1 lần, đăng nhập phải đổi mật khẩu", async () => {
    const buf = await xlsx([
      ["new10", "Người mới 10", "New10@CongTy.vn", "KS", "B1", "KT", "MT", "CT-A", "QL, CHOT"],
      ["NEW11", "Người mới 11", "new11@congty.vn", "KS", "B1", "QL", "VP", "", ""],
    ]);
    const r = await previewImport(f.adminA, "ok.xlsx", buf);
    expect(r.errorCount).toBe(0);
    await expectCode(commitImport(await actorOf(f.tpA), r.batchId), "FORBIDDEN");
    const c = await commitImport(f.adminA, r.batchId);
    expect(c.created).toBe(2);
    expect(c.credentials[0].code).toBe("NEW10");
    const u = await prisma.user.findUniqueOrThrow({ where: { code: "NEW10" }, include: { roles: true } });
    expect(u.roles.map((x) => x.role).sort()).toEqual(["FINALIZER", "MANAGER"]);
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    expect(c.credentials[0].email).toBe("new10@congty.vn");
    const l = await login("new10@congty.vn", c.credentials[0].tempPassword, "9.9.9.9");
    expect(l.mustChangePassword).toBe(true);
    await expectCode(commitImport(f.adminA, r.batchId), "VALIDATION"); // không ghi lại lần 2
    // Lô nhập không lưu mật khẩu
    const batch = await prisma.importBatch.findUniqueOrThrow({ where: { id: r.batchId } });
    expect(JSON.stringify(batch.rows)).not.toContain(c.credentials[0].tempPassword);
  });

  it("Đăng nhập bằng email: email bắt buộc, không trùng; không có Mã CBNV → tự sinh mã", async () => {
    await prisma.user.update({ where: { id: f.empVP.id }, data: { email: "da.co@congty.vn" } });
    const bad = await previewImport(f.adminA, "e.xlsx", await xlsx([
      ["", "Không email", "", "KS", "B1", "KT", "VP", "", ""],
      ["", "Trùng 1", "trung@congty.vn", "KS", "B1", "KT", "VP", "", ""],
      ["", "Trùng 2", "TRUNG@congty.vn", "KS", "B1", "KT", "VP", "", ""],
      ["", "Đã có", "Da.Co@congty.vn", "KS", "B1", "KT", "VP", "", ""],
    ]));
    expect(bad.rows.map((x) => x.errors.join(" | "))).toEqual([
      expect.stringMatching(/Thiếu "Email/),
      "",
      expect.stringMatching(/Email trùng với dòng 3/),
      expect.stringMatching(/Email đã tồn tại/),
    ]);

    const ok = await previewImport(f.adminA, "ok.xlsx", await xlsx([
      ["", "Không mã 1", "a1@congty.vn", "KS", "B1", "KT", "VP", "", ""],
      ["", "Không mã 2", "a2@congty.vn", "KS", "B1", "KT", "VP", "", ""],
    ]));
    expect(ok.errorCount).toBe(0);
    const c = await commitImport(f.adminA, ok.batchId);
    expect(c.credentials.map((x) => [x.email, x.code])).toEqual([["a1@congty.vn", "NV00001"], ["a2@congty.vn", "NV00002"]]);
    expect((await login("A1@CongTy.vn ", c.credentials[0].tempPassword, "8.8.8.8")).mustChangePassword).toBe(true);
    await expectCode(login("a2@congty.vn", "sai-mat-khau", "8.8.8.8"), "UNAUTHENTICATED");
  });

  it("Đuôi email công ty mặc định: nhập tiền tố → tự thêm @tanminhnhan.com.vn; đăng nhập bằng ID", async () => {
    const r = await previewImport(f.adminA, "id.xlsx", await xlsx([
      ["", "Người A", " Test ", "KS", "B1", "KT", "VP", "", ""],
      ["", "Người B", "ngoai@gmail.com", "KS", "B1", "KT", "VP", "", ""],
      ["", "Trùng A", "test@TanMinhNhan.com.vn", "KS", "B1", "KT", "VP", "", ""],
    ]));
    expect(r.rows.map((x) => x.data.email)).toEqual(["test@tanminhnhan.com.vn", "ngoai@gmail.com", "test@tanminhnhan.com.vn"]);
    expect(r.rows[2].errors.join()).toMatch(/Email trùng với dòng 2/);

    const ok = await previewImport(f.adminA, "id2.xlsx", await xlsx([["", "Người A", "test", "KS", "B1", "KT", "VP", "", ""]]));
    const c = await commitImport(f.adminA, ok.batchId);
    expect(c.credentials[0]).toMatchObject({ email: "test@tanminhnhan.com.vn", loginId: "test" });
    const pw = c.credentials[0].tempPassword;
    for (const id of ["test", " TEST ", "test@tanminhnhan.com.vn"]) expect((await login(id, pw, "7.7.7.7")).mustChangePassword).toBe(true);
    await expectCode(login("test@khac.vn", pw, "7.7.7.8"), "UNAUTHENTICATED");
  });
});
