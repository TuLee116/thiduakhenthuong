import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { saveUnitReps } from "@/server/services/org";
import { finalizeEssay, forwardEssay, proposeEssay, saveEssaySheet, submitEssay } from "@/server/services/essay";
import { canSeeOverview, homeFor, viewScope } from "@/server/services/access";
import { exportReport, periodReport, reportPeriods } from "@/server/services/reports";
import { myTasks } from "@/server/services/dashboard";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** 2 Khối: TC (đại diện TPA) và KH (đại diện TPB). Mỗi đại diện chỉ thấy Khối mình; BKS / Lãnh đạo / HĐQT / Xem báo cáo thấy toàn bộ. */
async function setup() {
  const f = await buildFixture();
  const bKH = await prisma.block.create({ data: { code: "KH", name: "Khối Kế hoạch" } });
  const dKH = await prisma.department.create({ data: { code: "KHP", name: "Phòng Kế hoạch", blockId: bKH.id } });
  await prisma.user.update({ where: { id: f.empB.id }, data: { departmentId: dKH.id } });
  await saveUnitReps(f.adminA, "BLOCK", bKH.id, [f.tpB.id]);
  const hdqt = await prisma.user.create({ data: { code: "HDQT", fullName: "HĐQT", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dA.id, locationId: f.vp.id, evaluator: true, roles: { create: { role: Role.BOARD } } } });
  const [repA, repB, bks, lead] = await Promise.all([actorOf(f.tpA), actorOf(f.tpB), actorOf(f.viewer), actorOf(f.gd)]);
  const ans = (a: number, b: number) => ({ answers: { 1: { text: "Kết quả tốt", score: a }, 2: { score: b } } });
  const done = async (rep: typeof repA, id: string, a: number, b: number, final: boolean) => {
    const ver = async () => (await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).version;
    await saveEssaySheet(rep, id, await ver(), ans(a, b));
    await submitEssay(rep, id, await ver());
    if (!final) return;
    await forwardEssay(bks, id, await ver());
    await finalizeEssay(lead, id, await ver());
  };
  const a1 = await proposeEssay(repA, f.period.id, "USER", f.empVP.id);
  await done(repA, a1.id, 55, 38, true); // 93%
  const a2 = await proposeEssay(repA, f.period.id, "BLOCK", f.block.id);
  await done(repA, a2.id, 50, 30, false); // 80%, chờ BKS
  const b1 = await proposeEssay(repB, f.period.id, "USER", f.empB.id);
  await done(repB, b1.id, 60, 40, true); // 100%
  return { f, bKH, repA, repB, bks, lead, board: await actorOf(hdqt), outsider: await actorOf(f.emp) };
}

describe("Báo cáo & tổng quan theo phạm vi (đại diện: đơn vị được giao; BKS/Lãnh đạo/HĐQT: toàn bộ)", () => {
  it("phạm vi xem, trang chủ, xếp hạng toàn công ty nhưng chỉ hiện đơn vị mình", async () => {
    const { f, bKH, repA, repB, bks, lead, board, outsider } = await setup();
    expect(await viewScope(repA)).toEqual({ all: false, siteIds: [], blockIds: [f.block.id], assigned: 2 });
    expect(await viewScope(repB)).toEqual({ all: false, siteIds: [], blockIds: [bKH.id], assigned: 1 });
    for (const a of [bks, lead, board]) expect(await viewScope(a)).toEqual({ all: true });
    expect(await canSeeOverview(outsider)).toBe(false);
    expect(await homeFor(outsider)).toBe("/huong-dan");
    expect(await homeFor(repA)).toBe("/tong-quan");
    await expectCode(periodReport(outsider, f.period.id), "FORBIDDEN");

    const ra = await periodReport(repA, f.period.id);
    expect(ra.all).toBe(false);
    expect(ra.units!.blocks.map((b) => b.name)).toEqual(["Khối Thi công"]);
    expect(ra.essayInd!.rows.map((r) => [r.snapshot.name, r.rank, r.percent])).toEqual([["EMPVP", 2, 93]]); // hạng toàn công ty
    expect(ra.essayUnit!.rows.map((r) => r.status)).toEqual(["IN_REVIEW"]);
    expect(ra.essayInd!.progress).toMatchObject({ total: 1 });
    const rb = await periodReport(repB, f.period.id);
    expect(rb.essayInd!.rows.map((r) => r.snapshot.name)).toEqual(["EMPB"]);
    expect(rb.essayUnit!.rows).toEqual([]);

    const all = await periodReport(board, f.period.id);
    expect(all.all).toBe(true);
    expect(all.essayInd!.rows.map((r) => [r.snapshot.name, r.rank])).toEqual([["EMPB", 1], ["EMPVP", 2]]);
    expect((await reportPeriods(repA)).map((p) => p.id)).toContain(f.period.id);
  });

  it("xuất Excel theo phạm vi; Việc của tôi đếm phiếu đến lượt", async () => {
    const { f, repA, bks, board } = await setup();
    const x = await exportReport(repA, f.period.id);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.buffer as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tự luận cá nhân VP", "Tự luận tập thể PB", "Thông tin"]);
    expect(wb.getWorksheet("Tự luận cá nhân VP")!.rowCount).toBe(2);
    expect(String(wb.getWorksheet("Thông tin")!.getRow(3).getCell(2).value)).toBe("Khối Thi công");
    const y = await exportReport(board, f.period.id);
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(y.buffer as unknown as ArrayBuffer);
    expect(wb2.getWorksheet("Tự luận cá nhân VP")!.rowCount).toBe(3);
    expect((await myTasks(bks)).essay).toBe(1); // phiếu tập thể chờ BKS
    expect((await myTasks(repA)).essay).toBe(0);
  });
});
