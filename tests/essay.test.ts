import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, validatePeriod } from "@/server/services/periods";
import { saveUnitReps } from "@/server/services/org";
import { finalizeEssay, forwardEssay, getEssayView, proposeEssay, returnEssay, saveEssaySheet, saveEssayTemplate, savePeriodApprovers, savePeriodEssay, submitEssay, withdrawEssay } from "@/server/services/essay";
import { proposalBoard } from "@/server/services/proposals";
import { actorOf, buildFixture, expectCode } from "./helpers";

const cfg = {
  sections: [{ title: "Kết quả", questions: [{ id: "1.1", text: "Kết quả công việc", type: "TEXT_SCORE", max: 60 }, { id: "1.2", text: "Thái độ", type: "SCORE", max: 40 }] }, { title: "Đề xuất", questions: [{ id: "2.1", text: "Lý do đề xuất", type: "TEXT" }] }],
  grading: [{ label: "Xuất sắc", min: 90 }, { label: "Tốt", min: 80 }], fallback: "Đạt",
};
const full = (a = 55, b = 38) => ({ answers: { "1.1": { text: "Hoàn thành tốt", score: a }, "1.2": { score: b }, "2.1": { text: "Nổi bật quý IV" } } });

/** Quy trình mới, đợt không có bộ tiêu chí CBNV thường; đại diện Khối TC = TP A; BKS = viewer; Lãnh đạo = GĐ */
async function setup() {
  const f = await buildFixture({ open: false });
  await prisma.period.update({ where: { id: f.period.id }, data: { individualVersionIds: [], departmentVersionId: null } });
  await prisma.deptAssignment.deleteMany({ where: { periodId: f.period.id } });
  const ind = await saveEssayTemplate(f.adminA, null, { code: "tl-cn", name: "Tự luận cá nhân", kind: "INDIVIDUAL", config: cfg });
  const unit = await saveEssayTemplate(f.adminA, null, { code: "TL-TT", name: "Tự luận tập thể", kind: "UNIT", config: cfg });
  await saveUnitReps(f.adminA, "BLOCK", f.block.id, [f.tpA.id]);
  await savePeriodApprovers(f.adminA, f.period.id, { reviewerId: f.viewer.id, approverId: f.gd.id });
  await savePeriodEssay(f.adminA, f.period.id, { individualId: ind.id, unitId: unit.id });
  return { f, ind, unit, rep: await actorOf(f.tpA), bks: await actorOf(f.viewer), lead: await actorOf(f.gd), other: await actorOf(f.tpB) };
}

