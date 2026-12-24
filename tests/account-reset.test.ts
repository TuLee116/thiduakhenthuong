import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { accountStatus, changePassword, login, resetToFirstLogin } from "@/server/services/accounts";
import { createSession, readSession } from "@/lib/session";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Reset mật khẩu → đăng nhập như lần đầu", () => {
  it("xoá mật khẩu cũ, thu hồi phiên; đăng nhập chỉ bằng ID rồi tự đặt mật khẩu; quản trị / chính mình / tài khoản khóa thì không", async () => {
    const f = await buildFixture({ open: false });
    // EMPB đang dùng mật khẩu đã đổi (fixture: Matkhau12345, không phải mật khẩu tạm)
    await login("EMPB", "Matkhau12345", "1.1.1.1");
    const old = await createSession(f.empB.id, {});
    await expectCode(resetToFirstLogin(f.adminA, f.empB.id, "  "), "VALIDATION");
    await expectCode(resetToFirstLogin(f.adminA, f.admin.id, "tự reset"), "VALIDATION");
    await expectCode(resetToFirstLogin(await actorOf(f.cht), f.empB.id, "không phải quản trị"), "FORBIDDEN");

    await resetToFirstLogin(f.adminA, f.empB.id, "Quên mật khẩu");
    const u = await prisma.user.findUniqueOrThrow({ where: { id: f.empB.id } });
    expect([u.passwordHash, accountStatus(u)]).toEqual([null, "NOT_ISSUED"]);
    expect(await readSession(old)).toBeNull(); // phiên cũ bị thu hồi
    await expectCode(login("EMPB", "Matkhau12345", "1.1.1.1"), "UNAUTHENTICATED"); // mật khẩu cũ hết dùng

    const l = await login("EMPB", "", "1.1.1.1"); // lần đầu: chỉ ID
    expect(l.mustChangePassword).toBe(true);
    const sid = await createSession(f.empB.id, {});
    const a = { ...(await actorOf(u)), sessionId: (await readSession(sid))!.id };
    await changePassword(a, "", "MatKhauMoi@2026");
    expect((await login("EMPB", "MatKhauMoi@2026", "1.1.1.1")).mustChangePassword).toBe(false);
    await expectCode(login("EMPB", "", "1.1.1.1"), "UNAUTHENTICATED"); // đã kích hoạt lại → phải nhập mật khẩu

    await prisma.user.update({ where: { id: f.empB.id }, data: { active: false } });
    await expectCode(resetToFirstLogin(f.adminA, f.empB.id, "đang khóa"), "VALIDATION");
    expect(await prisma.auditLog.count({ where: { action: "account.password_reset_first_login" } })).toBe(1);
  });
});
