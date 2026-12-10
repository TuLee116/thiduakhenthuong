import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deleteCriteria, deletePeriod } from "@/server/services/periods";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá bộ tiêu chí", () => {
  it("không xoá khi đợt đang dùng; xoá đợt xong thì xoá được (kể cả phiên bản đã khoá); bộ trống xoá ngay", async () => {
    const f = await buildFixture(); // đợt đã mở dùng vI (cá nhân), vD (phòng ban)
    const v = await prisma.criteriaVersion.findUniqueOrThrow({ where: { id: f.vI } });
    await expectCode(deleteCriteria(await actorOf(f.emp), { setId: v.setId }), "FORBIDDEN");
    await expectCode(deleteCriteria(f.adminA, { versionId: f.vI }), "VALIDATION"); // phiên bản đang dùng: xoá cả bộ
    // Đang dùng → xoá khỏi hệ thống (ẩn), giữ lịch sử: bộ + phiên bản + hồ sơ vẫn còn
    expect(await deleteCriteria(f.adminA, { setId: v.setId })).toEqual({ kept: true });
    expect((await prisma.criteriaSet.findUniqueOrThrow({ where: { id: v.setId } })).deletedAt).not.toBeNull();
    expect(await prisma.evaluationItem.count({ where: { criterion: { versionId: f.vI } } })).toBeGreaterThan(0);
    // Xoá đợt xong → bộ không còn ai dùng → xoá hẳn
    await deletePeriod(f.adminA, f.period.id, { confirmCode: f.period.code, reason: "thử" });
    expect(await deleteCriteria(f.adminA, { setId: v.setId })).toEqual({ kept: false });
    expect(await prisma.criteriaSet.count({ where: { id: v.setId } })).toBe(0);
    expect(await prisma.criteriaVersion.count({ where: { setId: v.setId } })).toBe(0);
    const empty = await prisma.criteriaSet.create({ data: { code: "V2", name: "V2", kind: "INDIVIDUAL" } });
    await deleteCriteria(f.adminA, { setId: empty.id });
    expect(await prisma.criteriaSet.count({ where: { id: empty.id } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "criteria_set.deleted" } })).toBe(3);
  });
});
