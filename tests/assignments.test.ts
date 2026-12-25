import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { commitAssignments, evaluatorsFromNote, parseAssignmentFile, previewAssignments, previewAssignmentsFromNotes, splitEvaluators } from "@/server/services/assignments";
import { proposalBoard } from "@/server/services/proposals";
import { setRoles } from "@/server/services/accounts";
import { canSeeOverview } from "@/server/services/access";
import { forwardEssay, getEssayView, listEssaySheets, myEssayTasks, proposeEssay, returnEssay, saveEssaySheet, essaySummary, submitEssay, withdrawEssay } from "@/server/services/essay";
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

  it("chỉ thấy CBNV mình chấm; kiêm nhiệm mỗi người chấm 1 phiếu tự luận riêng, điểm chung chia đều; nhập lại → phiếu chưa chốt theo người chấm mới", async () => {
    const f = await buildFixture();
    const [cht, tpA, tpB] = await Promise.all([actorOf(f.cht), actorOf(f.tpA), actorOf(f.tpB)]);
    // Bảng đề xuất: TPB chỉ thấy EMPB; TPA thấy EMP + EMPVP; không ai thấy người ngoài phân công
    const names = async (a: typeof tpB) => (await proposalBoard(a)).periods.flatMap((p) => p.blocks.flatMap((b) => b.members.map((m) => m.name))).sort();
    expect(await names(tpB)).toEqual(["EMPB"]);
    expect(await names(tpA)).toEqual(["EMP", "EMPVP"]);
    await expectCode(proposeEssay(tpB, f.period.id, "USER", f.empVP.id), "FORBIDDEN");

    // EMP kiêm nhiệm (CHT + TPA): đề xuất 1 lần → mỗi người 1 phiếu riêng, 50% / 50%
    const { id, parts } = await proposeEssay(cht, f.period.id, "USER", f.emp.id);
    expect(parts).toBe(2);
    await expectCode(proposeEssay(tpA, f.period.id, "USER", f.emp.id), "CONFLICT");
    const rows = await prisma.essaySheet.findMany({ where: { subjectId: f.emp.id }, orderBy: { createdAt: "asc" } });
    expect(rows.map((x) => [x.assessorIds, x.assessorId, Number(x.weight)])).toEqual([[[f.cht.id], f.cht.id, 50], [[f.tpA.id], f.tpA.id, 50]]);
    const idA = rows.find((x) => x.assessorId === f.tpA.id)!.id;
    expect(rows[0].id).toBe(id);
    const m = (await proposalBoard(tpA)).periods[0].blocks.flatMap((b) => b.members).find((x) => x.id === f.emp.id)!;
    expect([m.sheet?.id, m.parts.map((o) => [o.site, o.weight, o.mine])]).toEqual([idA, [["CHT", 50, false], ["TPA", 50, true]]]);

    // Mỗi người chỉ chấm phiếu của mình
    await expectCode(saveEssaySheet(tpA, id, rows[0].version, { answers: { 1: { text: "TPA", score: 40 } } }), "FORBIDDEN");
    await saveEssaySheet(cht, id, rows[0].version, { answers: { 1: { text: "CHT ghi", score: 30 } } });
    await saveEssaySheet(tpA, idA, rows[1].version, { answers: { 1: { text: "TPA ghi", score: 50 } } });
    const g = (await getEssayView(tpA, idA)).group!;
    // Người chấm Cấp 1 chỉ thấy phần mình — không thấy điểm người chấm khác, không có điểm chung
    expect(g.parts.map((x) => [x.assessor, x.weight, x.canOpen])).toEqual([["TPA", 50, true]]);
    expect([g.hidden, g.percent]).toEqual([1, null]);
    await expectCode(getEssayView(tpA, id), "FORBIDDEN");
    await expectCode(getEssayView(tpB, idA), "FORBIDDEN");
    expect((await listEssaySheets(tpB)).map((x) => x.id)).not.toContain(id);
    // Tổng hợp: 1 dòng / người, điểm chung; người chấm mở phiếu của mình
    const sum = (await essaySummary(f.adminA, f.period.id)).rows.filter((r) => r.subjectType === "USER");
    expect(sum.length).toBe(1);
    expect(sum[0]).toMatchObject({ coverage: 100, official: false });
    expect(sum[0].percent).toBe(Math.round(((sum[0].parts[0].percent! + sum[0].parts[1].percent!) / 2) * 100) / 100);
    expect((await essaySummary(tpA, f.period.id)).rows.map((r) => r.id)).toEqual([]); // phiếu nháp: chưa thống kê cho người chấm
    expect((await essaySummary(tpB, f.period.id)).rows.map((r) => r.id)).not.toContain(id);

    // Gửi: chưa đủ phiếu → BKS chưa có việc; đủ → 1 phiếu gộp (điểm bình quân, nội dung ghép theo người chấm)
    const bks = await actorOf(f.viewer);
    const full = (sc: number, t: string) => ({ answers: { 1: { text: t, score: sc }, 2: { score: 20 } } });
    await saveEssaySheet(cht, id, (await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).version, full(30, "CHT ghi"));
    await saveEssaySheet(tpA, idA, (await prisma.essaySheet.findUniqueOrThrow({ where: { id: idA } })).version, full(50, "TPA ghi"));
    const ev = async (x: string) => (await prisma.essaySheet.findUniqueOrThrow({ where: { id: x } })).version;
    await submitEssay(cht, id, await ev(id));
    expect(await myEssayTasks(bks)).toEqual([]);
    await submitEssay(tpA, idA, await ev(idA));
    expect((await myEssayTasks(bks)).map((x) => x.id)).toEqual([id]);
    const mv = await getEssayView(bks, id);
    expect(mv.merged).toBe(true);
    expect(mv.stages[0].input!.answers["1"]).toEqual({ text: "CHT: CHT ghi\nTPA: TPA ghi", score: 40 });
    expect(mv.l1By!["1"]).toBe("CHT (50%): 30\nTPA (50%): 50");
    await expectCode(forwardEssay(bks, idA, await ev(idA)), "FORBIDDEN"); // chỉ phiếu gộp
    // BKS trả lại → cả 2 người chấm Cấp 1
    await returnEssay(bks, id, await ev(id), "Bổ sung minh chứng");
    expect((await prisma.essaySheet.findMany({ where: { subjectId: f.emp.id } })).map((x) => x.status)).toEqual(["RETURNED", "RETURNED"]);

    // Nhập lại: EMP = TPB + TPA (TPB thay CHT) → phiếu chưa chốt của CHT chuyển cho TPB; TPA giữ phiếu mình
    const p = await previewAssignments(f.adminA, "ds2.xlsx", await fileOf([["EMP", "TPB\nTPA"], ["EMPVP", "TPA"]]));
    expect(p.diff).toMatchObject({ added: 1, removed: 2, unchanged: 2 });
    expect(await commitAssignments(f.adminA, p.batchId)).toEqual({ pairs: 3, sheetsUpdated: 1 });
    expect(await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).toMatchObject({ assessorIds: [f.tpB.id], assessorId: f.tpB.id });
    expect(await prisma.essaySheet.findUniqueOrThrow({ where: { id: idA } })).toMatchObject({ assessorIds: [f.tpA.id] });
    await expectCode(getEssayView(cht, id), "FORBIDDEN");
    expect((await getEssayView(tpB, id)).access.edit).toBe(true);
    const log = await prisma.auditLog.findFirst({ where: { action: "assign.imported" }, orderBy: { at: "desc" } });
    expect(log?.after).toMatchObject({ pairs: 3, sheetsUpdated: 1 });
  });

  it("phiếu tự luận chấm chung cũ (trước khi tách) → đề xuất lại tách: người lập giữ phiếu, người kia nhận phiếu riêng; bỏ đề xuất xoá mọi phiếu", async () => {
    const f = await buildFixture();
    const [cht, tpA] = await Promise.all([actorOf(f.cht), actorOf(f.tpA)]);
    const { id } = await proposeEssay(cht, f.period.id, "USER", f.emp.id);
    // Giả lập dữ liệu cũ: 1 phiếu chung CHT + TPA
    await prisma.essaySheet.deleteMany({ where: { subjectId: f.emp.id, id: { not: id } } });
    await prisma.essaySheet.update({ where: { id }, data: { weight: null, assessorIds: [f.cht.id, f.tpA.id] } });
    const { id: idA, parts } = await proposeEssay(tpA, f.period.id, "USER", f.emp.id);
    expect(parts).toBe(1);
    const rows = await prisma.essaySheet.findMany({ where: { subjectId: f.emp.id }, orderBy: { createdAt: "asc" } });
    expect(rows.map((x) => [x.id, x.assessorIds, Number(x.weight)])).toEqual([[id, [f.cht.id], 50], [idA, [f.tpA.id], 50]]);
    await withdrawEssay(tpA, idA);
    expect(await prisma.essaySheet.count({ where: { subjectId: f.emp.id } })).toBe(0);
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
    await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id, evaluatorId: { not: f.cht.id } } }); // 1 người chấm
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
    expect(bks.visibleStages).toEqual([0, 1, 2]); // BKS thấy cả cột Lãnh đạo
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

