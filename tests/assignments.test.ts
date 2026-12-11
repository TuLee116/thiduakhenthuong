import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { commitAssignments, evaluatorsFromNote, parseAssignmentFile, previewAssignments, previewAssignmentsFromNotes, splitEvaluators } from "@/server/services/assignments";
import { proposalBoard } from "@/server/services/proposals";
import { setRoles } from "@/server/services/accounts";
import { canSeeOverview } from "@/server/services/access";
import { getEssayView, listEssaySheets, myEssayTasks, proposeEssay, saveEssaySheet, essaySummary } from "@/server/services/essay";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** File giống mẫu "DANH SÁCH CBNV": vài dòng tiêu đề công ty, dòng tiêu đề cột ở dòng 10, dòng nhóm (không có người đánh giá) xen giữa */
async function fileOf(rows: [string, string][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("CBNV");
  ws.getCell("A1").value = "CÔNG TY …";
  ws.getRow(10).values = ["SĐ", "STT", "HỌ VÀ TÊN", "NGÀY SINH", "GIỚI TÍNH", "CHỨC VỤ", "CÔNG TRÌNH", "KHU VỰC", "TÊN CỤM CÔNG TRÌNH", "NGƯỜI ĐÁNH GIÁ"];
  ws.getRow(11).values = [null, null, "TỔNG CỘNG"];
  ws.getRow(12).values = [null, "I", "KHU VỰC 1"];
  rows.forEach(([name, ev], i) => { ws.getRow(13 + i).values = [i + 1, i + 1, name, null, null, "Kỹ sư", null, null, null, ev]; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("Phân công chấm cá nhân (cột Người đánh giá)", () => {
  it("đọc file: tách 2–3 người chấm, bỏ Lãnh đạo / Không xét, bỏ dòng nhóm", async () => {
    expect(splitEvaluators("Đinh Thành Luân\nNguyễn Hưng\n")).toEqual(["Đinh Thành Luân", "Nguyễn Hưng"]);
    const rows = await parseAssignmentFile(await fileOf([["A", "X\nY"], ["B", "Lãnh đạo"], ["C", "Không xét"], ["D", "X"]]));
    expect(rows.map((r) => [r.row, r.name, r.evaluators, r.skip])).toEqual([[13, "A", ["X", "Y"], null], [14, "B", [], "Lãnh đạo"], [15, "C", [], "Không xét"], [16, "D", ["X"], null]]);
  });

  it("xem trước → ghi: khớp theo họ tên, cảnh báo / lỗi rõ; thay toàn bộ phân công cũ", async () => {
    const f = await buildFixture();
    await prisma.user.update({ where: { id: f.empB.id }, data: { fullName: "Nguyễn Văn B (GS)" } });
    const buf = await fileOf([
      ["EMP", "CHT\nTPA"], // kiêm nhiệm 2 người chấm
      ["EMPVP", "tpa"], // không phân biệt hoa thường
      ["Nguyễn Văn B", "TPB"], // bỏ hậu tố (GS) khi chỉ 1 người trùng
      ["FIN", "Lãnh đạo"],
      ["GD", "Không xét"],
      ["TPA", "TPA"], // tự chấm mình (Hội đồng chấm) → vẫn phân công, cảnh báo
      ["Người lạ", "CHT"], // không có tài khoản → bỏ, cảnh báo
    ]);
    const p = await previewAssignments(f.adminA, "ds.xlsx", buf);
    expect(p).toMatchObject({ rows: 7, subjects: 4, pairs: 5, multi: 1, skipped: 2, errors: [] });
    expect(p.warnings.map((w) => w.row)).toEqual([18, 19]);
    expect(p.evaluators.map((e) => [e.name, e.count, e.multi]).sort()).toEqual([["CHT", 1, 1], ["TPA", 3, 1], ["TPB", 1, 0]]);

    const bad = await previewAssignments(f.adminA, "ds.xlsx", await fileOf([["EMP", "Không Có Ai"]]));
    expect(bad.errors[0].message).toContain("Không Có Ai");
    await expectCode(commitAssignments(f.adminA, bad.batchId), "VALIDATION");

    await commitAssignments(f.adminA, p.batchId);
    await expectCode(commitAssignments(f.adminA, p.batchId), "CONFLICT"); // không ghi 2 lần
    const pairs = await prisma.evalAssign.findMany({ include: { evaluator: true, user: true } });
    expect(pairs.map((x) => `${x.evaluator.code}>${x.user.code}`).sort()).toEqual(["CHT>EMP", "TPA>EMP", "TPA>EMPVP", "TPA>TPA", "TPB>EMPB"]);
    await expectCode(previewAssignments(await actorOf(f.emp), "ds.xlsx", buf), "FORBIDDEN"); // chỉ quản trị
  });

  it("chỉ thấy CBNV mình chấm; kiêm nhiệm chấm chung 1 phiếu; nhập lại → cập nhật người chấm phiếu chưa chốt", async () => {
    const f = await buildFixture();
    const [cht, tpA, tpB] = await Promise.all([actorOf(f.cht), actorOf(f.tpA), actorOf(f.tpB)]);
    // Bảng đề xuất: TPB chỉ thấy EMPB; TPA thấy EMP + EMPVP; không ai thấy người ngoài phân công
    const names = async (a: typeof tpB) => (await proposalBoard(a)).periods.flatMap((p) => p.blocks.flatMap((b) => b.members.map((m) => m.name))).sort();
    expect(await names(tpB)).toEqual(["EMPB"]);
    expect(await names(tpA)).toEqual(["EMP", "EMPVP"]);
    await expectCode(proposeEssay(tpB, f.period.id, "USER", f.empVP.id), "FORBIDDEN");

    // EMP kiêm nhiệm: CHT lập phiếu, TPA cùng thấy và sửa được; TPB không thấy
    const { id } = await proposeEssay(cht, f.period.id, "USER", f.emp.id);
    await expectCode(proposeEssay(tpA, f.period.id, "USER", f.emp.id), "CONFLICT");
    const s = await prisma.essaySheet.findUniqueOrThrow({ where: { id } });
    expect(s.assessorIds.sort()).toEqual([f.cht.id, f.tpA.id].sort());
    const v1 = (await saveEssaySheet(cht, id, s.version, { answers: { 1: { text: "CHT ghi", score: 30 } } })).version;
    const v2 = (await saveEssaySheet(tpA, id, v1, { answers: { 1: { text: "TPA bổ sung", score: 40 }, 2: { score: 20 } } })).version;
    await expectCode(saveEssaySheet(cht, id, v1, { answers: { 1: { text: "CHT ghi đè", score: 10 } } }), "CONFLICT"); // 2 người sửa cùng lúc → không ghi đè
    expect(v2).toBe(v1 + 1);
    expect((await getEssayView(tpA, id)).people.assessor).toContain("CHT");
    await expectCode(getEssayView(tpB, id), "FORBIDDEN");
    expect((await listEssaySheets(tpB)).map((x) => x.id)).not.toContain(id);
    expect((await essaySummary(tpB, f.period.id)).rows.map((r) => r.id)).not.toContain(id);
    expect((await essaySummary(tpA, f.period.id)).rows.map((r) => r.id)).toContain(id);

    // Nhập lại: EMP chỉ còn TPB chấm → phiếu chưa chốt đổi người chấm; CHT, TPA mất quyền
    const p = await previewAssignments(f.adminA, "ds2.xlsx", await fileOf([["EMP", "TPB"], ["EMPVP", "TPA"]]));
    expect(p.diff).toEqual({ added: 1, removed: 3, unchanged: 1 });
    expect(await commitAssignments(f.adminA, p.batchId)).toEqual({ pairs: 2, sheetsUpdated: 1 });
    expect(await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).toMatchObject({ assessorIds: [f.tpB.id], assessorId: f.tpB.id });
    await expectCode(getEssayView(cht, id), "FORBIDDEN");
    await expectCode(getEssayView(tpA, id), "FORBIDDEN");
    expect((await getEssayView(tpB, id)).access.edit).toBe(true);
    const log = await prisma.auditLog.findFirst({ where: { action: "assign.imported" }, orderBy: { at: "desc" } });
    expect(log?.after).toMatchObject({ pairs: 2, sheetsUpdated: 1 });
  });

  it("tự chấm (Hội đồng chấm): được chấm Cấp 1 phiếu của mình khi file ghi vậy, nhưng không tự duyệt Cấp 2", async () => {
    const f = await buildFixture();
    const [tpA, viewer, tpB] = await Promise.all([actorOf(f.tpA), actorOf(f.viewer), actorOf(f.tpB)]);
    await expectCode(proposeEssay(tpB, f.period.id, "USER", f.tpB.id), "FORBIDDEN"); // không có trong file → không tự chấm
    await prisma.evalAssign.createMany({ data: [{ evaluatorId: f.viewer.id, userId: f.viewer.id }, { evaluatorId: f.tpA.id, userId: f.tpA.id }] });
    expect((await proposalBoard(tpA)).periods.flatMap((p) => p.blocks.flatMap((b) => b.members.map((m) => m.name)))).toContain("TPA");

    // Người chấm kiêm thành viên BKS (VIEW): Cấp 1 tự chấm được
    const { id } = await proposeEssay(viewer, f.period.id, "USER", f.viewer.id);
    const v = await getEssayView(viewer, id);
    expect(v.access).toMatchObject({ edit: true, canSubmit: true });
    await saveEssaySheet(viewer, id, v.version, { answers: { 1: { text: "Tự chấm", score: 30 } } });
    expect((await myEssayTasks(viewer)).map((x) => x.id)).toContain(id);

    // Sang Cấp 2: BKS khác duyệt được, bản thân không tự duyệt
    await prisma.essaySheet.update({ where: { id }, data: { status: "IN_REVIEW" } });
    expect((await getEssayView(viewer, id)).access).toMatchObject({ myTurn: false, edit: false, canFinalize: false, canForward: false });
    expect((await myEssayTasks(viewer)).map((x) => x.id)).not.toContain(id);
    await prisma.userRole.create({ data: { userId: f.tpA.id, role: "INSPECTOR" } });
    expect((await getEssayView(await actorOf(f.tpA), id)).access.myTurn).toBe(true);
  });

  it("Cấp 1 không thấy cột / điểm BKS (máy chủ không gửi), BKS vẫn thấy đủ", async () => {
    const f = await buildFixture();
    const [cht, viewer] = await Promise.all([actorOf(f.cht), actorOf(f.viewer)]);
    const { id } = await proposeEssay(cht, f.period.id, "USER", f.emp.id);
    const v0 = (await getEssayView(cht, id)).version;
    await saveEssaySheet(cht, id, v0, { answers: { 1: { text: "Cấp 1", score: 10 } } });
    await prisma.essaySheet.update({ where: { id }, data: { status: "IN_REVIEW" } });
    const v1 = (await getEssayView(viewer, id)).version;
    await saveEssaySheet(viewer, id, v1, { answers: { 1: { text: "BKS sửa", score: 40 } } });

    const mine = await getEssayView(cht, id);
    expect(mine.visibleStages).toEqual([0]);
    expect(mine.stages[1].input).toBeNull();
    expect(JSON.stringify(mine)).not.toContain("BKS sửa");
    expect((await listEssaySheets(cht)).find((x) => x.id === id)?.total).toBe(10);
    expect((await essaySummary(cht, f.period.id)).rows.find((x) => x.id === id)?.total).toBe(10);

    const bks = await getEssayView(viewer, id);
    expect(bks.visibleStages).toEqual([0, 1]);
    expect(bks.stages[1].input).not.toBeNull();
  });

  it("Người đánh giá trùng tên với 1 bản ghi CBNV (danh sách ①) → ưu tiên tài khoản đánh giá, không báo trùng", async () => {
    const f = await buildFixture();
    await prisma.user.create({ data: { code: "TPB-CBNV", fullName: "TPB", evaluator: false, positionId: f.empB.positionId, gradeId: f.empB.gradeId, departmentId: f.empB.departmentId, locationId: f.empB.locationId } });
    const p = await previewAssignments(f.adminA, "ds.xlsx", await fileOf([["EMPB", "TPB"]]));
    expect(p.errors).toEqual([]);
    expect(p.evaluators.map((e) => e.id)).toEqual([f.tpB.id]);
  });

  it("Lấy phân công từ Ghi chú “NĐG: …” của danh sách ① (kiêm nhiệm, Lãnh đạo, phần sau dấu ; bỏ qua)", async () => {
    expect(evaluatorsFromNote("NĐG: Đặng Truyền, Đinh Thành Luân; CV gốc: Giám sát")).toEqual({ evaluators: ["Đặng Truyền", "Đinh Thành Luân"], skip: null });
    expect(evaluatorsFromNote("NĐG: Lãnh đạo")).toEqual({ evaluators: [], skip: "Lãnh đạo" });
    expect(evaluatorsFromNote("Đã báo book vé")).toBeNull();
    const f = await buildFixture();
    await prisma.evalAssign.deleteMany({});
    await prisma.user.update({ where: { id: f.emp.id }, data: { note: "NĐG: CHT, TPA; CT gốc: Cụm A" } });
    await prisma.user.update({ where: { id: f.empVP.id }, data: { note: "NĐG: TPA" } });
    await prisma.user.update({ where: { id: f.empB.id }, data: { note: "NĐG: Lãnh đạo" } });
    const p = await previewAssignmentsFromNotes(f.adminA);
    expect(p).toMatchObject({ subjects: 2, pairs: 3, multi: 1, skipped: 1, errors: [] });
    await commitAssignments(f.adminA, p.batchId);
    const tpA = await actorOf(f.tpA);
    expect((await proposalBoard(tpA)).periods.flatMap((x) => x.blocks.flatMap((b) => b.members.map((m) => m.name)).concat(x.sites.flatMap((st) => st.members.map((m) => m.name)))).sort()).toEqual(["EMP", "EMPVP"]);
  });
  it("Cấp 1 không gắn cụm / phòng ban (vd TGĐ): chỉ chấm đúng những người được phân công", async () => {
    const f = await buildFixture();
    const tgd = await prisma.user.create({ data: { code: "TGD", fullName: "Tổng Giám đốc", positionId: f.pos.id, gradeId: f.grade.id, departmentId: f.dB.id, locationId: f.vp.id } });
    await setRoles(f.adminA, tgd.id, { roles: ["MANAGER"], repUnits: [] }, "TGĐ chấm 3 người");
    const u = await prisma.user.findUniqueOrThrow({ where: { id: tgd.id }, include: { unitReps: true } });
    expect([u.evaluator, u.unitReps.length]).toEqual([true, 0]);
    await prisma.evalAssign.createMany({ data: [f.emp, f.empVP, f.empB].map((x) => ({ evaluatorId: tgd.id, userId: x.id })) });
    const a = await actorOf(u);
    expect(await canSeeOverview(a)).toBe(true);
    const b = await proposalBoard(a);
    const shown = b.periods[0].blocks.flatMap((x) => x.members.map((m) => m.id)).concat(b.periods[0].sites.flatMap((x) => x.members.map((m) => m.id)));
    expect(shown.sort()).toEqual([f.emp.id, f.empVP.id, f.empB.id].sort());
    expect(b.periods[0].blocks.every((x) => !x.unitSheet.enabled)).toBe(true); // không lập phiếu tập thể
  });
});
