import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { updateProfile } from "@/server/services/accounts";
import { buildFixture, expectCode } from "./helpers";

describe("Sửa thông tin tài khoản", () => {
  it("thêm email (tự thêm đuôi công ty), đổi mã / họ tên; chặn trùng email, mã; chỉ quản trị", async () => {
    const f = await buildFixture({ open: false });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
    const base = { fullName: "Cao Hoàng Luân", email: "luanch", code: "NV00443", positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId, note: null };
    await updateProfile(f.adminA, u.id, base);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect([after.fullName, after.email?.endsWith("@tanminhnhan.com.vn") && after.email.startsWith("luanch@"), after.code]).toEqual(["Cao Hoàng Luân", true, "NV00443"]);
    const other = await prisma.user.findUniqueOrThrow({ where: { id: f.cht.id } });
    await expectCode(updateProfile(f.adminA, other.id, { ...base, code: other.code }), "VALIDATION"); // trùng email
    await expectCode(updateProfile(f.adminA, other.id, { ...base, email: null }), "VALIDATION"); // trùng mã
    await expectCode(updateProfile(f.adminA, u.id, { ...base, email: "sai email@" }), "VALIDATION");
    await updateProfile(f.adminA, u.id, { ...base, email: "" });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).email).toBeNull();
    await expect(updateProfile(await import("./helpers").then((h) => h.actorOf(f.cht)), u.id, base)).rejects.toThrow();
  });
});
