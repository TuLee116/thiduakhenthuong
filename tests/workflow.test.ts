import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  approve,
  finalize,
  getEvaluationView,
  reassignStep,
  reopen,
  returnForRevision,
  saveScores,
  submit,
} from "@/server/services/evaluations";
import { openPeriod, saveCriteriaVersion, saveRouteRules, validatePeriod, createPeriod, closePeriod, publishPeriod } from "@/server/services/periods";
import { exportResults, progress, results } from "@/server/services/reports";
import { deleteEvidence, evidenceDownloadUrl, uploadEvidence } from "@/server/services/evidence";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
const items = (ev: { id: string }, dh: [number, number], cl: number) =>
  prisma.evaluationItem.findMany({ where: { evaluationId: ev.id }, include: { criterion: true } }).then((its) =>
    its.map((i) => ({ criterionId: i.criterionId, input: i.criterion.code === "DH" ? { numerator: dh[0], denominator: dh[1] } : { value: cl } })),
  );
const ver = async (id: string) => (await prisma.evaluation.findUniqueOrThrow({ where: { id } })).version;

beforeEach(async () => {
  f = await buildFixture();
});

describe("Luồng hồ sơ cá nhân", () => {
  it("Tự chấm → BCH → Trưởng phòng → chốt; ví dụ 18/20 = 18 điểm; khóa sau chốt", async () => {
    const ev = await f.evalOf(f.emp);
    const me = await actorOf(f.emp);
    let v = (await saveScores(me, ev.id, ev.version, 0, await items(ev, [18, 20], 70))).version;
    const view0 = await getEvaluationView(me, ev.id);
    expect(view0.editTotals?.total).toBe("88");
    await submit(me, ev.id, v);

    // Tuyến nối tiếp: CHT → TPA → FIN
    const cht = await actorOf(f.cht);
    const tpA = await actorOf(f.tpA);
    const fin = await actorOf(f.fin);
    await expectCode(approve(tpA, ev.id, await ver(ev.id)), "FORBIDDEN"); // chưa tới lượt
    // BCH sửa điểm chất lượng 70 → 65 rồi xác nhận
    v = (await saveScores(cht, ev.id, await ver(ev.id), 1, [{ criterionId: (await items(ev, [18, 20], 65)).find((x) => "value" in x.input)!.criterionId, input: { value: 65 } }])).version;
    await approve(cht, ev.id, v, "Điều chỉnh chất lượng");
    await approve(tpA, ev.id, await ver(ev.id));
    await finalize(fin, ev.id, await ver(ev.id));

    const done = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id }, include: { steps: true } });
    expect(done.status).toBe("FINALIZED");
    expect(done.selfScore?.toString()).toBe("88");
    expect(done.finalScore?.toString()).toBe("83");
    expect(done.classification).toBe("Tốt");
    expect(done.steps.find((s) => s.level === 1)!.score?.toString()).toBe("83");

    // Khóa: không ai sửa được
    await expectCode(saveScores(me, ev.id, done.version, 0, await items(ev, [20, 20], 80)), "FORBIDDEN");
    await expectCode(saveScores(fin, ev.id, done.version, 3, await items(ev, [20, 20], 80)), "FORBIDDEN");

    // CBNV chưa thấy điểm chốt khi chưa công bố
    const own = await getEvaluationView(me, ev.id);
    expect(own.result.finalScore).toBeNull();
    expect(own.steps.every((s) => s.score === null)).toBe(true);

    // Mở lại: cần lý do, chỉ người chốt
    await expectCode(reopen(fin, ev.id, done.version, ""), "VALIDATION");
    await expectCode(reopen(tpA, ev.id, done.version, "sai"), "FORBIDDEN");
    await reopen(fin, ev.id, done.version, "Sai số liệu đúng hạn");
    const re = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } });
    expect(re.status).toBe("PENDING_FINAL");
    expect(re.finalScore).toBeNull();
    const log = await prisma.auditLog.findFirst({ where: { entityId: ev.id, action: "evaluation.reopened" } });
    expect(log?.reason).toBe("Sai số liệu đúng hạn");
    expect((log?.before as { finalScore: string }).finalScore).toBe("83");
  });

  it("Trả bổ sung có lý do → CBNV sửa → gửi lại đi lại từ cấp 1; lịch sử lưu nhật ký", async () => {
    const ev = await f.evalOf(f.emp);
    const me = await actorOf(f.emp);
    const v = (await saveScores(me, ev.id, ev.version, 0, await items(ev, [18, 20], 70))).version;
    await submit(me, ev.id, v);
    const cht = await actorOf(f.cht);
    await approve(cht, ev.id, await ver(ev.id));
    const tpA = await actorOf(f.tpA);
    await expectCode(returnForRevision(tpA, ev.id, await ver(ev.id), "  "), "VALIDATION");
    await returnForRevision(tpA, ev.id, await ver(ev.id), "Thiếu minh chứng");
    const cur = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } });
    expect(cur.status).toBe("RETURNED");
    expect(cur.returnReason).toBe("Thiếu minh chứng");
    const view = await getEvaluationView(me, ev.id);
    expect(view.access.editStage).toBe(0);
    expect(view.steps.find((s) => s.status === "RETURNED")?.comment).toBe("Thiếu minh chứng");
    const v2 = (await saveScores(me, ev.id, cur.version, 0, await items(ev, [19, 20], 72))).version;
    await submit(me, ev.id, v2);
    const cur2 = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id }, include: { steps: true } });
    expect(cur2.status).toBe("IN_REVIEW");
    expect(cur2.currentLevel).toBe(1);
    expect(cur2.steps.find((s) => s.level === 1)!.status).toBe("PENDING");
    const archived = await prisma.auditLog.findFirst({ where: { entityId: ev.id, action: "evaluation.review_scores_archived" } });
    expect(archived).not.toBeNull();
  });

  it("Tuyến một người duyệt chính (BCH) → chốt", async () => {
    f = await buildFixture({ reviewersForSite: "single" });
    const ev = await f.evalOf(f.emp);
    const steps = await prisma.evaluationStep.findMany({ where: { evaluationId: ev.id }, orderBy: { level: "asc" } });
    expect(steps.map((s) => [s.level, s.approverId, s.isFinal])).toEqual([[1, f.cht.id, false], [2, f.fin.id, true]]);
  });

  it("Chặn tự duyệt / tự chốt khi kiểm tra tuyến", async () => {
    f = await buildFixture({ open: false });
    await saveRouteRules(f.adminA, f.period.id, [
      { name: "Sai", priority: 0, departmentId: f.dA.id, reviewerIds: [f.tpA.id], finalizerId: f.fin.id },
    ]);
    const v = await validatePeriod(f.period.id);
    expect(v.ok).toBe(false);
    expect(v.issues.some((i) => i.message.includes("tự duyệt") && i.ref?.startsWith("TPA"))).toBe(true);
    await expectCode(openPeriod(f.adminA, f.period.id), "VALIDATION");
  });

  it("Thiếu tuyến / người duyệt bị khóa → không mở được đợt", async () => {
    f = await buildFixture({ open: false });
    await prisma.user.update({ where: { id: f.cht.id }, data: { active: false } });
    await saveRouteRules(f.adminA, f.period.id, [{ name: "Chỉ CT-A", priority: 0, siteId: f.site.id, reviewerIds: [f.cht.id], finalizerId: f.fin.id }]);
    const v = await validatePeriod(f.period.id);
    expect(v.issues.some((i) => i.message.includes("Thiếu tuyến"))).toBe(true);
    expect(v.issues.some((i) => i.message.includes("đã bị khóa"))).toBe(true);
  });

  it("Phân quyền chéo đơn vị: TP phòng khác không xem được hồ sơ, BĐH ngoài phạm vi không xem", async () => {
    const ev = await f.evalOf(f.empVP);
    await expectCode(getEvaluationView(await actorOf(f.tpB), ev.id), "NOT_FOUND");
    await expectCode(getEvaluationView(await actorOf(f.empB), ev.id), "NOT_FOUND");
    const adm = await getEvaluationView(f.adminA, ev.id); // quản trị xem được (chỉ xem), không chấm
    expect(adm.access.editStage).toBeNull();
    expect((await getEvaluationView(await actorOf(f.tpA), ev.id)).access.canView).toBe(true);
    expect((await getEvaluationView(await actorOf(f.bdh), ev.id)).access.isScopedViewer).toBe(true);
    expect((await getEvaluationView(await actorOf(f.viewer), ev.id)).access.canView).toBe(true);
    // Người xem theo phạm vi không được chấm
    const vw = await getEvaluationView(await actorOf(f.viewer), ev.id);
    expect(vw.access.editStage).toBeNull();
  });

  it("Nộp trùng: 2 yêu cầu gửi cùng lúc chỉ 1 thành công", async () => {
    const ev = await f.evalOf(f.empVP);
    const me = await actorOf(f.empVP);
    const v = (await saveScores(me, ev.id, ev.version, 0, await items(ev, [10, 10], 80))).version;
    const rs = await Promise.allSettled([submit(me, ev.id, v), submit(me, ev.id, v)]);
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const err = rs.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(["CONFLICT", "FORBIDDEN"]).toContain(err.reason.code);
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id, subjectUserId: f.empVP.id } })).toBe(1);
  });

  it("Hai thao tác duyệt đồng thời / ghi đè: chỉ 1 thành công, cái còn lại báo xung đột", async () => {
    const ev = await f.evalOf(f.empVP);
    const me = await actorOf(f.empVP);
    await submit(me, ev.id, (await saveScores(me, ev.id, ev.version, 0, await items(ev, [10, 10], 80))).version);
    const tpA = await actorOf(f.tpA);
    const v = await ver(ev.id);
    const rs = await Promise.allSettled([approve(tpA, ev.id, v), returnForRevision(tpA, ev.id, v, "trả")]);
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    // Ghi đè dữ liệu cũ (version cũ) bị từ chối
    const stale = await saveScores(me, ev.id, ev.version, 0, await items(ev, [1, 10], 1)).catch((e) => e);
    expect(["FORBIDDEN", "CONFLICT"]).toContain(stale.code);
  });

  it("Hai người cùng lưu với cùng phiên bản → người sau bị chặn (không ghi đè im lặng)", async () => {
    const ev = await f.evalOf(f.empVP);
    const me = await actorOf(f.empVP);
    const rs = await Promise.allSettled([
      saveScores(me, ev.id, ev.version, 0, await items(ev, [5, 10], 50)),
      saveScores(me, ev.id, ev.version, 0, await items(ev, [9, 10], 75)),
    ]);
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((rs.find((r) => r.status === "rejected") as PromiseRejectedResult).reason.code).toBe("CONFLICT");
  });

  it("Chuyển người duyệt giữa đợt: giữ lịch sử + lý do; người cũ mất quyền, người mới thao tác được", async () => {
    const ev = await f.evalOf(f.empVP);
    const me = await actorOf(f.empVP);
    await submit(me, ev.id, (await saveScores(me, ev.id, ev.version, 0, await items(ev, [10, 10], 80))).version);
    await expectCode(reassignStep(f.adminA, ev.id, 1, f.tpB.id, ""), "VALIDATION");
    await expectCode(reassignStep(f.adminA, ev.id, 1, f.empVP.id, "x"), "VALIDATION"); // tự duyệt
    await reassignStep(f.adminA, ev.id, 1, f.tpB.id, "TP A nghỉ phép");
    await expectCode(approve(await actorOf(f.tpA), ev.id, await ver(ev.id)), "FORBIDDEN");
    await approve(await actorOf(f.tpB), ev.id, await ver(ev.id));
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: ev.id, action: "evaluation.step_reassigned" } });
    expect(log.reason).toBe("TP A nghỉ phép");
    expect((log.before as { approverId: string }).approverId).toBe(f.tpA.id);
    // TP A vẫn xem được (đã từng nằm trong tuyến? Không — đã bị thay) → không còn quyền
    await expectCode(getEvaluationView(await actorOf(f.tpA), ev.id), "NOT_FOUND");
  });

  it("Ảnh chụp lúc mở đợt: chuyển phòng ban sau khi mở không làm đổi báo cáo của đợt", async () => {
    const ev = await f.evalOf(f.emp);
    await prisma.user.update({ where: { id: f.emp.id }, data: { departmentId: f.dB.id, siteId: null, locationId: f.vp.id } });
    const after = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } });
    expect(after.snapDepartmentId).toBe(f.dA.id);
    expect(after.snapSiteId).toBe(f.site.id);
    expect((after.snapshot as { department: string }).department).toBe("Phòng Kỹ thuật");
    const r = await results(await actorOf(f.viewer), { periodId: f.period.id, siteId: f.site.id });
    expect(r.rows.map((x) => x.code)).toContain("EMP");
  });

  it("Khóa phiên bản tiêu chí khi mở đợt", async () => {
    const v = await prisma.criteriaVersion.findUniqueOrThrow({ where: { id: f.vI } });
    expect(v.status).toBe("LOCKED");
    await expectCode(
      saveCriteriaVersion(f.adminA, { setId: v.setId, versionId: v.id, appliesTo: {}, criteria: [{ code: "X", name: "X", maxScore: 10, weight: 1, method: "MANUAL", params: {}, decimals: 0, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false }] }),
      "VALIDATION",
    );
  });

  it("Người kiêm nhiệm: quy tắc đầu mối cá nhân thắng quy tắc theo công trình", async () => {
    f = await buildFixture({ open: false });
    await saveRouteRules(f.adminA, f.period.id, [
      { name: "VP KT", priority: 0, departmentId: f.dA.id, locationId: f.vp.id, reviewerIds: [f.tpA.id], finalizerId: f.fin.id },
      { name: "CT-A", priority: 0, siteId: f.site.id, reviewerIds: [f.cht.id], finalizerId: f.fin.id },
      { name: "Đầu mối EMP (kiêm nhiệm)", priority: 0, employeeId: f.emp.id, reviewerIds: [f.tpB.id], finalizerId: f.fin2.id },
      { name: "TP A", priority: 0, employeeId: f.tpA.id, reviewerIds: [], finalizerId: f.fin.id },
      { name: "ADMIN", priority: 0, employeeId: f.admin.id, reviewerIds: [f.tpA.id], finalizerId: f.fin.id },
    ]);
    await openPeriod(f.adminA, f.period.id);
    const ev = await f.evalOf(f.emp);
    const steps = await prisma.evaluationStep.findMany({ where: { evaluationId: ev.id }, orderBy: { level: "asc" } });
    expect(steps.map((s) => s.approverId)).toEqual([f.tpB.id, f.fin2.id]);
    expect((ev.snapshot as { routeRule: string }).routeRule).toBe("Đầu mối EMP (kiêm nhiệm)");
  });
});

