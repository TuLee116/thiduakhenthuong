import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { bulkAccounts, listAccounts } from "@/server/services/accounts";
import { PLACEHOLDER_CODE } from "@/server/services/purge";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá sạch tài khoản (quản trị)", () => {
  it("xoá tài khoản + hồ sơ của chính người đó; vai trò duyệt trong hồ sơ người khác → 'Tài khoản đã xoá'; chỉ giữ nhật ký", async () => {
    const f = await buildFixture(); // đợt đã mở: emp có hồ sơ, tpA duyệt cấp 1 trong tuyến
    const fresh = await prisma.user.create({ data: { code: "MOI01", fullName: "Tài khoản tạo nhầm", email: "moi01@demo.vn", positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.emp.locationId } });
    const evEmpVP = await f.evalOf(f.empVP); // hồ sơ người khác mà tpA là người duyệt
    expect(await prisma.evaluationStep.count({ where: { evaluationId: evEmpVP.id, approverId: f.tpA.id } })).toBe(1);
    const r = await bulkAccounts(f.adminA, { action: "delete", ids: [fresh.id, f.emp.id, f.tpA.id, f.adminA.id], reason: "Dọn dữ liệu thử" });
    expect(r.done).toBe(3);
    expect(r.skipped.map((x) => x.fullName)).toEqual([f.adminA.fullName]); // không xoá chính mình / quản trị
    expect(await prisma.user.count({ where: { id: { in: [fresh.id, f.emp.id, f.tpA.id] } } })).toBe(0);
    expect(await prisma.evaluation.count({ where: { subjectUserId: f.emp.id } })).toBe(0); // hồ sơ của chính người đó: xoá
    const ph = await prisma.user.findUniqueOrThrow({ where: { code: PLACEHOLDER_CODE } });
    expect(await prisma.evaluationStep.count({ where: { evaluationId: evEmpVP.id, approverId: ph.id } })).toBe(1); // hồ sơ người khác còn nguyên
    expect(await prisma.routeRule.count({ where: { reviewerIds: { has: f.tpA.id } } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "account.purged", reason: "Dọn dữ liệu thử" } })).toBe(1);
    const list = await listAccounts(f.adminA, {});
    expect(list.rows.some((x: { id: string }) => x.id === ph.id)).toBe(false); // tài khoản hệ thống không hiện
    await expectCode(bulkAccounts(await actorOf(f.empB), { action: "delete", ids: [f.tpB.id], reason: "x" }), "FORBIDDEN");
  });
});
