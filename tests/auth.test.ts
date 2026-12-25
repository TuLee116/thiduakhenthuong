import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { changePassword, issueTempCredential, login, setActive, setRoles } from "@/server/services/accounts";
import { createSession, readSession } from "@/lib/session";
import { assertAdmin } from "@/lib/auth";
import { Role } from "@prisma/client";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeAll(async () => {
  f = await buildFixture({ open: false });
});

describe("Tài khoản và đăng nhập", () => {
  it("Cấp mật khẩu tạm: lưu Argon2id, hiển thị 1 lần, bắt buộc đổi trước khi dùng", async () => {
    const r = await issueTempCredential(f.adminA, f.empB.id);
    expect(r.tempPassword).toHaveLength(12);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: f.empB.id } });
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    expect(u.passwordHash).not.toContain(r.tempPassword);
    const l = await login("empb", r.tempPassword, "1.1.1.1");
    expect(l.mustChangePassword).toBe(true);
    const sid = await createSession(f.empB.id, {});
    const s = await readSession(sid);
    const a = { ...(await actorOf(u)), sessionId: s!.id };
    expect(a.mustChangePassword).toBe(true);
    await expectCode(changePassword(a, r.tempPassword, "ngan1"), "VALIDATION");
    await expectCode(changePassword(a, r.tempPassword, "Empb@12345"), "VALIDATION"); // chứa mã CBNV
    await changePassword(a, r.tempPassword, "MatKhauMoi@2026");
    const after = await login("EMPB", "MatKhauMoi@2026", "1.1.1.1");
    expect(after.mustChangePassword).toBe(false);
    // Nhật ký không chứa mật khẩu
    const logs = await prisma.auditLog.findMany({ where: { entityId: f.empB.id } });
    expect(JSON.stringify(logs)).not.toContain("MatKhauMoi@2026");
    expect(JSON.stringify(logs)).not.toContain(r.tempPassword);
  });

  it("Mã tạm cấp khi QUÊN mật khẩu: hết hạn thì không đăng nhập được, và không được để trống mật khẩu", async () => {
    const r = await issueTempCredential(f.adminA, f.cht.id);
    await prisma.user.update({ where: { id: f.cht.id }, data: { passwordChangedAt: new Date(Date.now() - 86400_000), tempPasswordExpires: new Date(Date.now() - 1000) } });
    await expectCode(login("CHT", r.tempPassword, "2.2.2.2"), "UNAUTHENTICATED");
    await expectCode(login("CHT", "", "2.2.2.2"), "UNAUTHENTICATED");
  });

  it("Mã nội bộ tự sinh NV00001… (đoán được): không vào lần đầu bằng mật khẩu trống; có email rồi thì vào bằng ID", async () => {
    const u = await prisma.user.create({ data: { code: "NV00015", fullName: "CBNV chưa email", positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.emp.locationId } });
    await expectCode(login("NV00015", "", "4.4.4.4"), "UNAUTHENTICATED");
    await prisma.user.update({ where: { id: u.id }, data: { email: "cbnvmoi@tanminhnhan.com.vn" } });
    expect((await login("cbnvmoi", "", "4.4.4.4")).userId).toBe(u.id);
  });

  it("Lần đầu đăng nhập: chỉ ID, để trống mật khẩu → đặt mật khẩu (không hỏi mật khẩu cũ); sau đó bắt buộc mật khẩu; quản trị không áp dụng", async () => {
    const u = await prisma.user.update({ where: { id: f.tpA.id }, data: { isTempPassword: true, passwordChangedAt: null, tempPasswordExpires: new Date(Date.now() - 1000) } });
    const first = await login(u.code, "", "3.3.3.3");
    expect(first.mustChangePassword).toBe(true);
    await changePassword(await actorOf(u), "", "TuDat@Matkhau2026");
    await expectCode(login(u.code, "", "3.3.3.3"), "UNAUTHENTICATED");
    expect((await login(u.code, "TuDat@Matkhau2026", "3.3.3.3")).mustChangePassword).toBe(false);
    // Đã đặt mật khẩu: đổi lại phải nhập đúng mật khẩu hiện tại
    await expectCode(changePassword(await actorOf(await prisma.user.findUniqueOrThrow({ where: { id: u.id } })), "", "Khac@Matkhau2026"), "VALIDATION");
    // Tài khoản quản trị chưa kích hoạt: không đăng nhập bằng ID trống
    await prisma.user.update({ where: { id: f.admin.id }, data: { isTempPassword: true, passwordChangedAt: null } });
    await expectCode(login(f.admin.email ?? f.admin.code, "", "3.3.3.3"), "UNAUTHENTICATED");
    expect(await prisma.auditLog.count({ where: { action: "auth.first_login", entityId: u.id } })).toBe(1);
  });

  it("Cấp lại mã tạm thu hồi mọi phiên của người dùng", async () => {
    const t1 = await createSession(f.tpB.id, {});
    const t2 = await createSession(f.tpB.id, {});
    expect(await readSession(t1)).not.toBeNull();
    await issueTempCredential(f.adminA, f.tpB.id, "Quên mật khẩu");
    expect(await readSession(t1)).toBeNull();
    expect(await readSession(t2)).toBeNull();
  });

  it("Giới hạn thử đăng nhập: khóa sau 5 lần sai", async () => {
    for (let i = 0; i < 5; i++) await expectCode(login("EMPVP", "sai-mat-khau", "3.3.3.3"), "UNAUTHENTICATED");
    await expectCode(login("EMPVP", "Matkhau12345", "3.3.3.3"), "RATE_LIMITED");
  });

  it("Tài khoản không tồn tại trả lỗi chung", async () => {
    await expectCode(login("KHONGCO", "x", "4.4.4.4"), "UNAUTHENTICATED");
  });

  it("Khóa tài khoản: không đăng nhập được, phiên bị thu hồi", async () => {
    const t = await createSession(f.viewer.id, {});
    await setActive(f.adminA, f.viewer.id, false, "Nghỉ việc");
    expect(await readSession(t)).toBeNull();
    await expectCode(login("VIEW", "Matkhau12345", "5.5.5.5"), "UNAUTHENTICATED");
    await setActive(f.adminA, f.viewer.id, true, "Đi làm lại");
  });

  it("Tách quyền: chỉ ADMIN mới cấp mã/đổi vai trò; không qua MFA khi bắt buộc thì bị chặn", async () => {
    const tp = await actorOf(f.tpA);
    await expectCode(issueTempCredential(tp, f.emp.id), "FORBIDDEN");
    await expectCode(setRoles(tp, f.emp.id, { roles: [Role.ADMIN] }, "x"), "FORBIDDEN");
    process.env.ADMIN_MFA_REQUIRED = "true";
    const { env } = await import("@/lib/env");
    env.adminMfaRequired = true;
    expect(() => assertAdmin({ ...f.adminA, mfaVerified: false })).toThrow(/MFA/);
    expect(() => assertAdmin({ ...f.adminA, mfaVerified: true })).not.toThrow();
    env.adminMfaRequired = false;
  });
});

