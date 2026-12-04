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
