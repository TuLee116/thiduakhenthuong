import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deleteCriteria, deletePeriod } from "@/server/services/periods";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá bộ tiêu chí", () => {
  it("bộ đang dùng: gõ mã bộ để xoá sạch kèm đợt; bộ trống xoá ngay", async () => {
    const f = await buildFixture(); // đợt đã mở dùng vI (cá nhân), vD (phòng ban)
    const v = await prisma.criteriaVersion.findUniqueOrThrow({ where: { id: f.vI } });
    await expectCode(deleteCriteria(await actorOf(f.emp), { setId: v.setId }), "FORBIDDEN");
    // Đang dùng → phải gõ mã bộ; xác nhận thì xoá sạch kèm đợt đang dùng
    const e = await expectCode(deleteCriteria(f.adminA, { setId: v.setId }, { reason: "x" }), "VALIDATION");
    expect((e as Error).message).toMatch(/XOÁ LUÔN các đợt/);
    const set = await prisma.criteriaSet.findUniqueOrThrow({ where: { id: v.setId } });
    const r = await deleteCriteria(f.adminA, { setId: v.setId }, { confirmCode: set.code, reason: "Dọn thử" });
    expect(r).toMatchObject({ deleted: true, periodsDeleted: 1 });
    expect(await prisma.criteriaSet.count({ where: { id: v.setId } })).toBe(0);
    expect(await prisma.period.count({ where: { id: f.period.id } })).toBe(0);
    const empty = await prisma.criteriaSet.create({ data: { code: "V2", name: "V2", kind: "INDIVIDUAL" } });
    await deleteCriteria(f.adminA, { setId: empty.id });
    expect(await prisma.criteriaSet.count({ where: { id: empty.id } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "criteria_set.deleted" } })).toBe(2);
  });
});