describe("Phân công: sheet CBNV chưa đủ 6 tháng", () => {
  it("CBNV ở sheet “chưa đủ 6 tháng” vẫn được phân công và đánh dấu chưa đủ 6 tháng; sheet chính = đủ 6 tháng", async () => {
    const f = await buildFixture();
    await prisma.user.update({ where: { id: f.emp.id }, data: { tenureShort: true } }); // trước đây chưa đủ → nay đủ
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("CBNV");
    ws.getRow(10).values = ["SĐ", "STT", "HỌ VÀ TÊN", "NGÀY SINH", "GIỚI TÍNH", "CHỨC VỤ", "CÔNG TRÌNH", "KHU VỰC", "TÊN CỤM CÔNG TRÌNH", "NGƯỜI ĐÁNH GIÁ"];
    ws.getRow(11).values = [1, 1, "EMP", null, null, "Kỹ sư", null, null, null, "CHT"];
    const gone = await prisma.user.create({ data: { code: "NGHI01", fullName: "Người Đã Nghỉ", positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.emp.locationId } });
    const sh = wb.addWorksheet("DS CHUA DU 6 THANG");
    sh.getCell("A1").value = "DANH SÁCH CBNV CHƯA ĐỦ 6 THÁNG LÀM VIỆC";
    sh.getRow(4).values = ["STT", "HỌ VÀ TÊN", "NGÀY SINH", "GIỚI TÍNH", "CHỨC VỤ", "CÔNG TRÌNH", "KHU VỰC", "TÊN CỤM CÔNG TRÌNH", "NGƯỜI ĐÁNH GIÁ"];
    sh.getRow(5).values = [1, "EMPB", null, null, "Kỹ sư", null, null, null, "TPB"];
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const rows = await parseAssignmentFile(buf);
    expect(rows.map((r) => [r.name, r.short])).toEqual([["EMP", false], ["EMPB", true]]);
    const p = await previewAssignments(f.adminA, "ds.xlsx", buf);
    expect([p.errors, p.subjects, p.tenure]).toEqual([[], 2, { full: 1, short: 1, changed: 2 }]);
    expect(Object.fromEntries(p.evaluators.map((e) => [e.id, [e.count, e.short]]))).toEqual({ [f.cht.id]: [1, 0], [f.tpB.id]: [1, 1] });
    await commitAssignments(f.adminA, p.batchId);
    const us = await prisma.user.findMany({ where: { id: { in: [f.emp.id, f.empB.id, f.empVP.id] } }, select: { id: true, tenureShort: true } });
    expect(Object.fromEntries(us.map((u) => [u.id, u.tenureShort]))).toEqual({ [f.emp.id]: false, [f.empB.id]: true, [f.empVP.id]: false });
    expect(await prisma.evalAssign.count({ where: { userId: f.empB.id, evaluatorId: f.tpB.id } })).toBe(1);
    // CBNV không có trong file (cả 2 sheet) → liệt kê; chỉ khoá khi quản trị chọn; không đụng tài khoản đánh giá
    expect(p.absent!.map((x) => x.id)).toContain(gone.id);
    expect(p.absent!.map((x) => x.id)).not.toContain(f.emp.id);
    expect(p.absent!.some((x) => x.id === f.tpB.id)).toBe(false);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: gone.id } })).active).toBe(true);
    const p2 = await previewAssignments(f.adminA, "ds.xlsx", buf);
    const c2 = await commitAssignments(f.adminA, p2.batchId, { lockAbsent: true });
    expect(c2.locked).toBe(p2.absent!.length);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: gone.id } })).active).toBe(false);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } })).active).toBe(true);
    // File không có sheet chưa đủ 6 tháng → giữ nguyên, không xét người vắng mặt
    const p3 = await previewAssignments(f.adminA, "ds.xlsx", await fileOf([["EMP", "CHT"]]));
    expect([p3.tenure, p3.absent]).toEqual([null, null]);
  });
});

