import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deletePeriod } from "@/server/services/periods";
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

  it("không xoá đợt đã mở; người không phải quản trị bị chặn", async () => {
    const f = await buildFixture();
    await expectCode(deletePeriod(f.adminA, f.period.id), "VALIDATION");
    await expectCode(deletePeriod(await actorOf(f.tpA), f.period.id), "FORBIDDEN");
    expect(await prisma.period.count({ where: { id: f.period.id } })).toBe(1);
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
