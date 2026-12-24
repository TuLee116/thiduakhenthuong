import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { nominationBoard, nominationReviewBoard, saveNomination, toggleNomination } from "@/server/services/nominations";
import { limitBoard, overLimits, saveLimit, saveRules } from "@/server/services/nomination-limits";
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
    // Trần cũ hiện thành quy tắc: mỗi cụm 0 người (cao nhất 1) · toàn đợt “Khác” 0 (đã dùng 0)
    expect([lb.editable, lb.rules.map((r) => [r.scope, r.from, r.award, r.max, r.used, r.peak])]).toEqual([true, expect.arrayContaining([["", "", "", 0, null, 1], ["*", "", "KHAC", 0, 0, null]])]);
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
    expect([lb.rules.map((r) => [r.scope, r.from, r.to, r.award, r.max, r.used]), lb.grades.map((g) => g.code)]).toEqual([expect.arrayContaining([["@", "B1", "B1", "", 1, null], [`@${f.cht.id}`, "", "", "", 2, 2]]), ["B1"]]);

    // Cấp bậc theo cụm: trần 1 người B1 / cụm → vượt (đã 2) → chặn Gửi BKS
    await saveLimit(bks, G("", { B1: 1 }));
    const over = await overLimits(f.period.id, "SITE", f.site.id, f.site.name, f.cht.id);
    expect(over).toEqual([`${f.site.name}: cấp bậc B1 2/1`]);
    // Bỏ mức riêng Cấp 1 (để trống hết) → xoá dòng
    await saveLimit(bks, G(`@${f.cht.id}`, {}));
    expect(await prisma.nominationLimit.count({ where: { unitId: `@${f.cht.id}` } })).toBe(0);
  });

  it("1 danh sách quy tắc (phạm vi · cấp bậc · giải · tối đa): mọi giải chặn khi chọn người, giải cụ thể chặn khi chọn giải; lưu thay toàn bộ, đổi trần cũ", async () => {
    const { f, rep, bks } = await setup();
    await prisma.grade.update({ where: { id: f.grade.id }, data: { level: 1 } });
    const g2 = await prisma.grade.create({ data: { code: "B2", name: "B2", level: 2 } });
    const g3 = await prisma.grade.create({ data: { code: "B3", name: "B3", level: 3 } });
    const posId = (await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } })).positionId;
    const mk = async (code: string, gradeId: string) => {
      const u = await prisma.user.create({ data: { code, fullName: code, positionId: posId, gradeId, departmentId: f.dA.id, locationId: f.mt.id, siteId: f.site.id, passwordHash: "x" } });
      await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: u.id } });
      return u;
    };
    const e2 = await mk("E2", g2.id), e3 = await mk("E3", g3.id);
    const key = (userId: string) => ({ periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId });
    type R = { scope: string; from: string; to: string; award: string; max: number };
    const S = (rules: R[]) => saveRules(bks, { periodId: f.period.id, unitType: "SITE", rules });

    await expectCode(saveRules(rep, { periodId: f.period.id, unitType: "SITE", rules: [] }), "FORBIDDEN");
    await expectCode(S([{ scope: "@", from: "B1", to: "KHONG", award: "", max: 1 }]), "VALIDATION");
    await expectCode(S([{ scope: "@nope", from: "", to: "", award: "", max: 1 }]), "NOT_FOUND");
    // Trần cũ (mỗi cụm 9 người) bị thay khi lưu danh sách mới
    await saveLimit(bks, { periodId: f.period.id, unitType: "SITE", unitId: "", maxPeople: 9, awards: {}, grades: {} });
    // Nhập ngược B2 → B1 vẫn hiểu là dải B1..B2
    await S([{ scope: "@", from: "B2", to: "B1", award: "", max: 1 }, { scope: "@", from: "B1", to: "B3", award: "XS", max: 1 }, { scope: "*", from: "", to: "", award: "", max: 3 }]);
    expect(await prisma.nominationLimit.count({ where: { periodId: f.period.id, unitId: "" } })).toBe(0);

    await toggleNomination(rep, { ...key(f.emp.id), on: true });
    const e = await toggleNomination(rep, { ...key(e2.id), on: true }).catch((x) => x);
    expect([e.code, /cấp bậc B2 → B1/.test(e.message)]).toEqual(["VALIDATION", true]);
    expect(await prisma.bchKpiSheet.count({ where: { periodId: f.period.id, userId: e2.id } })).toBe(0);
    await toggleNomination(rep, { ...key(e3.id), on: true }); // B3 ngoài dải mọi giải

    const items = await prisma.nomination.findMany({ where: { list: { proposerId: f.cht.id } }, select: { id: true, userId: true } });
    const idOf = (u: string) => items.find((x) => x.userId === u)!.id;
    await saveNomination(rep, idOf(f.emp.id), { award: "XS" });
    await expectCode(saveNomination(rep, idOf(e3.id), { award: "XS" }), "VALIDATION");
    await saveNomination(rep, idOf(e3.id), { award: "TOT" });
    await saveNomination(rep, idOf(f.emp.id), { award: "XS" }); // đổi lại chính mình: không tự chặn

    const u = (await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.id === f.site.id)!;
    expect([u.limit?.me.ranges.map((r) => [r.grades, r.award, r.max]), u.limit?.meUse.ranges, u.limit?.total.ranges.map((r) => r.grades), u.limit?.totalUse.ranges]).toEqual([[[["B1", "B2"], "", 1], [["B1", "B2", "B3"], "XS", 1]], [1, 1], [null], [2]]);

    // Toàn đợt mọi cấp bậc 2 người → đủ; mức riêng Cấp 1 thay mức chung; BKS hạ → chặn Gửi BKS
    await S([{ scope: "*", from: "", to: "", award: "", max: 2 }, { scope: `@${f.cht.id}`, from: "B1", to: "B1", award: "XS", max: 0 }, { scope: "@", from: "B1", to: "B3", award: "", max: 0 }]);
    expect(await overLimits(f.period.id, "SITE", f.site.id, f.site.name, f.cht.id)).toEqual(["BTH của bạn (Cấp 1): cấp bậc B1 “Hoàn thành xuất sắc nhiệm vụ” 1/0"]);
    await expectCode(toggleNomination(rep, { ...key(e2.id), on: true }), "VALIDATION"); // toàn đợt đã 2/2
    const lb = (await limitBoard(bks, "SITE")).find((p) => p.periodId === f.period.id)!;
    expect(lb.rules.map((r) => [r.scope, r.used, r.peak])).toEqual(expect.arrayContaining([["*", 2, null], [`@${f.cht.id}`, 1, null], ["@", null, 0]]));
    // Chủ quản trị / quản trị đợt (không mang vai trò Cấp 2) cũng đặt được; bảng cho sửa
    await saveRules(f.adminA, { periodId: f.period.id, unitType: "SITE", rules: [{ scope: "*", from: "", to: "", award: "", max: 9 }] });
    expect((await limitBoard(f.adminA, "SITE")).find((p) => p.periodId === f.period.id)?.editable).toBe(true);
    // Lưu danh sách rỗng → xoá hết
    await S([]);
    expect(await prisma.nominationLimit.count({ where: { periodId: f.period.id } })).toBe(0);
  });
});
