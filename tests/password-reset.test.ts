import { describe, expect, it, vi, beforeEach } from "vitest";

const sent: { to: string; text: string }[] = [];
vi.mock("@/lib/mailer", () => ({ mailConfigured: () => true, sendMail: async (m: { to: string; text: string }) => { sent.push(m); } }));

import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { checkResetToken, login, requestPasswordReset, resetPasswordWithToken } from "@/server/services/accounts";
import { buildFixture, expectCode } from "./helpers";

beforeEach(() => { sent.length = 0; });
const tokenOf = () => /token=([\w-]+)/.exec(sent.at(-1)!.text)![1];

describe("Quên mật khẩu: gửi liên kết đặt lại qua email", () => {
  it("gửi liên kết cho tài khoản có email; ID không tồn tại thì im lặng (không tiết lộ)", async () => {
    const f = await buildFixture({ open: false });
    const u = await prisma.user.update({ where: { id: f.emp.id }, data: { email: "emp.test@demo.vn" } });
    await requestPasswordReset("khong-ton-tai", "203.0.113.1", "https://app.test");
    expect(sent).toHaveLength(0);
    await requestPasswordReset(u.email!, "203.0.113.1", "https://app.test");
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(u.email);
    expect(sent[0].text).toContain("https://app.test/dat-lai-mat-khau?token=");
    expect(await checkResetToken(tokenOf())).toMatchObject({ fullName: u.fullName });
  });

  it("đặt mật khẩu mới bằng liên kết: dùng 1 lần, link cũ mất hiệu lực khi gửi link mới, thu hồi phiên, đăng nhập bằng mật khẩu mới", async () => {
    const f = await buildFixture({ open: false });
    const u = await prisma.user.update({ where: { id: f.emp.id }, data: { email: "emp.test@demo.vn" } });
    await requestPasswordReset(u.email!, null, "https://app.test");
    const old = tokenOf();
    await requestPasswordReset(u.email!, null, "https://app.test");
    const tok = tokenOf();
    await expectCode(resetPasswordWithToken(old, "Moi@123456", null), "VALIDATION"); // link cũ đã bị vô hiệu
    await expectCode(resetPasswordWithToken(tok, "yeu", null), "VALIDATION"); // mật khẩu yếu
    await prisma.session.create({ data: { userId: u.id, tokenHash: "x".repeat(64), expiresAt: new Date(Date.now() + 3600_000) } });
    await resetPasswordWithToken(tok, "Moi@123456", null);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await verifyPassword(after.passwordHash!, "Moi@123456")).toBe(true);
    expect(await prisma.session.count({ where: { userId: u.id, revokedAt: null } })).toBe(0);
    await expectCode(resetPasswordWithToken(tok, "Khac@123456", null), "VALIDATION"); // đã dùng
    const r = await login(u.email!, "Moi@123456", null);
    expect(r.userId).toBe(u.id);
  });

  it("giới hạn 3 yêu cầu / 15 phút / tài khoản", async () => {
    const f = await buildFixture({ open: false });
    const u = await prisma.user.update({ where: { id: f.emp.id }, data: { email: "emp.test@demo.vn" } });
    for (let i = 0; i < 3; i++) await requestPasswordReset(u.email!, null, "https://app.test");
    await expectCode(requestPasswordReset(u.email!, null, "https://app.test"), "RATE_LIMITED");
  });
});
