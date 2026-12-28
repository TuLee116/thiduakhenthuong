import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { saveNomination, toggleNomination } from "@/server/services/nominations";
import { otherAwardBoard, otherAwardCounts } from "@/server/services/other-awards";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("BTH Giải cá nhân khác — tự gom từ BTH Cấp 1", () => {
  it("gom người có danh hiệu phụ (không lấy Xuất sắc / Tốt), theo danh hiệu; đổi ở BTH Cấp 1 là cập nhật; Cấp 1 không xem được", async () => {
    const f = await buildFixture({ open: false });
    const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
    await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
    const e2 = await prisma.user.create({ data: { code: "E2", fullName: "Nguyễn Văn Hai", positionId: pos.id, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.mt.id, siteId: f.site.id, passwordHash: "x" } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id } });
    await prisma.evalAssign.deleteMany({});
    await prisma.evalAssign.createMany({ data: [{ evaluatorId: f.cht.id, userId: f.emp.id }, { evaluatorId: f.cht.id, userId: e2.id }] });
    await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const rep = await actorOf(f.cht), bks = await actorOf(f.viewer);
    const key = (userId: string) => ({ periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId });
    for (const u of [f.emp.id, e2.id]) await toggleNomination(rep, { ...key(u), on: true });
    const id = async (u: string) => (await prisma.nomination.findFirstOrThrow({ where: { userId: u } })).id;
    await saveNomination(rep, await id(f.emp.id), { award: "KHAC", awardOther: "Sáng kiến cốp pha" });
    await saveNomination(rep, await id(e2.id), { award: "XS" });

    const b = await otherAwardBoard(bks, f.period.id);
    const g = b.groups.find((x) => x.code === "KHAC")!;
    expect([b.total, g.rows.map((r) => [r.name, r.awardOther, r.units, r.status]), b.groups.some((x) => x.code === "XS")]).toEqual([1, [[f.emp.fullName, "Sáng kiến cốp pha", [f.site.name], "DRAFT"]], false]);
    expect(await otherAwardCounts(f.period.id)).toEqual({ KHAC: 1 });

    // Đổi ở BTH Cấp 1 → BTH Giải khác cập nhật
    await expectCode(saveNomination(rep, await id(e2.id), { award: "KHAC" }), "VALIDATION"); // suất giải khác đang của emp
    await saveNomination(rep, await id(f.emp.id), { award: "TOT" });
    await saveNomination(rep, await id(e2.id), { award: "KHAC" });
    expect((await otherAwardBoard(bks, f.period.id)).groups.find((x) => x.code === "KHAC")!.rows.map((r) => r.name)).toEqual(["Nguyễn Văn Hai"]);
    await expectCode(otherAwardBoard(rep, f.period.id), "FORBIDDEN");
  });
});
