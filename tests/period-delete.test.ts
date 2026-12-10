import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deletePeriod } from "@/server/services/periods";
import { saveScores } from "@/server/services/evaluations";
import { bulkAccounts } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá đợt xét", () => {
  it("xoá được đợt đang cấu hình (kèm tuyến duyệt, phân công), ghi nhật ký", async () => {
    const f = await buildFixture({ open: false });
    expect(await prisma.routeRule.count({ where: { periodId: f.period.id } })).toBeGreaterThan(0);
    await deletePeriod(f.adminA, f.period.id);
    expect(await prisma.period.findUnique({ where: { id: f.period.id } })).toBeNull();
    expect(await prisma.routeRule.count({ where: { periodId: f.period.id } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "period.deleted", entityId: f.period.id } })).toBe(1);
  });

  it("đợt đã mở/công bố: quản trị xoá vĩnh viễn khi gõ đúng mã + lý do; xoá sạch hồ sơ, điểm, bước duyệt; tài khoản liên quan xoá được sau đó", async () => {
    const f = await buildFixture();
    const me = await actorOf(f.emp);
    const ev = await f.evalOf(f.emp);
    const its = await prisma.evaluationItem.findMany({ where: { evaluationId: ev.id }, include: { criterion: true } });
    await saveScores(me, ev.id, ev.version, 0, its.map((i) => ({ criterionId: i.criterionId, input: i.criterion.code === "DH" ? { numerator: 18, denominator: 20 } : { value: 70 } })));
    await expectCode(deletePeriod(f.adminA, f.period.id), "VALIDATION"); // thiếu mã xác nhận
    await expectCode(deletePeriod(f.adminA, f.period.id, { confirmCode: "SAI", reason: "x" }), "VALIDATION");
    await expectCode(deletePeriod(f.adminA, f.period.id, { confirmCode: f.period.code }), "VALIDATION"); // thiếu lý do
    await expectCode(deletePeriod(await actorOf(f.tpA), f.period.id, { confirmCode: f.period.code, reason: "x" }), "FORBIDDEN");
    const r = await deletePeriod(f.adminA, f.period.id, { confirmCode: f.period.code.toLowerCase(), reason: "Đợt thử nghiệm" });
    expect(r.evaluations).toBeGreaterThan(0);
    expect(await prisma.period.count({ where: { id: f.period.id } })).toBe(0);
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id } })).toBe(0);
    expect(await prisma.itemScore.count()).toBe(0);
    expect(await prisma.evaluationStep.count()).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "period.deleted_permanently", reason: "Đợt thử nghiệm" } })).toBe(1);
    // Sau khi xoá đợt, nhân viên chỉ tham gia đợt đó trở thành "chưa dùng" → xoá được tài khoản
    const d = await bulkAccounts(f.adminA, { action: "delete", ids: [f.emp.id], reason: "Tài khoản thử" });
    expect(d.done).toBe(1);
  });
});

import { countAudience } from "@/server/services/periods";
describe("Xem trước đối tượng đợt", () => {
  it("đếm CBNV theo điều kiện (trống = tất cả; nhiều nhóm = VÀ); chỉ quản trị", async () => {
    const f = await buildFixture({ open: false });
    const all = (await countAudience(f.adminA, {})).count;
    expect(all).toBe(await prisma.user.count({ where: { active: true } }));
    const a = (await countAudience(f.adminA, { departmentIds: [f.dA.id] })).count;
    expect(a).toBe(await prisma.user.count({ where: { active: true, departmentId: f.dA.id } }));
    const ab = (await countAudience(f.adminA, { departmentIds: [f.dA.id], locationIds: [f.vp.id] })).count;
    expect(ab).toBe(await prisma.user.count({ where: { active: true, departmentId: f.dA.id, locationId: f.vp.id } }));
    await expectCode(countAudience(await actorOf(f.tpA), {}), "FORBIDDEN");
  });
});