describe("Phiếu tự luận văn phòng – 3 cấp", () => {
  it("mẫu: kiểm tra hợp lệ (câu điểm cần tối đa, mã trùng)", async () => {
    const f = await buildFixture({ open: false });
    await expectCode(saveEssayTemplate(f.adminA, null, { code: "X1", name: "Sai", kind: "INDIVIDUAL", config: { sections: [{ title: "A", questions: [{ id: "1", text: "Q", type: "SCORE" }] }] } }), "VALIDATION");
    await saveEssayTemplate(f.adminA, null, { code: "X2", name: "Đúng", kind: "INDIVIDUAL", config: cfg });
    await expectCode(saveEssayTemplate(f.adminA, null, { code: "x2", name: "Trùng mã", kind: "INDIVIDUAL", config: cfg }), "VALIDATION");
  });

  it("đợt quy trình mới: không tạo hồ sơ tự đánh giá; đại diện lập phiếu tập thể + đề xuất cá nhân → BKS điều chỉnh → Lãnh đạo xác nhận", async () => {
    const { f, rep, bks, lead, other } = await setup();
    const v = await validatePeriod(f.period.id);
    expect(v.issues.filter((i) => i.severity === "error")).toEqual([]);
    const r = await openPeriod(f.adminA, f.period.id);
    expect(r.evaluations).toBe(0);

    const board = await proposalBoard(rep);
    const bl = board.periods[0].blocks[0];
    expect(bl.block.id).toBe(f.block.id);
    expect(bl.members.some((m) => m.id === f.emp.id)).toBe(true);
    expect(bl.members.some((m) => m.id === f.tpA.id)).toBe(false); // không tự đề xuất mình
    await expectCode(proposeEssay(other, f.period.id, "USER", f.emp.id), "FORBIDDEN");
    const { id: unitSheet } = await proposeEssay(rep, f.period.id, "BLOCK", f.block.id);
    await expectCode(proposeEssay(rep, f.period.id, "BLOCK", f.block.id), "CONFLICT");
    const { id } = await proposeEssay(rep, f.period.id, "USER", f.emp.id);
    await withdrawEssay(rep, id);
    const { id: sid } = await proposeEssay(rep, f.period.id, "USER", f.emp.id);

    let view = await getEssayView(rep, sid);
    let ver = (await saveEssaySheet(rep, sid, view.version, { answers: { "1.1": { text: "x", score: 70 } } }).catch((e) => { expect(e.code).toBe("VALIDATION"); return { version: view.version }; })).version;
    ver = (await saveEssaySheet(rep, sid, ver, { answers: { "1.1": { text: "Tốt", score: 50 } } })).version;
    await expectCode(submitEssay(rep, sid, ver), "VALIDATION"); // còn câu trống
    ver = (await saveEssaySheet(rep, sid, ver, full())).version;
    await submitEssay(rep, sid, ver);
    view = await getEssayView(bks, sid);
    expect(view.stages[1].input).toEqual(full()); // cấp 2 nhận sẵn = cấp 1
    expect(view.access).toMatchObject({ canForward: true, canFinalize: false });
    ver = (await saveEssaySheet(bks, sid, view.version, full(50, 38))).version;
    await forwardEssay(bks, sid, ver);
    view = await getEssayView(lead, sid);
    expect(view.access).toMatchObject({ edit: false, canFinalize: true, canReturn: true });
    await returnEssay(lead, sid, view.version, "Xem lại");
    await forwardEssay(bks, sid, (await prisma.essaySheet.findUniqueOrThrow({ where: { id: sid } })).version);
    await finalizeEssay(lead, sid, (await prisma.essaySheet.findUniqueOrThrow({ where: { id: sid } })).version);
    view = await getEssayView(lead, sid);
    expect(view.status).toBe("FINALIZED");
    expect(view.stages[1].result).toMatchObject({ total: 88, max: 100, percent: 88, classification: "Tốt" }); // kết quả = cấp 2
    expect(view.changed).toEqual(["1.1"]);
    await expectCode(getEssayView(other, sid), "FORBIDDEN");
    expect(await prisma.essaySheet.count({ where: { id: unitSheet } })).toBe(1);
  });

  it("KPI cụm tự phân công theo đại diện cụm khi mở đợt (người lập = đại diện, kiểm tra = BKS, chốt = Lãnh đạo)", async () => {
    const { f } = await setup();
    const tpl = await prisma.siteKpiTemplate.findFirstOrThrow();
    await prisma.period.update({ where: { id: f.period.id }, data: { siteKpiTemplateId: tpl.id } });
    const v1 = await validatePeriod(f.period.id);
    expect(v1.issues.some((i) => i.severity === "error" && i.message.includes("chưa cụm nào có đại diện"))).toBe(true);
    await saveUnitReps(f.adminA, "SITE", f.site.id, [f.cht.id]);
    const v2 = await validatePeriod(f.period.id);
    expect(v2.issues.filter((i) => i.severity === "error")).toEqual([]);
    await openPeriod(f.adminA, f.period.id);
    const sh = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    expect(sh).toMatchObject({ siteId: f.site.id, preparerId: f.cht.id, checkerId: "", finalizerId: "" }); // cấp 2/3 theo vai trò
    // Người giữ vai trò BKS / Lãnh đạo đều thấy phiếu ở bước của mình
    const { sheetAccess } = await import("@/server/services/site-kpi-sheets");
    const full = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sh.id }, include: { period: true } });
    expect(sheetAccess(await actorOf(f.viewer), { ...full, status: "IN_REVIEW" }).edit).toBe(true);
    expect(sheetAccess(await actorOf(f.tpB), { ...full, status: "IN_REVIEW" }).edit).toBe(false);
  });
});
