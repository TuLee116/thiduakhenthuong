import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { login } from "@/server/services/accounts";
import { decideLoginRequest, listLoginRequests, requestLogin } from "@/server/services/login-requests";
import { hashPassword } from "@/lib/password";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** Cấp quyền quản trị 1 mục cho tài khoản (BKS chỉ sửa được khi được cấp quyền) */
const grant = async (userId: string, module: string) => { await prisma.userRole.create({ data: { userId, role: "ADMIN" } }); await prisma.adminGrant.create({ data: { userId, module } }); };

describe("Quên mật khẩu → yêu cầu cấp lại đăng nhập (BKS / quản trị duyệt)", () => {
  it("CBNV gửi yêu cầu; BKS đồng ý → đăng nhập lại như lần đầu (chỉ ID); hết hạn → không; người thường không duyệt được", async () => {
    const f = await buildFixture({ open: false });
    // CBNV (không phải tài khoản đánh giá) có mật khẩu riêng, có email
    await prisma.user.update({ where: { id: f.emp.id }, data: { email: "empx@tanminhnhan.com.vn", evaluator: false, passwordHash: await hashPassword("MatKhau@2026"), isTempPassword: false, passwordChangedAt: new Date() } });
    // Mọi tài khoản đăng nhập được (cùng quy tắc)
    expect((await login("empx", "MatKhau@2026", "1.1.1.1")).userId).toBe(f.emp.id);
    await expectCode(login("empx", "", "1.1.1.1"), "UNAUTHENTICATED"); // đã đặt mật khẩu → không để trống được

    await requestLogin("empx", "Quên mật khẩu", "1.1.1.1");
    await requestLogin("empx", "gửi lại", "1.1.1.1"); // trùng yêu cầu đang chờ → không thêm
    await requestLogin("khongco", null, "1.1.1.1"); // không lộ tài khoản
    await expectCode(listLoginRequests(await actorOf(f.viewer)), "FORBIDDEN"); // BKS chưa được cấp quyền Tài khoản
    await grant(f.viewer.id, "tai-khoan");
    const bks = await actorOf(f.viewer);
    const l = await listLoginRequests(bks);
    expect(l.pending.map((x) => [x.name, x.message])).toEqual([[f.emp.fullName, "Quên mật khẩu"]]);
    await expectCode(listLoginRequests(await actorOf(f.cht)), "FORBIDDEN");
    await expectCode(decideLoginRequest(await actorOf(f.cht), l.pending[0].id, true), "FORBIDDEN");

    await decideLoginRequest(bks, l.pending[0].id, true);
    const r = await login("empx", "", "1.1.1.1"); // lần đầu: chỉ ID
    expect([r.userId, r.mustChangePassword]).toEqual([f.emp.id, true]);
    await expectCode(decideLoginRequest(bks, l.pending[0].id, false), "VALIDATION"); // đã xử lý

    // Quá hạn 24 giờ → không đăng nhập kiểu lần đầu nữa
    await prisma.user.update({ where: { id: f.emp.id }, data: { firstLoginUntil: new Date(Date.now() - 1000) } });
    await expectCode(login("empx", "", "1.1.1.2"), "UNAUTHENTICATED");
  });
});
