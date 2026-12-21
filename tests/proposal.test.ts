import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, validatePeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { finalizeBch, forwardBch, getBchView, myBchTasks, returnBch, saveBchSheet, submitBch } from "@/server/services/bch-kpi-sheets";
import { proposalBoard, proposeBch, withdrawBch } from "@/server/services/proposals";
import { saveUnitReps } from "@/server/services/org";
import { setEvaluator, setRoles } from "@/server/services/accounts";
import { canSeeOverview, homeFor } from "@/server/services/access";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import { actorOf, buildFixture, expectCode } from "./helpers";

const t4 = BCH_KPI_B4.titles.find((t) => t.no === 4)!;
const fullInput = () => ({
  values: Object.fromEntries(t4.criteria.map((c) => [String(c.no), c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (c.norm as number) : 0])),
  notes: Object.fromEntries(t4.criteria.map((c) => [String(c.no), "Có văn bản"])),
});

/** Đại diện cụm CT-A = TP A; BKS (cấp 2) = viewer; Lãnh đạo (cấp 3) = GĐ; người được đề xuất = EMP (chức vụ gắn chức danh 4) */
async function setup() {
  const f = await buildFixture({ open: false });
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } });
  const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, evaluator: false } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await saveUnitReps(f.adminA, "SITE", f.site.id, [f.tpA.id]);
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id, evaluatorId: { not: f.tpA.id } } }); // EMP: 1 người chấm (TPA) → 1 phiếu
  await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id });
  return { f, rep: await actorOf(f.tpA), bks: await actorOf(f.viewer), lead: await actorOf(f.gd), other: await actorOf(f.tpB) };
}