describe("Phiếu phòng ban", () => {
  it("BĐH chấm → người chốt; đưa 30% bình quân điểm cá nhân vào điểm tập thể", async () => {
    // Một cá nhân phòng A được chốt 90%
    const ev = await f.evalOf(f.empVP);
    const me = await actorOf(f.empVP);
    await submit(me, ev.id, (await saveScores(me, ev.id, ev.version, 0, await items(ev, [10, 10], 70))).version);
    await approve(await actorOf(f.tpA), ev.id, await ver(ev.id));
    await finalize(await actorOf(f.fin), ev.id, await ver(ev.id));
    expect((await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } })).finalPercent?.toString()).toBe("90");

    const dev = await prisma.evaluation.findFirstOrThrow({ where: { periodId: f.period.id, subjectDeptId: f.dA.id }, include: { items: true } });
    const bdh = await actorOf(f.bdh);
    await expectCode(saveScores(await actorOf(f.tpA), dev.id, dev.version, 0, [{ criterionId: dev.items[0].criterionId, input: { value: 80 } }]), "NOT_FOUND");
    const v = (await saveScores(bdh, dev.id, dev.version, 0, [{ criterionId: dev.items[0].criterionId, input: { value: 80 } }])).version;
    await submit(bdh, dev.id, v);
    await expectCode(finalize(bdh, dev.id, await ver(dev.id)), "FORBIDDEN");
    await finalize(await actorOf(f.gd), dev.id, await ver(dev.id));
    const d = await prisma.evaluation.findUniqueOrThrow({ where: { id: dev.id } });
    expect(d.collectivePercent?.toString()).toBe("80");
    expect(d.individualAvgPercent?.toString()).toBe("90");
    expect(d.finalPercent?.toString()).toBe("83"); // 0.7×80 + 0.3×90
    expect(d.classification).toBe("Tốt");
  });
});

