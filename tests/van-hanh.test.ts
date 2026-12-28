/** Tình huống vận hành giữa chừng: đổi người chấm, đổi diện 6 tháng, tạm dừng / đóng / công bố đợt, chốt nhầm */
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { adminFinalizePeriod, closePeriod, openPeriod, pausePeriod, publishPeriod, resumePeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { saveBchSheet } from "@/server/services/bch-kpi-sheets";
import { finalizeNominationList, forwardNominationList, nominationBoard, returnNominationList, reviewNomination, saveNomination, submitNominationList, toggleNomination } from "@/server/services/nominations";
import { setUserEvaluators } from "@/server/services/assignments";
import { dataCheck } from "@/server/services/data-check";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import { actorOf, buildFixture, expectCode, withPdf } from "./helpers";

const t4 = BCH_KPI_B4.titles.find((t) => t.no === 4)!;
const input = { values: Object.fromEntries(t4.criteria.map((c) => [String(c.no), c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (c.norm as number) : 0])), notes: {} };

/** EMP (công trình, đủ 6 tháng) và NEW (chưa đủ 6 tháng) do CHT chấm */
async function setup() {
  const f = await buildFixture({ open: false });
  const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  const e = await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id } });
  const nu = await prisma.user.create({ data: { code: "NEW", fullName: "NEW", tenureShort: true, positionId: pos.id, gradeId: e.gradeId, departmentId: e.departmentId, locationId: e.locationId, siteId: e.siteId } });
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
  await prisma.evalAssign.createMany({ data: [f.emp.id, nu.id].map((userId) => ({ evaluatorId: f.cht.id, userId })) });
  await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
  await openPeriod(f.adminA, f.period.id);
  const [rep, repB, bks, lead] = await Promise.all([f.cht, f.tpB, f.viewer, f.gd].map((u) => actorOf(u)));
  const pick = (a: typeof rep, userId: string, on = true) => toggleNomination(a, { periodId: f.period.id, unitType: "SITE", unitId: f.site.id, userId, on });
  const picked = async (a: typeof rep) => (await nominationBoard(a)).flatMap((x) => x.units).flatMap((u) => u.members.filter((m) => m.item).map((m) => ({ u: m.userId, ...m.item! })));
  return { f, nu, rep, repB, bks, lead, pick, picked };
}
type S = Awaited<ReturnType<typeof setup>>;
/** BTH chỉ có NEW (không cần phiếu KPI) → gửi BKS */
async function sent({ f, nu, rep, pick }: S) {
  const r = await pick(rep, nu.id);
  await saveNomination(rep, r.id!, { award: "KHAC", awardOther: "Hòa nhập", form: { reason: "Tốt" } });
  await withPdf("BTH_SITE", `${f.period.id}:${f.cht.id}`, f.period.id);
  const l = await prisma.nominationList.findFirstOrThrow();
  await submitNominationList(rep, l.id);
  return { id: r.id!, list: l.id, status: async () => (await prisma.nominationList.findUniqueOrThrow({ where: { id: l.id } })).status };
}

describe("Đổi người chấm sau khi đã đề xuất", () => {
  it("1 → 1: đề xuất, giải và phiếu KPI đang chấm chuyển sang người mới; không tạo trùng", async () => {
    const s = await setup(); const { f, rep, repB, pick, picked } = s;
    const r = await pick(rep, f.emp.id);
    await saveNomination(rep, r.id!, { award: "TOT", form: { reason: "Vượt tiến độ" } });
    const sh = await prisma.bchKpiSheet.findFirstOrThrow();
    await saveBchSheet(rep, sh.id, sh.version, input);
    await setUserEvaluators(f.adminA, f.emp.id, [f.tpB.id]);
    expect((await picked(repB)).map((x) => [x.u, x.award, x.sheetId, x.formDone])).toEqual([[f.emp.id, "TOT", sh.id, true]]);
    expect(await picked(rep)).toEqual([]);
    expect([await prisma.nomination.count(), await prisma.bchKpiSheet.count(), await prisma.bchKpiEntry.count()]).toEqual([1, 1, 1]);
    expect((await dataCheck(f.adminA)).groups.find((g) => g.key === "bth")!.rows).toEqual([]);
  });

  it("người chấm cũ mở trang trước: vẫn chuyển sang người mới, BTH của người cũ không bị kẹt", async () => {
    const { f, rep, repB, pick, picked } = await setup();
    await pick(rep, f.emp.id);
    await setUserEvaluators(f.adminA, f.emp.id, [f.tpB.id]);
    expect(await picked(rep)).toEqual([]);
    expect((await picked(repB)).map((x) => x.u)).toEqual([f.emp.id]);
  });

  it("2 → 1: phần nháp trống của người bị bớt được bỏ, phiếu còn lại 100%", async () => {
    const { f, rep, repB, pick, picked } = await setup();
    await prisma.evalAssign.create({ data: { evaluatorId: f.tpB.id, userId: f.emp.id } });
    await pick(rep, f.emp.id); await nominationBoard(repB);
    expect([await prisma.bchKpiSheet.count(), await prisma.nomination.count()]).toEqual([2, 2]);
    await setUserEvaluators(f.adminA, f.emp.id, [f.cht.id]);
    expect((await prisma.bchKpiSheet.findMany()).map((x) => [x.assessorId, x.weight])).toEqual([[f.cht.id, null]]);
    expect(await picked(repB)).toEqual([]);
    expect((await picked(rep)).map((x) => x.u)).toEqual([f.emp.id]);
    expect(await prisma.nomination.count()).toBe(1);
  });

  it("sửa hồ sơ người tự chấm (Hội đồng) không làm mất phân công tự chấm", async () => {
    const { f } = await setup();
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.cht.id } });
    await setUserEvaluators(f.adminA, f.cht.id, [f.cht.id, f.tpB.id]);
    expect(await prisma.evalAssign.count({ where: { userId: f.cht.id } })).toBe(2);
    await setUserEvaluators(f.adminA, f.emp.id, [f.emp.id, f.cht.id]);
    expect(await prisma.evalAssign.count({ where: { userId: f.emp.id } })).toBe(1); // người khác vẫn không tự thêm được
  });
});

