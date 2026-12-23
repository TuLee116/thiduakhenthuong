import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveUnitReps } from "@/server/services/org";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { bchSummary, finalizeBch, forwardBch, getBchView, listBchSheets, myBchTasks, returnBch, saveBchSheet, submitBch } from "@/server/services/bch-kpi-sheets";
import { proposalBoard, proposeBch, withdrawBch } from "@/server/services/proposals";
import { setWorkProjects } from "@/server/services/accounts";
import { syncBchParts } from "@/server/services/bch-parts";
import { parseConcurrent, projectShares, weightedScore, workParts } from "@/lib/work-parts";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import { actorOf, buildFixture, expectCode } from "./helpers";

const t4 = BCH_KPI_B4.titles.find((t) => t.no === 4)!;
const bad = t4.criteria.filter((c) => c.method === "COUNT").map((c) => c.no);
const input = (worse = 0) => ({
  values: Object.fromEntries(t4.criteria.map((c) => [String(c.no), c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (c.norm as number) : bad.indexOf(c.no) >= 0 && bad.indexOf(c.no) < worse ? (c.norm as number) + 3 : 0])),
  notes: Object.fromEntries(t4.criteria.map((c) => [String(c.no), "Có văn bản"])),
});
const ver = async (id: string) => (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version;

describe("Trọng số kiêm nhiệm (lib/work-parts)", () => {
  const P = [{ id: "a1", code: "A1", name: "A1", siteId: "A" }, { id: "a2", code: "A2", name: "A2", siteId: "A" }, { id: "b1", code: "B1", name: "B1", siteId: "B" }];
  it("chia đều khi chưa có trọng số; gộp theo cụm; tổng đúng 100; báo lỗi tổng sai", () => {
    expect(workParts({ siteId: "A", projects: P })).toEqual([
      { siteId: "A", weight: 66.67, projects: [P[0], P[1]] }, { siteId: "B", weight: 33.33, projects: [P[2]] },
    ]);
    expect(workParts({ siteId: "B", projects: P, projectWeights: { b1: 40 } }).map((x) => [x.siteId, x.weight])).toEqual([["B", 40], ["A", 60]]);
    expect(workParts({ siteId: "A", projects: [] })).toEqual([{ siteId: "A", weight: 100, projects: [] }]);
    expect(projectShares(P, { a1: 70, b1: 40 }).error).toContain("vượt 100%");
    expect(projectShares(P, { a1: 50, a2: 20, b1: 20 }).error).toContain("phải bằng 100%");
    expect(projectShares(P, { a1: 100 }).error).toContain("còn công trình");
    expect(projectShares(P, { a1: 50, a2: 25, b1: 25 }).error).toBeNull();
    expect(weightedScore([{ weight: 70, a: 90 }, { weight: 30, a: 80 }])).toBe(87);
    expect(weightedScore([{ weight: 70, a: 90 }, { weight: 30, a: null }])).toBeNull();
    expect(parseConcurrent("KV1.2-51:60; KV2.1-03 (40%), KV3-01")).toEqual([{ code: "KV1.2-51", weight: 60 }, { code: "KV2.1-03", weight: 40 }, { code: "KV3-01", weight: null }]);
  });
});

/** EMP kiêm nhiệm CT-A (cụm A, đại diện CHT) và CT-B (cụm B, đại diện TPB); chức danh 4; CHT + TPB được phân công chấm EMP */
async function setup() {
  const f = await buildFixture({ open: false });
  const sB = await prisma.site.create({ data: { code: "CT-B", name: "Công trình B", locationId: f.mt.id } });
  const pA = await prisma.siteProject.create({ data: { code: "A-01", name: "Dự án A", siteId: f.site.id } });
  const pB = await prisma.siteProject.create({ data: { code: "B-01", name: "Dự án B", siteId: sB.id } });
  await saveUnitReps(f.adminA, "SITE", sB.id, [f.tpB.id]);
  const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, projects: { set: [{ id: pA.id }, { id: pB.id }] } } });
  // Phân công chấm: CHT (đại diện cụm A) và TPB (đại diện cụm B) cùng được phân công chấm EMP
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
  await prisma.evalAssign.createMany({ data: [{ evaluatorId: f.cht.id, userId: f.emp.id }, { evaluatorId: f.tpB.id, userId: f.emp.id }] });
  await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
  await openPeriod(f.adminA, f.period.id);
  return { f, sB, pA, pB, repA: await actorOf(f.cht), repB: await actorOf(f.tpB), bks: await actorOf(f.viewer), lead: await actorOf(f.gd) };
}

