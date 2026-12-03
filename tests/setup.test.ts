import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { login } from "@/server/services/accounts";
import { bootstrapAdminWeb, setupStatus } from "@/server/services/setup";
import { buildFixture, expectCode, resetDb } from "./helpers";

const TOKEN = "khoi-tao-bi-mat-0123456789abcdef";
const input = (over: Partial<{ token: string; code: string; fullName: string; password: string }> = {}) => ({
  token: TOKEN, code: "qt0001", fullName: "Nguyễn Quản Trị", password: "MatKhauManh2026", ...over,
});

beforeEach(async () => {
  await resetDb();
  process.env.SETUP_TOKEN = TOKEN;
});

describe("Khởi tạo chủ quản trị qua web (/khoi-tao)", () => {
  it("CSDL trống: tạo chủ quản trị + danh mục tối thiểu, đăng nhập được, sau đó tự khóa", async () => {
    expect(await setupStatus()).toEqual({ needed: true, tokenConfigured: true });
    const r = await bootstrapAdminWeb(input(), "1.1.1.1");
    const u = await prisma.user.findUniqueOrThrow({ where: { id: r.userId }, include: { roles: true, department: true } });
    expect(u.code).toBe("QT0001");
    expect(u.isTempPassword).toBe(false);
    expect(u.roles.map((x) => x.role)).toEqual(["ADMIN"]);
    expect(u.department.code).toBe("QTHT");
    expect(await verifyPassword(u.passwordHash!, "MatKhauManh2026")).toBe(true);
    expect((await login("QT0001", "MatKhauManh2026", "1.1.1.1")).mustChangePassword).toBe(false);

    expect((await setupStatus()).needed).toBe(false);
    await expectCode(bootstrapAdminWeb(input({ code: "QT0002" }), "1.1.1.1"), "VALIDATION");
    expect(await prisma.userRole.count({ where: { role: "ADMIN" } })).toBe(1);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "account.bootstrap_admin" } });
    expect(JSON.stringify(log.after)).not.toContain("MatKhau");
  });

  it("Thiếu/ngắn SETUP_TOKEN hoặc sai mã → chặn; sai 5 lần → khóa tạm theo IP", async () => {
    process.env.SETUP_TOKEN = "ngan";
    expect((await setupStatus()).tokenConfigured).toBe(false);
    await expectCode(bootstrapAdminWeb(input({ token: "ngan" }), "2.2.2.2"), "FORBIDDEN");
    process.env.SETUP_TOKEN = TOKEN;
    for (let i = 0; i < 5; i++) await expectCode(bootstrapAdminWeb(input({ token: "sai" + i }), "2.2.2.2"), "FORBIDDEN");
    await expectCode(bootstrapAdminWeb(input(), "2.2.2.2"), "RATE_LIMITED");
    expect(await prisma.user.count()).toBe(0);
  });

  it("Mật khẩu yếu bị từ chối; mã CBNV đã có (nhập Excel) → gán quyền cho tài khoản đó", async () => {
    await expectCode(bootstrapAdminWeb(input({ password: "ngan1" }), "3.3.3.3"), "VALIDATION");
    await expectCode(bootstrapAdminWeb(input({ password: "QT0001abcdef12" }), "3.3.3.3"), "VALIDATION");

    const f = await buildFixture();
    await prisma.userRole.deleteMany({ where: { role: "ADMIN" } });
    await bootstrapAdminWeb(input({ code: "empvp" }), "3.3.3.3");
    const u = await prisma.user.findUniqueOrThrow({ where: { id: f.empVP.id }, include: { roles: true } });
    expect(u.roles.map((x) => x.role)).toContain("ADMIN");
    expect(u.departmentId).toBe(f.dA.id); // giữ nguyên thông tin tổ chức
  });
});
