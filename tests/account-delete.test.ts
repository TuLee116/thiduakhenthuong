import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { bulkAccounts, listAccounts } from "@/server/services/accounts";
import { PLACEHOLDER_CODE } from "@/server/services/purge";
import { proposeEssay } from "@/server/services/essay";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá sạch tài khoản (quản trị)", () => {
  it("xoá tài khoản + phiếu của chính người đó; vai trò chấm trong phiếu người khác → 'Tài khoản đã xoá'; chỉ giữ nhật ký", async () => {
    const f = await buildFixture(); // đợt đã mở; tpA = đại diện Khối TC
    const fresh = await prisma.user.create({ data: { code: "MOI01", fullName: "Tài khoản tạo nhầm", email: "moi01@demo.vn", positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.emp.locationId } });
    const rep = await actorOf(f.tpA);
    const { id: sEmp } = await proposeEssay(rep, f.period.id, "USER", f.emp.id);
    const { id: sVP } = await proposeEssay(rep, f.period.id, "USER", f.empVP.id); // phiếu người khác mà tpA chấm cấp 1
    const r = await bulkAccounts(f.adminA, { action: "delete", ids: [fresh.id, f.emp.id, f.tpA.id, f.adminA.id], reason: "Dọn dữ liệu thử" });
    expect(r.done).toBe(3);
    expect(r.skipped.map((x) => x.fullName)).toEqual([f.adminA.fullName]); // không xoá chính mình / quản trị
    expect(await prisma.user.count({ where: { id: { in: [fresh.id, f.emp.id, f.tpA.id] } } })).toBe(0);
    expect(await prisma.essaySheet.count({ where: { id: sEmp } })).toBe(0); // phiếu của chính người đó: xoá
    const ph = await prisma.user.findUniqueOrThrow({ where: { code: PLACEHOLDER_CODE } });
    expect((await prisma.essaySheet.findUniqueOrThrow({ where: { id: sVP } })).assessorId).toBe(ph.id); // phiếu người khác còn nguyên
    expect(await prisma.unitRep.count({ where: { userId: f.tpA.id } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "account.purged", reason: "Dọn dữ liệu thử" } })).toBe(1);
    const list = await listAccounts(f.adminA, {});
    expect(list.rows.some((x: { id: string }) => x.id === ph.id)).toBe(false); // tài khoản hệ thống không hiện
    await expectCode(bulkAccounts(await actorOf(f.empB), { action: "delete", ids: [f.tpB.id], reason: "x" }), "FORBIDDEN");
  });
});
