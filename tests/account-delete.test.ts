import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { bulkAccounts } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá tài khoản", () => {
  it("xoá hẳn tài khoản chưa dùng; tài khoản đã có hồ sơ / trong tuyến duyệt, chính mình, quản trị → bỏ qua kèm lý do", async () => {
    const f = await buildFixture(); // đợt đã mở: emp có hồ sơ, tpA nằm trong tuyến duyệt
    const fresh = await prisma.user.create({ data: { code: "MOI01", fullName: "Tài khoản tạo nhầm", email: "moi01@demo.vn", positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.emp.locationId, roles: { create: [{ role: "MANAGER" }] } } });
    const r = await bulkAccounts(f.adminA, { action: "delete", ids: [fresh.id, f.emp.id, f.tpA.id, f.adminA.id], reason: "Tạo nhầm" });
    expect(r.done).toBe(1);
    expect(await prisma.user.findUnique({ where: { id: fresh.id } })).toBeNull();
    expect(await prisma.userRole.count({ where: { userId: fresh.id } })).toBe(0);
    const why = Object.fromEntries(r.skipped.map((x) => [x.fullName, x.why]));
    expect(why[f.emp.fullName]).toMatch(/hồ sơ đánh giá/);
    expect(why[f.tpA.fullName]).toMatch(/tuyến duyệt|bước duyệt/);
    expect(Object.keys(why)).toContain(f.adminA.fullName);
    expect(await prisma.user.count({ where: { id: { in: [f.emp.id, f.tpA.id] } } })).toBe(2);
    expect(await prisma.auditLog.count({ where: { action: "account.deleted" } })).toBe(1);
    await expectCode(bulkAccounts(await actorOf(f.emp), { action: "delete", ids: [f.tpB.id], reason: "x" }), "FORBIDDEN");
  });
});