describe("Minh chứng", () => {
  const pdf = () => new File([Buffer.from("%PDF-1.4\n% test\n")], "bang-chung.pdf", { type: "application/pdf" });

  it("Chỉ người có quyền xem hồ sơ mới lấy được liên kết tải ngắn hạn", async () => {
    const ev = await f.evalOf(f.emp);
    const me = await actorOf(f.emp);
    const { id } = await uploadEvidence(me, ev.id, null, pdf());
    const url = await evidenceDownloadUrl(me, id);
    expect(url).toMatch(/exp=\d+&sig=/);
    expect(await evidenceDownloadUrl(await actorOf(f.cht), id)).toBeTruthy(); // người duyệt
    await expectCode(evidenceDownloadUrl(await actorOf(f.tpB), id), "NOT_FOUND");
    await expectCode(evidenceDownloadUrl(await actorOf(f.empB), id), "NOT_FOUND");
    expect(await evidenceDownloadUrl(f.adminA, id)).toBeTruthy(); // quản trị xem chi tiết hồ sơ
    await expectCode(deleteEvidence(f.adminA, id), "FORBIDDEN");
    // Người khác không xóa được
    await expectCode(deleteEvidence(await actorOf(f.cht), id), "FORBIDDEN");
    await deleteEvidence(me, id);
    await expectCode(evidenceDownloadUrl(me, id), "NOT_FOUND");
  });

  it("Giới hạn loại tệp và chặn đổi đuôi; người khác không tải lên được", async () => {
    const ev = await f.evalOf(f.emp);
    const me = await actorOf(f.emp);
    await expectCode(uploadEvidence(me, ev.id, null, new File([Buffer.from("MZ...")], "virus.exe")), "VALIDATION");
    await expectCode(uploadEvidence(me, ev.id, null, new File([Buffer.from("not a pdf")], "gia.pdf")), "VALIDATION");
    await expectCode(uploadEvidence(await actorOf(f.empVP), ev.id, null, pdf()), "NOT_FOUND");
    await expectCode(uploadEvidence(await actorOf(f.cht), ev.id, null, pdf()), "FORBIDDEN");
  });
});

