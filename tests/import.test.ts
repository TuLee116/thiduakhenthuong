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
  ws.addRow(IMPORT_COLUMNS.map((c) => c.header + (c.required ? " *" : "")));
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
      ["NEW4", "", "email-sai", "KS", "B1", "KT", "VP", "", "ADMIN"],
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
      ["new10", "Người mới 10", "", "KS", "B1", "KT", "MT", "CT-A", "QL, CHOT"],
      ["NEW11", "Người mới 11", "", "KS", "B1", "QL", "VP", "", ""],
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
    const l = await login("NEW10", c.credentials[0].tempPassword, "9.9.9.9");
    expect(l.mustChangePassword).toBe(true);
    await expectCode(commitImport(f.adminA, r.batchId), "VALIDATION"); // không ghi lại lần 2
    // Lô nhập không lưu mật khẩu
    const batch = await prisma.importBatch.findUniqueOrThrow({ where: { id: r.batchId } });
    expect(JSON.stringify(batch.rows)).not.toContain(c.credentials[0].tempPassword);
  });
});
