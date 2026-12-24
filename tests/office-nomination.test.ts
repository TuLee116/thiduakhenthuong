import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { nominationBoard, saveNomination, toggleNomination } from "@/server/services/nominations";
import { limitBoard } from "@/server/services/nomination-limits";
import { actorOf, buildFixture } from "./helpers";

describe("Cá nhân văn phòng: BTH + phiếu đề xuất, không phiếu tự luận", () => {
  it("đợt không chọn mẫu tự luận cá nhân vẫn hiện CBNV văn phòng được phân công; chọn vào BTH không tạo phiếu; có bảng giới hạn Phòng/Ban", async () => {
    const f = await buildFixture({ open: false });
    await prisma.period.update({ where: { id: f.period.id }, data: { essayIndividualTemplateId: null } });
    await openPeriod(f.adminA, f.period.id);
    const tpa = await actorOf(f.tpA);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    expect(u.members.map((m) => m.userId)).toContain(f.empVP.id);
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    const it = await prisma.nomination.findFirstOrThrow({ where: { userId: f.empVP.id } });
    expect([it.sheetId, await prisma.essaySheet.count({ where: { subjectId: f.empVP.id } })]).toEqual([null, 0]);
    await saveNomination(tpa, it.id, { award: "TOT", form: { reason: "Hoàn thành tốt hồ sơ thanh toán" } } as never);
    expect((await limitBoard(f.adminA, "BLOCK")).some((p) => p.periodId === f.period.id)).toBe(true);
  });
});

describe("Bảng duyệt BTH: BTH mình lập chỉ hiện khi đã gửi", () => {
  it("Lãnh đạo kiêm Cấp 1 không thấy BTH của mình ở bảng duyệt; Lãnh đạo khác vẫn thấy", async () => {
    const { nominationReviewBoard } = await import("@/server/services/nominations");
    const f = await buildFixture({ open: true });
    await prisma.userRole.create({ data: { userId: f.tpA.id, role: "FINALIZER" } });
    const tpa = await actorOf(f.tpA);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    expect((await nominationReviewBoard(tpa, "BLOCK")).length).toBe(0); // đang lập → chỉ ở khung Cấp 1
    expect((await nominationReviewBoard(await actorOf(f.gd), "BLOCK")).length).toBe(1);
    await prisma.nominationList.updateMany({ data: { status: "SUBMITTED" } });
    expect((await nominationReviewBoard(tpa, "BLOCK")).length).toBe(1); // đã gửi → duyệt ở vai trò Cấp 3
  });
});

describe("Quy tắc giới hạn cho 1 Cấp 1 áp cả Công trình lẫn Phòng/Ban", () => {
  it("đặt ở bảng Công trình cho Cấp 1 văn phòng → BTH Phòng/Ban bị giới hạn, đếm chung", async () => {
    const { saveRules, limitBoard: lb } = await import("@/server/services/nomination-limits");
    const f = await buildFixture({ open: true });
    const e2 = await prisma.user.create({ data: { code: "VP2", fullName: "VP2", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.vp.id, passwordHash: "x" } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.tpA.id, userId: e2.id } });
    const bks = await actorOf(f.viewer), tpa = await actorOf(f.tpA);
    await saveRules(bks, { periodId: f.period.id, unitType: "SITE", rules: [{ scope: `@${f.tpA.id}`, from: "", to: "", award: "", max: 1 }] });
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    expect(u.limit?.me.ranges.map((r) => r.max)).toEqual([1]);
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    await expect(toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: e2.id, on: true })).rejects.toThrow(/tối đa 1/);
    // Bảng Công trình hiện số đã dùng (đếm cả BTH Phòng/Ban)
    await prisma.period.update({ where: { id: f.period.id }, data: { bchKpiTemplateId: (await prisma.bchKpiTemplate.findFirstOrThrow()).id } });
    expect((await lb(bks, "SITE")).find((p) => p.periodId === f.period.id)!.rules.find((r) => r.scope === `@${f.tpA.id}`)?.used).toBe(1);
  });
});