describe("Báo cáo theo phạm vi", () => {
  it("Mỗi vai trò chỉ thấy dữ liệu trong phạm vi; quản trị/BKS/HĐQT xem toàn bộ (chỉ xem)", async () => {
    const tpB = await results(await actorOf(f.tpB), { periodId: f.period.id });
    expect(tpB.total).toBe(0);
    const tpA = await results(await actorOf(f.tpA), { periodId: f.period.id });
    expect(tpA.rows.map((r) => r.code).sort()).toEqual(["ADMIN", "EMP", "EMPVP", "TPA"]);
    const view = await results(await actorOf(f.viewer), { periodId: f.period.id });
    expect(view.total).toBe(5); // 4 cá nhân + 1 phòng ban
    const emp = await results(await actorOf(f.emp), { periodId: f.period.id });
    expect(emp.rows.map((r) => r.code)).toEqual(["EMP"]);
    const prog = await progress(f.adminA, { periodId: f.period.id });
    expect(prog.byStatus.reduce((a, b) => a + b.count, 0)).toBe(5);
    const adminRows = await results(f.adminA, { periodId: f.period.id });
    expect(adminRows.total).toBe(5);
    expect(adminRows.rows.every((r) => r.canOpen)).toBe(true);
    expect((await exportResults(f.adminA, { periodId: f.period.id })).count).toBe(5);
    // Quản trị mở xem được hồ sơ người khác nhưng không có quyền sửa/duyệt
    const evEmp = await f.evalOf(f.emp);
    const v = await getEvaluationView(f.adminA, evEmp.id);
    expect(v.access.canView && v.access.editStage === null && !v.access.canApprove && !v.access.canFinalize).toBe(true);
    const x = await exportResults(await actorOf(f.tpA), { periodId: f.period.id });
    expect(x.count).toBe(4);
  });

  it("Công bố chỉ khi mọi hồ sơ đã chốt", async () => {
    await closePeriod(f.adminA, f.period.id);
    await expectCode(publishPeriod(f.adminA, f.period.id), "VALIDATION");
  });

  it("Hết hạn nộp: CBNV không còn sửa/gửi được", async () => {
    const ev = await f.evalOf(f.empVP);
    await prisma.period.update({ where: { id: f.period.id }, data: { submitDeadline: new Date(Date.now() - 1000) } });
    await expectCode(saveScores(await actorOf(f.empVP), ev.id, ev.version, 0, await items(ev, [1, 1], 1)), "FORBIDDEN");
  });
});

describe("Tạo đợt", () => {
  it("Kiểm tra ngày hợp lệ", async () => {
    await expectCode(
      createPeriod(f.adminA, { code: "X", name: "Sai ngày", startDate: new Date("2026-12-01"), endDate: new Date("2026-11-01"), submitDeadline: new Date("2026-12-02"), individualVersionIds: [], audience: {}, gradingRules: [], awardRules: [], deptAggregation: { individualWeight: 0 }, isDemo: false }),
      "VALIDATION",
    );
  });
});
