import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { commitAssignments, parseAssignmentFile, previewAssignments } from "@/server/services/assignments";
import { proposeEssay } from "@/server/services/essay";
import { planBchParts } from "@/server/services/bch-parts";
import { actorOf, buildFixture } from "./helpers";

type W = [name: string, dob: string, ev: string, w: number | null];
/** File giống "DANH SÁCH CBNV": sheet CBNV (cột Người đánh giá) + sheet "THONG KE NGUOI DANH GIA" (mỗi dòng 1 cặp, cột Phân bổ trọng số 0–1) */
async function fileOf(rows: [string, string, string][], weights: W[] | null) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("CBNV");
  ws.getRow(10).values = ["SĐ", "STT", "HỌ VÀ TÊN", "NGÀY SINH", "GIỚI TÍNH", "CHỨC VỤ", "CÔNG TRÌNH", "KHU VỰC", "TÊN CỤM CÔNG TRÌNH", "NGƯỜI ĐÁNH GIÁ"];
  rows.forEach(([name, dob, ev], i) => { ws.getRow(12 + i).values = [i + 1, i + 1, name, dob ? new Date(`${dob.split("/").reverse().join("-")}T00:00:00Z`) : null, null, "Kỹ sư", null, null, null, ev]; });
  if (weights) {
    const t = wb.addWorksheet("THONG KE NGUOI DANH GIA");
    t.getRow(5).values = ["STT", "NGƯỜI ĐÁNH GIÁ", "SỐ LƯỢNG CBNV ĐÁNH GIÁ"]; // bảng tổng (không có Họ và tên) → bỏ qua
    t.getRow(26).values = ["STT", "HỌ VÀ TÊN", "NGÀY SINH", "GIỚI TÍNH", "CHỨC VỤ", "CÔNG TRÌNH", "KHU VỰC", "TÊN CỤM CÔNG TRÌNH", "NGƯỜI ĐÁNH GIÁ", "TẤT CẢ NGƯỜI ĐÁNH GIÁ", "SỐ NGƯỜI ĐÁNH GIÁ", "PHÂN BỔ TRỌNG SỐ"];
    t.getRow(27).values = ["I", "TPA"]; // dòng nhóm theo người đánh giá
    weights.forEach(([name, dob, ev, w], i) => { t.getRow(28 + i).values = [i + 1, name, dob, null, null, null, null, null, ev, null, null, w]; });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("Phân công chấm: trọng số kiêm nhiệm theo người đánh giá (sheet Phân bổ trọng số)", () => {
  it("đọc trọng số khớp tên + ngày sinh; kiểm tổng 100%; ghi vào phân công; phiếu tự luận dùng đúng trọng số; nhập lại đổi trọng số phiếu chưa chốt", async () => {
    const f = await buildFixture();
    const rows: [string, string, string][] = [["EMPVP", "02/07/1991", "TPA\nTPB"], ["EMP", "", "CHT"]];
    // Đọc file: trọng số 0–1 → %, khớp theo tên + ngày sinh
    const parsed = await parseAssignmentFile(await fileOf(rows, [["EMPVP", "02/07/1991", "TPA", 0.7], ["EMPVP", "02/07/1991", "TPB", 0.3], ["EMP", "", "CHT", 1]]));
    expect(parsed[0].weightSheet).toBe("THONG KE NGUOI DANH GIA");
    expect([...parsed[0].weights!.entries()].map(([k, v]) => [k, Math.round(v * 100) / 100])).toEqual([["tpa", 70], ["tpb", 30]]);

    // Tổng ≠ 100% / thiếu trọng số → lỗi, không ghi được
    const bad = await previewAssignments(f.adminA, "ds.xlsx", await fileOf(rows, [["EMPVP", "02/07/1991", "TPA", 0.7], ["EMPVP", "02/07/1991", "TPB", 0.2]]));
    expect(bad.errors.map((e) => e.message)).toEqual([expect.stringContaining("tổng trọng số 90% ≠ 100%")]);
    const miss = await previewAssignments(f.adminA, "ds.xlsx", await fileOf(rows, [["EMPVP", "02/07/1991", "TPA", 1]]));
    expect(miss.errors[0].message).toContain("thiếu trọng số của TPB");

    // Hợp lệ: 1 CBNV kiêm nhiệm dùng trọng số file; người 1 người chấm → không lưu trọng số
    const p = await previewAssignments(f.adminA, "ds.xlsx", await fileOf(rows, [["EMPVP", "02/07/1991", "TPA", 0.7], ["EMPVP", "02/07/1991", "TPB", 0.3], ["EMP", "", "CHT", 1]]));
    expect(p).toMatchObject({ errors: [], multi: 1, weighted: 1, weightSheet: "THONG KE NGUOI DANH GIA" });
    await commitAssignments(f.adminA, p.batchId);
    const pairs = await prisma.evalAssign.findMany({ include: { evaluator: true } });
    expect(pairs.map((x) => [x.evaluator.code, x.weight === null ? null : Number(x.weight)]).sort()).toEqual([["CHT", null], ["TPA", 70], ["TPB", 30]]);

    // KPI chức danh: kế hoạch chia phần theo trọng số file
    const u = await prisma.user.findUniqueOrThrow({ where: { id: f.empVP.id }, select: { id: true, siteId: true, projectWeights: true, projects: { select: { id: true, code: true, name: true, siteId: true } } } });
    expect((await planBchParts(prisma, u)).map((x) => [x.evaluatorId === f.tpA.id ? "TPA" : "TPB", x.weight])).toEqual([["TPA", 70], ["TPB", 30]]);

    // Phiếu tự luận: mỗi người chấm 1 phiếu, trọng số 70 / 30 (không chia đều)
    await proposeEssay(await actorOf(f.tpA), f.period.id, "USER", f.empVP.id);
    const ws = async () => (await prisma.essaySheet.findMany({ where: { subjectId: f.empVP.id } })).map((x) => [x.assessorId === f.tpA.id ? "TPA" : "TPB", Number(x.weight)]).sort();
    expect(await ws()).toEqual([["TPA", 70], ["TPB", 30]]);

    // Nhập lại với 40 / 60 → phiếu chưa chốt cập nhật; báo số trọng số thay đổi
    const p2 = await previewAssignments(f.adminA, "ds.xlsx", await fileOf(rows, [["EMPVP", "02/07/1991", "TPA", 0.4], ["EMPVP", "02/07/1991", "TPB", 0.6]]));
    expect(p2.diff).toMatchObject({ added: 0, removed: 0, reweighted: 2 });
    await commitAssignments(f.adminA, p2.batchId);
    expect(await ws()).toEqual([["TPA", 40], ["TPB", 60]]);

    // Có phiếu đã chốt trong đợt → giữ nguyên trọng số đã có (không đổi điểm đã chốt)
    await prisma.essaySheet.updateMany({ where: { subjectId: f.empVP.id, assessorId: f.tpA.id }, data: { status: "FINALIZED" } });
    const p3 = await previewAssignments(f.adminA, "ds.xlsx", await fileOf(rows, [["EMPVP", "02/07/1991", "TPA", 0.5], ["EMPVP", "02/07/1991", "TPB", 0.5]]));
    await commitAssignments(f.adminA, p3.batchId);
    expect(await ws()).toEqual([["TPA", 40], ["TPB", 60]]);

    // File không có sheet trọng số → chia tự động như cũ
    const p4 = await previewAssignments(f.adminA, "ds.xlsx", await fileOf(rows, null));
    expect(p4).toMatchObject({ weightSheet: null, weighted: 0, errors: [] });
  });
});
