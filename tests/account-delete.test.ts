import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { bulkAccounts } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá tài khoản", () => {
  it("chưa dùng → xoá hẳn; đã có hồ sơ / trong tuyến duyệt → xoá khỏi hệ thống nhưng giữ lịch sử; không xoá chính mình / quản trị", async () => {
    const f = await buildFixture(); // đợt đã mở: emp có hồ sơ, tpA nằm trong tuyến duyệt
    const fresh = await prisma.user.create({ data: { code: "MOI01", fullName: "Tài khoản tạo nhầm", email: "moi01@demo.vn", positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.emp.locationId, roles: { create: [{ role: "MANAGER" }] } } });
    const r = await bulkAccounts(f.adminA, { action: "delete", ids: [fresh.id, f.emp.id, f.tpA.id, f.adminA.id], reason: "Tạo nhầm" });
    expect(r.done).toBe(3);
    expect(r.kept).toBe(2);
    expect(await prisma.user.findUnique({ where: { id: fresh.id } })).toBeNull(); // chưa dùng → xoá hẳn
    expect(await prisma.userRole.count({ where: { userId: fresh.id } })).toBe(0);
    // Đã có hồ sơ / trong tuyến duyệt → xoá khỏi hệ thống, giữ bản ghi + hồ sơ
    const gone = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
    expect(gone.deletedAt).not.toBeNull();
    expect(gone.active).toBe(false);
    expect(gone.email).toBeNull();
    expect(await prisma.evaluation.count({ where: { subjectUserId: f.emp.id } })).toBe(1);
    const why = Object.fromEntries(r.skipped.map((x) => [x.fullName, x.why]));
    expect(Object.keys(why)).toEqual([f.adminA.fullName]); // chính mình / quản trị: không xoá
    const { listAccounts } = await import("@/server/services/accounts");
    const list = await listAccounts(f.adminA, {});
    expect(list.rows.some((x: { id: string }) => x.id === f.emp.id)).toBe(false);
    expect(await prisma.auditLog.count({ where: { action: "account.deleted" } })).toBe(1);
    await expectCode(bulkAccounts(await actorOf(f.emp), { action: "delete", ids: [f.tpB.id], reason: "x" }), "FORBIDDEN");
  });
});
