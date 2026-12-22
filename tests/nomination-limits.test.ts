import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { nominationBoard, nominationReviewBoard, saveNomination, toggleNomination } from "@/server/services/nominations";
import { limitBoard, overLimits, saveLimit } from "@/server/services/nomination-limits";
import { actorOf, buildFixture, expectCode } from "./helpers";

async function setup() {
  const f = await buildFixture({ open: false });
  const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, siteId: f.site.id } });
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
  await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.emp.id } });
  await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
  await openPeriod(f.adminA, f.period.id);
  return { f, rep: await actorOf(f.cht), bks: await actorOf(f.viewer), lead: await actorOf(f.gd) };
}
const L = (periodId: string, unitId: string, v: Partial<Record<"maxPeople" | "maxXs" | "maxTot" | "maxKhac", number | null>>) =>
  ({ periodId, unitType: "SITE", unitId, maxPeople: v.maxPeople ?? null, awards: { XS: v.maxXs ?? null, TOT: v.maxTot ?? null, KHAC: v.maxKhac ?? null } });

describe("Giới hạn trần đề xuất (BKS đặt) + Cấp 2/3 xem BTH đang lập", () => {
  it("chặn ngay khi chọn / đổi nội dung; mức riêng thay mức chung; tổng toàn đợt", async () => {
    const { f, rep, bks, lead } = await setup();
    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId: f.emp.id };
    await expectCode(saveLimit(rep, L(f.period.id, "", { maxPeople: 1 })), "FORBIDDEN");
    await expectCode(saveLimit(lead, L(f.period.id, "", { maxPeople: 1 })), "FORBIDDEN");

    // Mức chung 0 người → chặn chọn, chưa tạo phiếu KPI
    await saveLimit(bks, L(f.period.id, "", { maxPeople: 0 }));
    await expectCode(toggleNomination(rep, { ...key, on: true }), "VALIDATION");
    expect(await prisma.bchKpiSheet.count({ where: { periodId: f.period.id, userId: f.emp.id } })).toBe(0);

    // Mức riêng cụm: 1 người, XS 0 → chọn được (chưa có danh hiệu); chọn XS bị chặn, chọn Tốt được
    await saveLimit(bks, L(f.period.id, f.site.id, { maxPeople: 1, maxXs: 0 }));
    await toggleNomination(rep, { ...key, on: true });
    const u = (await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.id === f.site.id)!;
    const it = u.members.find((m) => m.userId === f.emp.id)!.item!;
    expect(it.award).toBe(""); // Cấp 1 tự chọn danh hiệu
    expect(u.limit).toMatchObject({ unit: { people: 1, awards: { XS: 0 } }, unitUse: { people: 1, awards: {} } });
    await expectCode(saveNomination(rep, it.id, { award: "XS" }), "VALIDATION");
    await saveNomination(rep, it.id, { award: "TOT" });
    await saveNomination(rep, it.id, { award: "KHAC" });

    // Tổng toàn đợt: Khác tối đa 0 → về lại "Tốt" vẫn được; đổi sang "Khác" bị chặn
    await saveNomination(rep, it.id, { award: "TOT" });
    await saveLimit(bks, L(f.period.id, "*", { maxKhac: 0 }));
    await expectCode(saveNomination(rep, it.id, { award: "KHAC" }), "VALIDATION");

    // Bỏ mức riêng (để trống) → dùng lại mức chung 0 người
    await saveLimit(bks, L(f.period.id, f.site.id, {}));
    expect(await prisma.nominationLimit.count({ where: { periodId: f.period.id, unitId: f.site.id } })).toBe(0);
    const lb = (await limitBoard(bks, "SITE")).find((p) => p.periodId === f.period.id)!;
    expect([lb.editable, lb.def.people, lb.total.awards.KHAC, lb.totalUse.people]).toEqual([true, 0, 0, 1]);
    expect((await limitBoard(lead, "SITE")).find((p) => p.periodId === f.period.id)!.editable).toBe(false);
    expect(await limitBoard(rep, "SITE")).toEqual([]);

    // BTH đang lập (chưa gửi): BKS và Lãnh đạo đều thấy, kèm trần / đã dùng
    for (const a of [bks, lead]) {
      const b = (await nominationReviewBoard(a, "SITE")).find((l) => l.unit === f.site.name)!;
      expect([b.status, b.items.length, b.limit?.unitUse.people]).toEqual(["DRAFT", 1, 1]);
    }
  });

  it("trần theo cấp bậc và theo từng Cấp 1 (mức chung mỗi Cấp 1, mức riêng thay mức chung); chặn khi gửi nếu BKS hạ trần", async () => {
    const { f, rep, bks } = await setup();
    const emp2 = await prisma.user.create({ data: { code: "EMP2", fullName: "EMP2", positionId: (await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } })).positionId, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.mt.id, siteId: f.site.id, passwordHash: "x" } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: emp2.id } });
    const key = (userId: string) => ({ periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId });
    const G = (unitId: string, grades: Record<string, number | null>, maxPeople: number | null = null) => ({ periodId: f.period.id, unitType: "SITE", unitId, maxPeople, awards: {}, grades });

    await expectCode(saveLimit(bks, G(`@nope`, { B1: 1 })), "NOT_FOUND");
    await saveLimit(bks, G("@", { B1: 1, KHONG_CO: 3 })); // mã cấp bậc không tồn tại → bỏ qua
    expect((await prisma.nominationLimit.findFirstOrThrow({ where: { periodId: f.period.id, unitId: "@" } })).gradeCaps).toEqual({ B1: 1 });
    await toggleNomination(rep, { ...key(f.emp.id), on: true });
    const e = await toggleNomination(rep, { ...key(emp2.id), on: true }).catch((x) => x);
    expect([e.code, /cấp bậc B1/.test(e.message), /Cấp 1/.test(e.message)]).toEqual(["VALIDATION", true, true]);

    // Mức riêng cho Cấp 1 này: 2 người, không giới hạn cấp bậc → chọn được
    await saveLimit(bks, G(`@${f.cht.id}`, {}, 2));
    await toggleNomination(rep, { ...key(emp2.id), on: true });
    const u = (await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.id === f.site.id)!;
    expect(u.limit).toMatchObject({ me: { people: 2, grades: {} }, meUse: { people: 2, grades: { B1: 2 } } });
    const lb = (await limitBoard(bks, "SITE")).find((p) => p.periodId === f.period.id)!;
    expect([lb.pdef.grades, lb.proposers.find((x) => x.id === f.cht.id)?.own?.people, lb.proposers.find((x) => x.id === f.cht.id)?.use.people, lb.grades.map((g) => g.code)]).toEqual([{ B1: 1 }, 2, 2, ["B1"]]);

    // Cấp bậc theo cụm: trần 1 người B1 / cụm → vượt (đã 2) → chặn Gửi BKS
    await saveLimit(bks, G("", { B1: 1 }));
    const over = await overLimits(f.period.id, "SITE", f.site.id, f.site.name, f.cht.id);
    expect(over).toEqual([`${f.site.name}: cấp bậc B1 2/1`]);
    // Bỏ mức riêng Cấp 1 (để trống hết) → xoá dòng
    await saveLimit(bks, G(`@${f.cht.id}`, {}));
    expect(await prisma.nominationLimit.count({ where: { unitId: `@${f.cht.id}` } })).toBe(0);
  });
});