describe("Chuông việc chờ: BTH mình lập đã gửi vẫn báo duyệt", () => {
  it("Lãnh đạo kiêm Cấp 1: BTH mình lập chờ Lãnh đạo chốt → có việc ở vai trò Cấp 3", async () => {
    const { myNominationTasks } = await import("@/server/services/nominations");
    const f = await buildFixture({ open: true });
    await prisma.userRole.create({ data: { userId: f.tpA.id, role: "FINALIZER" } });
    const tpa = await actorOf(f.tpA);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    await prisma.nominationList.updateMany({ data: { status: "PENDING_FINAL" } }); // BKS đã chuyển → chờ Lãnh đạo
    expect((await myNominationTasks(tpa)).length).toBe(1); // đã gửi → việc duyệt ở vai trò Cấp 3
    expect((await myNominationTasks(await actorOf(f.gd))).length).toBe(1);
  });
});

describe("Xếp hạng trong BTH văn phòng", () => {
  it("hạng theo thứ tự chọn; đổi hạng dồn người khác; bỏ người → hạng liên tục; BKS thấy theo hạng", async () => {
    const { nominationReviewBoard } = await import("@/server/services/nominations");
    const f = await buildFixture({ open: true });
    const extra = await Promise.all([2, 3].map((k) => prisma.user.create({ data: { code: `VPR${k}`, fullName: `VP R${k}`, positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.vp.id, passwordHash: "x" } })));
    await prisma.evalAssign.createMany({ data: extra.map((e) => ({ evaluatorId: f.tpA.id, userId: e.id })) });
    const tpa = await actorOf(f.tpA);
    const unit = async () => (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    const u = await unit();
    for (const id of [f.empVP.id, extra[0].id, extra[1].id]) await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: id, on: true });
    const ranks = async () => Object.fromEntries((await unit()).members.filter((m) => m.item).map((m) => [m.userId, m.item!.rank]));
    expect(await ranks()).toEqual({ [f.empVP.id]: 1, [extra[0].id]: 2, [extra[1].id]: 3 });
    const it3 = (await unit()).members.find((m) => m.userId === extra[1].id)!.item!;
    await saveNomination(tpa, it3.id, { rank: 1 });
    expect(await ranks()).toEqual({ [extra[1].id]: 1, [f.empVP.id]: 2, [extra[0].id]: 3 });
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: false });
    expect(await ranks()).toEqual({ [extra[1].id]: 1, [extra[0].id]: 2 });
    const rb = await nominationReviewBoard(await actorOf(f.gd), "BLOCK");
    expect(rb[0].items.map((i) => [i.name, i.rank])).toEqual([["VP R3", 1], ["VP R2", 2]]);
  });
});

describe("Báo cáo mục 4: danh sách đề xuất BTH văn phòng", () => {
  it("xem toàn bộ thấy hạng + ý kiến BKS; Cấp 1 chỉ thấy BTH mình, không thấy ý kiến", async () => {
    const { periodReport } = await import("@/server/services/reports");
    const f = await buildFixture({ open: true });
    const tpa = await actorOf(f.tpA);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    await prisma.nomination.updateMany({ data: { award: "XS", priority: 1, reviewNote: "Đồng ý" } });
    const all = (await periodReport(await actorOf(f.gd), f.period.id)).officeNom!;
    expect(all.rows.map((x) => [x.name, x.rank, x.priority, x.review?.note])).toEqual([[f.empVP.fullName, 1, 1, "Đồng ý"]]);
    const own = (await periodReport(tpa, f.period.id)).officeNom!;
    expect([own.rows.length, own.rows[0].review]).toEqual([1, null]);
  });
});