describe("Đại diện cụm đề xuất & đánh giá — 3 cấp", () => {
  it("không cần phân công trước; đại diện đề xuất → cấp 1 chấm → BKS (= cấp 1, điều chỉnh) → Lãnh đạo xác nhận = cấp 2", async () => {
    const { f, rep, bks, lead, other } = await setup();
    const v = await validatePeriod(f.period.id);
    expect(v.issues.filter((i) => i.severity === "error" && /KPI/.test(i.message))).toEqual([]);
    await openPeriod(f.adminA, f.period.id);
    expect(await prisma.bchKpiSheet.count({ where: { periodId: f.period.id } })).toBe(0);

    const board = await proposalBoard(rep);
    const row = board.periods[0].sites[0].members.find((m) => m.id === f.emp.id)!;
    expect(row).toMatchObject({ titleNo: 4, sheet: null });
    await expectCode(proposeBch(other, f.period.id, f.emp.id), "FORBIDDEN"); // không phải đại diện cụm
    const { id } = await proposeBch(rep, f.period.id, f.emp.id);
    await expectCode(proposeBch(rep, f.period.id, f.emp.id), "CONFLICT");
    // Bỏ đề xuất khi chưa nhập → đề xuất lại
    await withdrawBch(rep, id);
    const { id: sid } = await proposeBch(rep, f.period.id, f.emp.id);
    const s0 = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: sid } });
    expect(s0).toMatchObject({ assessorId: f.tpA.id, reviewerId: "", approverId: "", titleNo: 4 }); // cấp 2/3 theo vai trò

    let ver = (await saveBchSheet(rep, sid, s0.version, fullInput())).version;
    await submitBch(rep, sid, ver);
    // Cấp 2 nhận sẵn = cấp 1; điều chỉnh 1 tiêu chí
    let view = await getBchView(bks, sid);
    expect(view.stages[1].input?.values).toEqual(fullInput().values);
    expect(view.access.canForward).toBe(true);
    expect(view.access.canFinalize).toBe(false); // có cấp 3 → BKS không tự chốt
    const c = t4.criteria.find((x) => x.method === "COUNT")!;
    ver = (await saveBchSheet(bks, sid, view.version, { ...fullInput(), values: { ...fullInput().values, [c.no]: 1 }, bksNotes: { [c.no]: "Theo biên bản" } })).version;
    await forwardBch(bks, sid, ver);
    // Cấp 3: nhận sẵn số BKS, được chỉnh như BKS (ghi căn cứ), trả lại BKS được
    view = await getBchView(lead, sid);
    expect(view.access).toMatchObject({ edit: true, editStage: 2, canFinalize: true, canReturn: true });
    expect(view.stages[2].input?.values[String(c.no)]).toBe(1);
    expect((await myBchTasks(lead)).map((t) => t.id)).toContain(sid);
    // Phiếu gửi Lãnh đạo trước khi có cột Lãnh đạo (chưa có số) → cột Lãnh đạo tự lấy số BKS
    await prisma.bchKpiEntry.deleteMany({ where: { sheetId: sid, stage: 2 } });
    const old = await getBchView(lead, sid);
    expect([old.stages[2].input?.values[String(c.no)], old.stages[2].result?.a, old.changed3]).toEqual([1, old.stages[1].result?.a, []]);
    await returnBch(lead, sid, view.version, "Xem lại TC");
    expect((await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: sid } })).status).toBe("IN_REVIEW");
    await forwardBch(bks, sid, (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: sid } })).version);
    view = await getBchView(lead, sid);
    const v3 = (await saveBchSheet(lead, sid, view.version, { ...fullInput(), values: { ...fullInput().values, [c.no]: 2 }, bksNotes: { [c.no]: "Theo báo cáo Lãnh đạo" } })).version;
    await finalizeBch(lead, sid, v3, "Đồng ý");
    view = await getBchView(lead, sid);
    expect(view.status).toBe("FINALIZED");
    expect(view.stages[1].input?.values[String(c.no)]).toBe(1); // cột BKS giữ nguyên
    expect(view.stages[2].input?.values[String(c.no)]).toBe(2); // kết quả chính thức = cột Lãnh đạo
    expect(view.stages[2].input?.notes).toEqual(view.stages[1].input?.notes); // dùng chung diễn giải cấp 1
    expect(view.changed3).toEqual([String(c.no)]);
    await expectCode(withdrawBch(rep, sid), "VALIDATION");
  });

  it("bỏ đề xuất: đã nhập số liệu → hỏi xác nhận rồi xoá; đã gửi BKS → phải Trả lại trước; bị trả lại → bỏ được", async () => {
    const { f, rep, bks } = await setup();
    await openPeriod(f.adminA, f.period.id);
    let { id } = await proposeBch(rep, f.period.id, f.emp.id);
    await saveBchSheet(rep, id, (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version, fullInput());
    const e = await withdrawBch(rep, id).catch((x) => x);
    expect([e.code, e.details]).toEqual(["CONFLICT", { confirmWithdraw: true }]);
    await withdrawBch(rep, id, true);
    expect(await prisma.bchKpiSheet.count({ where: { id } })).toBe(0);
    ({ id } = await proposeBch(rep, f.period.id, f.emp.id));
    const v = (await saveBchSheet(rep, id, (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version, fullInput())).version;
    await submitBch(rep, id, v);
    await expectCode(withdrawBch(rep, id, true), "VALIDATION"); // đã gửi BKS
    await returnBch(bks, id, (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version, "Bỏ khỏi danh sách");
    await withdrawBch(rep, id, true); // BKS trả lại → về Cấp 1 → bỏ được
    expect(await prisma.bchKpiSheet.count({ where: { id } })).toBe(0);
  });

  it("đại diện / người duyệt tự thành tài khoản đánh giá; tắt đăng nhập → gỡ khỏi đại diện", async () => {
    const { f } = await setup();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: f.tpA.id } })).evaluator).toBe(true);
    await setEvaluator(f.adminA, f.tpA.id, { evaluator: false });
    expect(await prisma.unitRep.count({ where: { userId: f.tpA.id } })).toBe(0);
    await setEvaluator(f.adminA, f.tpA.id, { evaluator: true, titleText: "Đại diện cụm A", rankText: "2B" });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: f.tpA.id } })).toMatchObject({ evaluator: true, titleText: "Đại diện cụm A", rankText: "2B" });
    await expectCode(setEvaluator(f.adminA, f.admin.id, { evaluator: false }), "VALIDATION");
  });

  it("đại diện xem Tổng quan khu vực mình, chỉ đề xuất trong cụm của mình; người không vai trò về Hướng dẫn", async () => {
    const { f, rep, other } = await setup();
    expect(await canSeeOverview(f.adminA)).toBe(true); // chủ hệ thống
    expect(await canSeeOverview(rep)).toBe(true);
    expect(await homeFor(rep)).toBe("/tong-quan");
    expect(await homeFor(other)).toBe("/tong-quan"); // có CBNV được phân công chấm
    expect(await homeFor(await actorOf(f.empB))).toBe("/huong-dan"); // không phân công, không vai trò
    const board = await prisma.user.findFirst({ where: { roles: { some: { role: "BOARD" } } } });
    if (board) expect(await canSeeOverview(await actorOf(board))).toBe(true);
    await openPeriod(f.adminA, f.period.id);
    const b = await proposalBoard(rep);
    expect(b.periods[0].sites.map((s) => s.site.id)).toEqual([f.site.id]); // chỉ cụm của mình
    expect((await proposalBoard(other)).periods.every((p) => p.sites.length === 0)).toBe(true);
  });

  it("vai trò 3 cấp: Cấp 1 kèm đơn vị phụ trách → đại diện; Cấp 2 BKS xem tổng quan; bỏ Cấp 1 → gỡ đại diện", async () => {
    const { f } = await setup();
    const u = await prisma.user.create({ data: { code: "NEW1", fullName: "Người mới", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.vp.id } });
    await setRoles(f.adminA, u.id, { roles: ["MANAGER"], repUnits: [`SITE:${f.site.id}`, `BLOCK:${f.block.id}`] }, "Giao đại diện");
    expect((await prisma.unitRep.findMany({ where: { userId: u.id } })).map((r) => r.unit).sort()).toEqual(["BLOCK", "SITE"]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).evaluator).toBe(true);
    expect(await homeFor(await actorOf(u))).toBe("/tong-quan");
    await setRoles(f.adminA, u.id, { roles: ["INSPECTOR"] }, "Chuyển BKS");
    expect(await prisma.unitRep.count({ where: { userId: u.id } })).toBe(0);
    const bks = await actorOf(await prisma.user.findUniqueOrThrow({ where: { id: u.id } }));
    expect(await canSeeOverview(bks)).toBe(true);
    expect(bks.seesAllResults).toBe(true);
  });
});