describe("Quy tắc mật khẩu", () => {
  it("Tối thiểu 8 ký tự, đủ chữ thường, chữ hoa, số, ký tự đặc biệt; không chứa ID", async () => {
    const { validateNewPassword } = await import("@/lib/password");
    const bad = (pw: string, re: RegExp) => expect(() => validateNewPassword(pw, "test")).toThrow(re);
    bad("Ab1@xyz", /tối thiểu 8/);
    bad("ab1@xyzw", /chữ hoa/);
    bad("AB1@XYZW", /chữ thường/);
    bad("Abc@xyzw", /số/);
    bad("Abc1xyzw", /ký tự đặc biệt/);
    bad("Test@123", /không được chứa/);
    expect(() => validateNewPassword("Ab1@xyzw", "test")).not.toThrow();
    expect(() => validateNewPassword("Mk#2026 vui", "test")).not.toThrow(); // khoảng trắng tính là ký tự đặc biệt
  });
});


describe("Dọn dữ liệu đăng nhập", () => {
  it("Xóa phiên hết hạn/thu hồi quá 7 ngày và bộ đếm hết hiệu lực; giữ phiên còn dùng", async () => {
    const { prisma } = await import("@/lib/db");
    const { cleanupAuthData, createSession } = await import("@/lib/session");
    const u = await prisma.user.findFirstOrThrow();
    const old = new Date(Date.now() - 10 * 86_400_000);
    await prisma.session.createMany({ data: [
      { tokenHash: "h-old-exp", userId: u.id, expiresAt: old },
      { tokenHash: "h-old-rev", userId: u.id, expiresAt: new Date(Date.now() + 86_400_000), revokedAt: old },
    ] });
    await prisma.loginThrottle.create({ data: { key: "acc:cu", count: 3, resetAt: old } });
    await createSession(u.id, {}); // phiên đang dùng
    await cleanupAuthData(true);
    expect(await prisma.session.count({ where: { tokenHash: { in: ["h-old-exp", "h-old-rev"] } } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: u.id } })).toBeGreaterThanOrEqual(1);
    expect(await prisma.loginThrottle.count({ where: { key: "acc:cu" } })).toBe(0);
  });
});