describe("Duyệt BTH 2 cấp: Cấp 2 BKS → Cấp 3 Lãnh đạo chốt", () => {
  it("BKS ghi ý kiến → chuyển; Lãnh đạo ghi riêng → chốt; trả lại đúng cấp; quyền theo bước", async () => {
    const N = await import("@/server/services/nominations");
    const f = await buildFixture({ open: true });
    const tpa = await actorOf(f.tpA), bks = await actorOf(f.viewer), ld = await actorOf(f.gd);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    const it = await prisma.nomination.findFirstOrThrow();
    await saveNomination(tpa, it.id, { award: "XS", priority: 1, form: { reason: "Tốt" } } as never);
    const l = await prisma.nominationList.findFirstOrThrow();
    await N.submitNominationList(tpa, l.id);
    // Bước Cấp 2: Lãnh đạo chưa ghi / chốt được; BKS chưa ghi ý kiến thì chưa chuyển được
    await expect(N.reviewNomination(ld, it.id, { note: "Đồng ý" })).rejects.toThrow(/Ban Kiểm soát/);
    await expect(N.forwardNominationList(bks, l.id)).rejects.toThrow(/chưa có ý kiến BKS/);
    expect((await N.myNominationTasks(bks)).map((x) => x.status)).toEqual(["SUBMITTED"]);
    expect(await N.myNominationTasks(ld)).toEqual([]);
    await N.reviewNomination(bks, it.id, { note: "Đồng ý", priority: 2, reason: "cân đối" });
    await N.forwardNominationList(bks, l.id);
    // Bước Cấp 3
    expect((await N.myNominationTasks(ld)).map((x) => x.status)).toEqual(["PENDING_FINAL"]);
    await expect(N.reviewNomination(bks, it.id, { note: "Không đồng ý" })).rejects.toThrow(/Lãnh đạo/);
    await N.returnNominationList(ld, l.id, "xem lại");
    expect((await prisma.nominationList.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("SUBMITTED"); // Lãnh đạo trả lại → về BKS
    await N.forwardNominationList(bks, l.id);
    await N.reviewNomination(ld, it.id, { note: "Đồng ý", priority: 2 }); // trùng mức sau BKS = giữ nguyên, không cần lý do
    await N.finalizeNominationList(ld, l.id);
    const x = await prisma.nomination.findUniqueOrThrow({ where: { id: it.id } });
    expect([x.reviewNote, x.reviewPriority, x.finalNote, x.finalPriority]).toEqual(["Đồng ý", 2, "Đồng ý", null]);
    expect((await prisma.nominationList.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("FINALIZED");
    await expect(N.reviewNomination(ld, it.id, { note: "Không đồng ý" })).rejects.toThrow(/đã được Lãnh đạo chốt/);
    // Cấp 1 không gỡ được người khi BTH đã chốt
    await expect(toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: false })).rejects.toThrow();
  });
});

describe("BKS xoá người khỏi BTH văn phòng để đề xuất lại", () => {
  it("xoá hết → BTH bị xoá; xoá một phần → BTH về Đang lập; Cấp 1 không xoá được", async () => {
    const N = await import("@/server/services/nominations");
    const f = await buildFixture({ open: true });
    const e2 = await prisma.user.create({ data: { code: "VPX", fullName: "VPX", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.vp.id, passwordHash: "x" } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.tpA.id, userId: e2.id } });
    const tpa = await actorOf(f.tpA), bks = await actorOf(f.viewer), ld = await actorOf(f.gd);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    for (const id of [f.empVP.id, e2.id]) await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: id, on: true });
    const items = await prisma.nomination.findMany({ orderBy: { createdAt: "asc" } });
    for (const it of items) await saveNomination(tpa, it.id, { award: "XS", form: { reason: "x" } } as never);
    const l = await prisma.nominationList.findFirstOrThrow();
    await N.submitNominationList(tpa, l.id);
    for (const it of items) await N.reviewNomination(bks, it.id, { note: "Đồng ý" });
    await N.forwardNominationList(bks, l.id);
    await N.finalizeNominationList(ld, l.id);
    await expect(N.purgeNominations(tpa, [items[0].id], "x")).rejects.toThrow(/Ban Kiểm soát/);
    await N.purgeNominations(bks, [items[0].id], "làm lại");
    expect((await prisma.nominationList.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("DRAFT");
    await N.purgeNominations(bks, [items[1].id], "làm lại");
    expect(await prisma.nominationList.count()).toBe(0);
    // Cấp 1 chọn lại từ đầu được
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    expect(await prisma.nomination.count()).toBe(1);
  });
});
