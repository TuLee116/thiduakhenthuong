import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { bulkAccounts, login } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture({ open: false }); });

describe("Tài khoản — thao tác hàng loạt", () => {
  it("Cấp lại mật khẩu tạm theo bộ lọc 'chưa đăng nhập': bỏ qua quản trị, người đã tự đổi mật khẩu; mật khẩu mới đăng nhập được", async () => {
    await prisma.user.updateMany({ data: { lastLoginAt: null, isTempPassword: true } });
    await prisma.user.update({ where: { id: f.empVP.id }, data: { isTempPassword: false } }); // đã tự đổi
    await prisma.user.update({ where: { id: f.emp.id }, data: { email: "emp.bulk@tanminhnhan.com.vn" } });
    const r = await bulkAccounts(f.adminA, { action: "temp", filter: { login: "never" }, reason: "Triển khai" });
    const total = await prisma.user.count();
    expect(r.skipped.map((x) => x.why)).toEqual(expect.arrayContaining(["chính bạn", "đã tự đổi mật khẩu"]));
    expect(r.done + r.skipped.length).toBe(total);
    const c = r.credentials.find((x) => x.id === f.emp.id)!;
    expect((await login("emp.bulk", c.tempPassword, "1.1.1.1")).mustChangePassword).toBe(true);
    expect(r.credentials.some((x) => x.id === f.empVP.id)).toBe(false);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "account.bulk_temp_issued" } });
    expect(JSON.stringify(log)).not.toContain(c.tempPassword); // không lưu mật khẩu
  });

  it("Khóa / mở theo danh sách chọn; cần lý do; chỉ quản trị", async () => {
    const ids = [f.emp.id, f.empB.id, f.adminA.id];
    await expectCode(bulkAccounts(f.adminA, { action: "lock", ids, reason: " " }), "VALIDATION");
    await expectCode(bulkAccounts(await actorOf(f.tpA), { action: "lock", ids, reason: "x" }), "FORBIDDEN");
    const r = await bulkAccounts(f.adminA, { action: "lock", ids, reason: "Nghỉ việc" });
    expect(r.done).toBe(2);
    expect(await prisma.user.count({ where: { id: { in: ids }, active: false } })).toBe(2);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: f.adminA.id } })).active).toBe(true);
    expect((await bulkAccounts(f.adminA, { action: "unlock", ids, reason: "Quay lại" })).done).toBe(2);
  });
});