it("chưa đủ 6 tháng → nay đủ: phiếu KPI được tạo thêm, không phải chọn lại", async () => {
  const { nu, rep, pick, picked } = await setup();
  await pick(rep, nu.id);
  expect((await picked(rep))[0].sheetId).toBeNull();
  await prisma.user.update({ where: { id: nu.id }, data: { tenureShort: false } });
  const [x] = await picked(rep);
  expect(await prisma.bchKpiSheet.count({ where: { id: x.sheetId! } })).toBe(1);
});

describe("Đợt tạm dừng / đóng / công bố", () => {
  it("tạm dừng chặn BKS duyệt; đóng đề xuất vẫn trả lại và Cấp 1 sửa, gửi lại được; không thêm người", async () => {
    const s = await setup(); const { f, rep, bks, pick } = s;
    const b = await sent(s);
    await pausePeriod(f.adminA, f.period.id, "Họp");
    await expectCode(reviewNomination(bks, b.id, { note: "Đồng ý" }), "VALIDATION");
    await expectCode(returnNominationList(bks, b.list, "x"), "VALIDATION");
    await resumePeriod(f.adminA, f.period.id);
    await closePeriod(f.adminA, f.period.id);
    await returnNominationList(bks, b.list, "Bổ sung");
    await saveNomination(rep, b.id, { priority: 1 });
    await expectCode(pick(rep, f.emp.id), "VALIDATION");
    await submitNominationList(rep, b.list);
    expect(await b.status()).toBe("SUBMITTED");
  });

  it("còn danh sách chưa duyệt → không công bố; chốt đợt thì chốt theo ý kiến BKS; đã công bố → không sửa được", async () => {
    const s = await setup(); const { f, bks, lead } = s;
    const b = await sent(s);
    await reviewNomination(bks, b.id, { note: "Đồng ý" });
    await prisma.siteKpiSheet.updateMany({ data: { status: "FINALIZED" } }); await prisma.essaySheet.updateMany({ data: { status: "FINALIZED" } });
    await closePeriod(f.adminA, f.period.id);
    await expect(publishPeriod(f.adminA, f.period.id)).rejects.toThrow(/danh sách đề xuất/);
    expect((await adminFinalizePeriod(f.adminA, f.period.id, "Hết hạn")).nominationLists).toBe(1);
    expect([await b.status(), (await prisma.nomination.findFirstOrThrow()).finalNote]).toEqual(["FINALIZED", "Đồng ý"]);
    await publishPeriod(f.adminA, f.period.id);
    await expectCode(returnNominationList(lead, b.list, "x"), "VALIDATION");
  });

  it("Lãnh đạo chốt nhầm → mở lại, giữ ý kiến; BKS không mở được; 2 người bấm cùng lúc chỉ 1 người được", async () => {
    const s = await setup(); const { bks, lead } = s;
    const b = await sent(s);
    await reviewNomination(bks, b.id, { note: "Đồng ý" });
    const r = await Promise.allSettled([forwardNominationList(bks, b.list), returnNominationList(bks, b.list, "x")]);
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(1);
    await prisma.nominationList.update({ where: { id: b.list }, data: { status: "PENDING_FINAL" } });
    await finalizeNominationList(lead, b.list);
    await expectCode(returnNominationList(bks, b.list, "x"), "FORBIDDEN");
    await returnNominationList(lead, b.list, "Chốt nhầm");
    expect([await b.status(), (await prisma.nomination.findFirstOrThrow()).finalNote]).toEqual(["PENDING_FINAL", "Đồng ý"]);
  });
});