describe("Phân công: cột EMAIL trong file", () => {
  it("điền email cho CBNV chưa có; giữ email đang có; email dùng chung / ghi chữ thì không điền", async () => {
    const f = await buildFixture();
    const mk = (code: string, fullName: string, email: string | null = null) => prisma.user.create({ data: { code, fullName, email, positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.emp.locationId } });
    const [a, b, c, d, e] = [await mk("M1", "Mai Một"), await mk("M2", "Mai Hai", "cu@tanminhnhan.com.vn"), await mk("M3", "Mai Ba"), await mk("M4", "Mai Bốn"), await mk("M5", "Mai Năm")];
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("CBNV");
    ws.getRow(3).values = ["STT", "HỌ VÀ TÊN", "NGÀY SINH", "NGƯỜI ĐÁNH GIÁ"];
    ["Mai Một", "Mai Hai", "Mai Ba", "Mai Bốn", "Mai Năm"].forEach((n, i) => { ws.getRow(4 + i).values = [i + 1, n, null, "CHT"]; });
    const tk = wb.addWorksheet("THONG KE");
    tk.getRow(2).values = ["STT", "HỌ VÀ TÊN", "NGÀY SINH", "NGƯỜI ĐÁNH GIÁ", "PHÂN BỔ TRỌNG SỐ", "EMAIL"];
    [["Mai Một", "Mot@tanminhnhan.com.vn"], ["Mai Hai", "moi@tanminhnhan.com.vn"], ["Mai Ba", "chung@tanminhnhan.com.vn"], ["Mai Bốn", "chung@tanminhnhan.com.vn"], ["Mai Năm", "Chưa có email trong file HCNS"]].forEach(([n, m], i) => { tk.getRow(3 + i).values = [i + 1, n, null, "CHT", 1, m]; });
    const p = await previewAssignments(f.adminA, "ds.xlsx", Buffer.from(await wb.xlsx.writeBuffer()));
    expect(p.errors).toEqual([]);
    expect(p.email).toMatchObject({ fill: 1, same: 0, missing: ["Mai Năm"] });
    expect(p.email!.conflicts).toHaveLength(3);
    expect(await commitAssignments(f.adminA, p.batchId)).toMatchObject({ emailed: 1 });
    const us = await prisma.user.findMany({ where: { id: { in: [a, b, c, d, e].map((x) => x.id) } }, orderBy: { code: "asc" }, select: { email: true } });
    expect(us.map((x) => x.email)).toEqual(["mot@tanminhnhan.com.vn", "cu@tanminhnhan.com.vn", null, null, null]);
    expect((await previewAssignments(f.adminA, "ds.xlsx", await fileOf([["EMP", "CHT"]]))).email).toBeNull();
  });
});