describe("Kiêm nhiệm nhiều cụm — mỗi cụm 1 phần, đại diện cụm đó chấm, điểm chung theo trọng số", () => {
  it("đề xuất tạo đủ phần; trọng số cung cấp sau tự cập nhật; mỗi đại diện chỉ chấm phần mình; điểm chung = Σ trọng số × A", async () => {
    const { f, sB, pA, pB, repA, repB, bks, lead } = await setup();
    const { id: idA, parts } = await proposeBch(repA, f.period.id, f.emp.id);
    expect(parts).toBe(2);
    await expectCode(proposeBch(repB, f.period.id, f.emp.id), "CONFLICT");
    const sheets = await prisma.bchKpiSheet.findMany({ where: { periodId: f.period.id, userId: f.emp.id } });
    const sA = sheets.find((x) => x.siteId === f.site.id)!, sBh = sheets.find((x) => x.siteId === sB.id)!;
    expect(sA.id).toBe(idA);
    expect([sA.assessorIds, Number(sA.weight), sBh.assessorIds, Number(sBh.weight)]).toEqual([[f.cht.id], 50, [f.tpB.id], 50]); // mỗi người chấm 1 phần theo cụm; chưa có trọng số → chia đều
    // Đại diện cụm B thấy người này trong cụm mình, với phần của cụm B
    const b = await proposalBoard(repB);
    const m = b.periods[0].sites.flatMap((x) => x.members).find((x) => x.id === f.emp.id)!;
    expect([m.sheet?.id, m.parts.map((o) => [o.site, o.weight, o.mine])]).toEqual([sBh.id, [[f.cht.fullName, 50, false], [f.tpB.fullName, 50, true]]]);
    await expectCode(proposeBch(await actorOf(f.tpA), f.period.id, f.emp.id), "FORBIDDEN"); // không được phân công

    // Trọng số cung cấp sau → cập nhật phiếu
    await expectCode(setWorkProjects(f.adminA, f.emp.id, { projectIds: [pA.id, pB.id], projectWeights: { [pA.id]: 80, [pB.id]: 30 } }, "x"), "VALIDATION");
    const r = await setWorkProjects(f.adminA, f.emp.id, { projectIds: [pA.id, pB.id], projectWeights: { [pA.id]: 70 } }, "Theo bảng chấm công");
    expect(r.sheetsUpdated).toBe(2);
    expect((await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id }, orderBy: { weight: "desc" } })).map((x) => Number(x.weight))).toEqual([70, 30]);

    // Mỗi đại diện chỉ chấm phần của mình
    await expectCode(saveBchSheet(repA, sBh.id, await ver(sBh.id), input()), "FORBIDDEN");
    await expectCode(withdrawBch(repB, sA.id), "FORBIDDEN");
    await saveBchSheet(repA, sA.id, await ver(sA.id), input());
    await saveBchSheet(repB, sBh.id, await ver(sBh.id), input(2));
    let v = await getBchView(repA, sA.id);
    // Người chấm Cấp 1 không thấy mục kiêm nhiệm (phần, trọng số, người chấm khác) — tránh cảm tính
    expect([v.group, v.l1By]).toEqual([null, null]);
    expect(v.coAssessors).toEqual([f.tpB.fullName]); // chỉ tên người cùng chấm (để chủ động liên hệ)
    // Cấp 1 chưa gửi → BKS chưa mở được phiếu (mỗi cấp thấy khi đến lượt); quản trị đợt xét mở được để hỗ trợ
    await expectCode(getBchView(bks, sA.id), "FORBIDDEN");
    const vb = await getBchView(f.adminA, sA.id);
    expect(vb.group).toMatchObject({ coverage: 100, weight: 70 });
    expect(vb.group!.parts.length).toBe(2);

    // Tổng hợp: 1 dòng / người, điểm chung; đại diện mở phần của cụm mình
    const all = await bchSummary(f.adminA, f.period.id);
    expect(all.rows.length).toBe(1);
    const [aA, aB] = [all.rows[0].parts.find((x) => x.id === sA.id)!.a!, all.rows[0].parts.find((x) => x.id === sBh.id)!.a!];
    expect(aA).toBeGreaterThan(aB);
    expect(all.rows[0]).toMatchObject({ a: weightedScore([{ weight: 70, a: aA }, { weight: 30, a: aB }]), coverage: 100, official: false, status: "DRAFT" });
    expect(all.rows[0].parts.map((x) => x.weight)).toEqual([70, 30]);
    // Phiếu nháp: chưa thống kê cho người chấm
    expect((await bchSummary(repA, f.period.id)).rows).toEqual([]);
    expect((await bchSummary(repB, f.period.id)).rows).toEqual([]);

    // Cấp 1 tách: mỗi người gửi phần mình; chưa đủ phần → BKS chưa có việc, chưa thao tác được
    const pid = (await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }))[0].id;
    const other = pid === sA.id ? sBh.id : sA.id;
    await submitBch(repA, sA.id, await ver(sA.id));
    // Đã gửi: người chấm thấy dòng của mình, chỉ điểm phần mình chấm
    expect((await bchSummary(repA, f.period.id)).rows.map((x) => [x.id, x.a, x.parts.length])).toEqual([[sA.id, aA, 0]]);
    expect((await bchSummary(repB, f.period.id)).rows).toEqual([]);
    expect(await myBchTasks(bks)).toEqual([]);
    if (pid === sA.id) await expectCode(forwardBch(bks, pid, await ver(pid)), "FORBIDDEN");
    await submitBch(repB, sBh.id, await ver(sBh.id));
    // Cấp 2/3 gộp: BKS chỉ có 1 việc = phiếu gộp; số Cấp 1 gộp theo trọng số, rê chuột xem từng người
    expect((await myBchTasks(bks)).map((x) => x.id)).toEqual([pid]);
    expect((await listBchSheets(bks)).map((x) => [x.id, x.merge])).toEqual([[pid, { n: 2, merged: true, waiting: false }]]);
    await expectCode(forwardBch(bks, other, await ver(other)), "FORBIDDEN");
    const mv = await getBchView(bks, pid);
    expect(mv.group!.merged).toBe(true);
    const k = String(bad[0]), norm = t4.criteria.find((c) => c.no === bad[0])!.norm as number;
    expect(mv.stages[0].input!.values[k]).toBe(Math.round(0.3 * (norm + 3) * 100) / 100); // 70% × 0 + 30% × (định mức + 3)
    expect(mv.l1By![k]).toContain(f.cht.fullName);
    expect(mv.l1By![k]).toContain(f.tpB.fullName);
    expect(mv.stages[1].input!.values).toEqual(mv.stages[0].input!.values); // BKS nhận sẵn số gộp
    expect(mv.stages[0].input!.notes[k]).toBe("Có văn bản"); // diễn giải giống nhau → 1 bản
    // Bản chấm Cấp 1 độc lập (chỉ xem): phần của người khác, hoặc ?ban=cap1 trên phiếu chính
    for (const [x, part] of [[other, false], [pid, true]] as const) {
      const pv = await getBchView(bks, x, { part });
      expect([pv.group!.part, pv.group!.merged, pv.visibleStages, pv.access.edit, pv.access.canForward, pv.l1By]).toEqual([true, false, [0], false, false, null]);
    }
    // Cấp 1 vẫn chỉ thấy phần mình (không thấy cột BKS)
    expect((await getBchView(repB, sBh.id)).visibleStages).toEqual([0]);
    await forwardBch(bks, pid, await ver(pid));
    expect((await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id } })).map((x) => x.status)).toEqual(["PENDING_FINAL", "PENDING_FINAL"]);
    expect((await bchSummary(f.adminA, f.period.id)).rows[0].status).toBe("PENDING_FINAL");
    // Lãnh đạo trả lại BKS → cả nhóm; BKS gửi lại; Lãnh đạo chốt 1 lần → cả nhóm
    await returnBch(lead, pid, await ver(pid), "Xem lại");
    expect((await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: other } })).status).toBe("IN_REVIEW");
    await forwardBch(bks, pid, await ver(pid));
    await finalizeBch(lead, pid, await ver(pid));
    const done = (await bchSummary(f.adminA, f.period.id)).rows[0];
    expect(done).toMatchObject({ id: pid, official: true, status: "FINALIZED", a: mv.stages[1].result!.a, merged: true });
    expect(done.parts.map((x) => x.a)).toEqual(done.parts.map((x) => (x.id === sA.id ? aA : aB))); // điểm Cấp 1 từng người
    v = await getBchView(f.adminA, sBh.id);
    expect(v.group!.parts.every((x) => x.status === "FINALIZED")).toBe(true);
  });

  it("thêm kiêm nhiệm sau khi đã đề xuất → bổ sung phần còn thiếu, chia lại người chấm; 1 người chấm → 1 phiếu; bỏ đề xuất xoá mọi phần", async () => {
    const { f, sB, pA, pB, repA, repB } = await setup();
    await prisma.user.update({ where: { id: f.emp.id }, data: { projects: { set: [{ id: pA.id }] } } });
    expect((await proposeBch(repA, f.period.id, f.emp.id)).parts).toBe(2);
    let rows = await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id }, orderBy: { createdAt: "asc" } });
    // 1 cụm nhưng 2 người được phân công: MỖI NGƯỜI 1 PHIẾU RIÊNG, chưa có trọng số → chia đều
    expect(rows.map((x) => [Number(x.weight), x.assessorIds, x.assessorId])).toEqual([[50, [f.cht.id], f.cht.id], [50, [f.tpB.id], f.tpB.id]]);
    await expectCode(proposeBch(repB, f.period.id, f.emp.id), "CONFLICT");
    await setWorkProjects(f.adminA, f.emp.id, { projectIds: [pA.id, pB.id], projectWeights: { [pA.id]: 60, [pB.id]: 40 } }, "Kiêm nhiệm thêm CT-B");
    rows = await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id } });
    expect(rows.map((x) => [x.siteId, Number(x.weight), x.assessorIds]).sort()).toEqual([[f.site.id, 60, [f.cht.id]], [sB.id, 40, [f.tpB.id]]].sort());

    // Phiếu cũ chấm chung (trước khi tách) → đồng bộ phân công: phiếu giữ cho người lập, người kia được đề xuất phần riêng
    await prisma.bchKpiSheet.deleteMany({ where: { id: rows.find((x) => x.assessorId === f.tpB.id)!.id } });
    const keep = rows.find((x) => x.assessorId === f.cht.id)!;
    await prisma.bchKpiSheet.update({ where: { id: keep.id }, data: { weight: null, assessorIds: [f.cht.id, f.tpB.id] } });
    await syncBchParts(prisma, [f.emp.id], { assessors: true }); // như khi nhập bảng phân công
    const kept = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: keep.id } });
    expect([Number(kept.weight), kept.assessorIds]).toEqual([60, [f.cht.id]]);
    const { id } = await proposeBch(repB, f.period.id, f.emp.id); // TPB nhận phần riêng
    expect(await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).toMatchObject({ assessorId: f.tpB.id, assessorIds: [f.tpB.id] });
    rows = await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id } });
    // Cụm C: không người chấm nào ở cụm đó, không đại diện → người được phân công chấm cả phần đó
    const sC = await prisma.site.create({ data: { code: "CT-C", name: "Công trình C", locationId: f.mt.id } });
    const pC = await prisma.siteProject.create({ data: { code: "C-01", name: "Dự án C", siteId: sC.id } });
    await prisma.user.update({ where: { id: f.empB.id }, data: { siteId: f.site.id, positionId: (await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } })).positionId, projects: { set: [{ id: pA.id }, { id: pC.id }] } } });
    await prisma.evalAssign.deleteMany({ where: { userId: f.empB.id } });
    await expectCode(proposeBch(repA, f.period.id, f.empB.id), "FORBIDDEN"); // chưa phân công
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.empB.id } });
    await proposeBch(repA, f.period.id, f.empB.id);
    expect((await prisma.bchKpiSheet.findMany({ where: { userId: f.empB.id } })).map((x) => [x.weight, x.assessorIds])).toEqual([[null, [f.cht.id]]]); // 1 người chấm → 1 phiếu 100%
    // Bỏ đề xuất: xoá mọi phần (khi chưa nhập)
    await withdrawBch(repA, rows.find((x) => x.siteId === f.site.id)!.id);
    expect(await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } })).toBe(0);
  });
});

describe("Kiêm nhiệm — người đề xuất bỏ đề xuất", () => {
  it("phần của người chấm kiêm nhiệm đã nhập số liệu → hỏi xác nhận, đồng ý thì xoá toàn bộ phiếu", async () => {
    const { f, repA, repB } = await setup();
    await proposeBch(repA, f.period.id, f.emp.id);
    const sheets = await prisma.bchKpiSheet.findMany({ where: { periodId: f.period.id, userId: f.emp.id } });
    const sA = sheets.find((x) => x.assessorId === f.cht.id)!, sBh = sheets.find((x) => x.assessorId === f.tpB.id)!;
    await saveBchSheet(repB, sBh.id, await ver(sBh.id), input(2));
    const e = await withdrawBch(repA, sA.id).catch((x) => x);
    expect([e.code, e.details, /người chấm kiêm nhiệm/.test(e.message)]).toEqual(["CONFLICT", { confirmWithdraw: true }, true]);
    await withdrawBch(repA, sA.id, true);
    expect(await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } })).toBe(0);
  });
});
