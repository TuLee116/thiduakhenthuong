import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { saveBchSheet, submitBch } from "@/server/services/bch-kpi-sheets";
import { getNomination, myNominationTasks, nominationBoard, nominationReviewBoard, returnNominationList, reviewNomination, saveNomination, submitNominationList, toggleNomination } from "@/server/services/nominations";
import { proposeBch } from "@/server/services/proposals";
import { saveUnitReps } from "@/server/services/org";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import { actorOf, buildFixture, expectCode, withPdf } from "./helpers";

const t4 = BCH_KPI_B4.titles.find((t) => t.no === 4)!;
const input = {
  values: Object.fromEntries(t4.criteria.map((c) => [String(c.no), c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (c.norm as number) : 0])),
  notes: Object.fromEntries(t4.criteria.map((c) => [String(c.no), "Có văn bản"])),
};

/** EMP (công trường, chức danh 4) được phân công cho CHT chấm */
async function setup() {
  const f = await buildFixture({ open: false });
  const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, siteId: f.site.id } });
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
  await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.emp.id } });
  await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
  await openPeriod(f.adminA, f.period.id);
  return { f, rep: await actorOf(f.cht), other: await actorOf(f.tpB), bks: await actorOf(f.viewer), lead: await actorOf(f.gd) };
}

describe("Đề xuất khen thưởng cá nhân: chọn CBNV → phiếu đề xuất + KPI → BTH gửi BKS → BKS ghi chú, điều chỉnh ưu tiên (kèm lý do), trả lại", () => {
  it("luồng đầy đủ Công trình", async () => {
    const { f, rep, other, bks } = await setup();
    const unitOf = async () => (await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.units.find((u) => u.type === "SITE" && u.id === f.site.id)!;
    let u = await unitOf();
    expect(u.members.find((m) => m.userId === f.emp.id)).toMatchObject({ selectable: true, item: null });
    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId: f.emp.id };

    // Người không được phân công: không chọn được
    await expectCode(toggleNomination(other, { ...key, on: true }), "FORBIDDEN");
    // Chọn → tạo phiếu KPI chức danh + dòng BTH
    const r = await toggleNomination(rep, { ...key, on: true });
    expect(r.sheetId).toBeTruthy();
    u = await unitOf();
    const it0 = u.members.find((m) => m.userId === f.emp.id)!.item!;
    expect([it0.sheetType, it0.sheetId, u.list!.status]).toEqual(["BCH", r.sheetId, "DRAFT"]);

    // Chọn người: danh hiệu để trống, Cấp 1 tự chọn
    expect(it0.award).toBe("");
    // BTH: nội dung khen thưởng, ưu tiên 1; phiếu đề xuất
    await saveNomination(rep, it0.id, { award: "TOT", priority: 1, form: { reason: "Hoàn thành vượt tiến độ 2 công trình", achievements: [{ content: "Bàn giao sớm", result: "Sớm 30 ngày", evidence: "BB bàn giao" }], conditions: [true, true, true, true] } });
    const g = await getNomination(rep, it0.id);
    expect([g.award, g.priority, g.form.reason, g.form.achievements.length, g.canEdit, g.person.name]).toEqual(["TOT", 1, "Hoàn thành vượt tiến độ 2 công trình", 1, true, f.emp.fullName]);
    await expectCode(getNomination(other, it0.id), "FORBIDDEN");

    // Gửi BKS: phiếu KPI chưa gửi Cấp 2 → chặn
    await expectCode(submitNominationList(rep, u.list!.id), "VALIDATION");
    const sh = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: r.sheetId! } });
    const v = (await saveBchSheet(rep, sh.id, sh.version, input)).version;
    await submitBch(rep, sh.id, v);
    u = await unitOf();
    expect(typeof u.members.find((m) => m.userId === f.emp.id)!.item!.kpi).toBe("number"); // điểm KPI Cấp 1
    await expectCode(submitNominationList(rep, u.list!.id), "VALIDATION"); // chưa đính kèm bản in PDF
    await withPdf("BTH_SITE", `${f.period.id}:${f.cht.id}`, f.period.id);
    await submitNominationList(rep, u.list!.id);
    expect((await myNominationTasks(bks)).map((x) => [x.name, x.returned])).toEqual([[f.site.name, false]]); // BKS: BTH chờ duyệt
    expect(await myNominationTasks(rep)).toEqual([]);
    await expectCode(saveNomination(rep, it0.id, { priority: 2 }), "VALIDATION"); // đã gửi: không sửa
    await expectCode(toggleNomination(rep, { ...key, on: false }), "VALIDATION");

    // BKS: đổi ưu tiên phải có lý do; ghi chú
    await expectCode(reviewNomination(rep, it0.id, { note: "Đồng ý" }), "FORBIDDEN");
    await expectCode(reviewNomination(bks, it0.id, { priority: 2 }), "VALIDATION");
    await reviewNomination(bks, it0.id, { priority: 2, reason: "Thành tích chưa nổi bật bằng cụm khác", note: "Đồng ý" });
    expect((await myNominationTasks(bks)).length).toBe(1); // đã ghi chú hết nhưng chưa chuyển Lãnh đạo → vẫn là việc của BKS
    const board = await nominationReviewBoard(bks, "SITE");
    expect(board[0].items[0]).toMatchObject({ priority: 1, review: { note: "Đồng ý", priority: 2, reason: "Thành tích chưa nổi bật bằng cụm khác" } });
    expect(await nominationReviewBoard(rep, "SITE")).toEqual([]);

    // Trả lại (bắt buộc lý do) → Cấp 1 sửa được, thấy ghi chú BKS
    await expectCode(returnNominationList(bks, u.list!.id, " "), "VALIDATION");
    await returnNominationList(bks, u.list!.id, "Bổ sung minh chứng");
    expect((await myNominationTasks(rep)).map((x) => x.returned)).toEqual([true]); // Cấp 1: BTH bị trả lại
    u = await unitOf();
    expect([u.list!.status, u.list!.returnReason]).toEqual(["RETURNED", "Bổ sung minh chứng"]);
    await saveNomination(rep, it0.id, { priority: 2 });
    expect((await getNomination(rep, it0.id)).review).toEqual({ note: "Đồng ý", priority: 2, reason: "Thành tích chưa nổi bật bằng cụm khác" });
    // Phiếu KPI đã gửi → không bỏ chọn được
    await expectCode(toggleNomination(rep, { ...key, on: false }), "VALIDATION");
  });

  it("bỏ chọn khi phiếu KPI chưa nhập: xoá dòng BTH và phiếu", async () => {
    const { f, rep } = await setup();
    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId: f.emp.id };
    const r = await toggleNomination(rep, { ...key, on: true });
    await toggleNomination(rep, { ...key, on: false });
    expect(await prisma.bchKpiSheet.findUnique({ where: { id: r.sheetId! } })).toBeNull();
    expect(await prisma.nomination.count()).toBe(0);
  });

  it("phiếu KPI tạo từ luồng Đề xuất cũ → tự đưa vào BTH như người đã được chọn", async () => {
    const { f, rep } = await setup();
    const old = await proposeBch(rep, f.period.id, f.emp.id);
    const u = (await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "SITE")!;
    expect(u.members.find((m) => m.userId === f.emp.id)!.item).toMatchObject({ sheetId: old.id, sheetType: "BCH", award: "XS" });
    await nominationBoard(rep);
    expect(await prisma.nomination.count()).toBe(1); // không tạo trùng
  });

  it("kiêm nhiệm: bỏ chọn khi mọi phần chưa nhập → xoá phiếu & dòng BTH của cả 2 người chấm; đã có người nhập → người đề xuất xác nhận rồi xoá, người kiêm nhiệm khác không bỏ được", async () => {
    const f = await buildFixture({ open: false });
    const sB = await prisma.site.create({ data: { code: "CT-B", name: "Công trình B", locationId: f.mt.id } });
    const pA = await prisma.siteProject.create({ data: { code: "A-01", name: "Dự án A", siteId: f.site.id } });
    const pB = await prisma.siteProject.create({ data: { code: "B-01", name: "Dự án B", siteId: sB.id } });
    await saveUnitReps(f.adminA, "SITE", sB.id, [f.tpB.id]);
    const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
    await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, projects: { set: [{ id: pA.id }, { id: pB.id }] } } });
    await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
    await prisma.evalAssign.createMany({ data: [{ evaluatorId: f.cht.id, userId: f.emp.id }, { evaluatorId: f.tpB.id, userId: f.emp.id }] });
    await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const [repA, repB] = [await actorOf(f.cht), await actorOf(f.tpB)];
    const unitA = (await nominationBoard(repA)).flatMap((x) => x.units).find((u) => u.members.some((m) => m.userId === f.emp.id))!;
    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: unitA.id, userId: f.emp.id };
    await toggleNomination(repA, { ...key, on: true });
    expect(await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } })).toBe(2);
    const bItem = (await nominationBoard(repB)).flatMap((x) => x.units).flatMap((u) => u.members).find((m) => m.userId === f.emp.id)!.item; // phần của B tự vào BTH của B
    expect(bItem?.sheetType).toBe("BCH");
    expect(bItem?.byOther).toBe(true); // B: do Cấp 1 khác đề xuất — không gỡ được (không hiện tên)
    expect((await nominationBoard(repA)).flatMap((x) => x.units).flatMap((u) => u.members).find((m) => m.userId === f.emp.id)!.item?.byOther).toBe(false);
    // BKS thấy ai đề xuất trên BTH của B
    const rb = (await nominationReviewBoard(await actorOf(f.viewer), "SITE")).flatMap((l) => l.items.map((i) => ({ i, l })));
    expect(rb.map((x) => [x.l.proposer, x.i.proposedBy]).sort()).toEqual([[f.cht.fullName, null], [f.tpB.fullName, f.cht.fullName]].sort());
    expect(await prisma.nomination.count()).toBe(2);
    await toggleNomination(repA, { ...key, on: false });
    expect([await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } }), await prisma.nomination.count()]).toEqual([0, 0]);
    // Chọn lại; B đã nhập phần mình → A không bỏ chọn được
    await toggleNomination(repA, { ...key, on: true });
    await nominationBoard(repB);
    const sb = (await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id } })).find((x) => x.assessorIds.includes(f.tpB.id))!;
    await saveBchSheet(repB, sb.id, sb.version, input);
    // B (kiêm nhiệm, không phải người đề xuất) → không bỏ được
    const keyB = { ...key, unitId: (await nominationBoard(repB)).flatMap((x) => x.units).find((u) => u.members.some((m) => m.userId === f.emp.id && m.item))!.id };
    await expectCode(toggleNomination(repB, { ...keyB, on: false, force: true }), "FORBIDDEN");
    // A (người đề xuất) → hỏi xác nhận vì B đã nhập; đồng ý → xoá phiếu & dòng BTH của cả 2
    const e = await toggleNomination(repA, { ...key, on: false }).catch((x) => x);
    expect([e.code, e.details]).toEqual(["CONFLICT", { confirmWithdraw: true }]);
    expect(await prisma.nomination.count()).toBe(2);
    await toggleNomination(repA, { ...key, on: false, force: true });
    expect([await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } }), await prisma.nomination.count()]).toEqual([0, 0]);
  });

  it("CBNV chỉ gắn công trình làm việc / nơi làm việc là Khu vực (chưa có cụm chính) → thuộc Cá nhân Công trình, không sang Phòng/Ban", async () => {
    const { f, rep } = await setup();
    const pA = await prisma.siteProject.create({ data: { code: "A-01", name: "Dự án A", siteId: f.site.id } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { siteId: null, projects: { set: [{ id: pA.id }] } } });
    const where = async () => (await nominationBoard(rep)).flatMap((x) => x.units).filter((u) => u.members.some((m) => m.userId === f.emp.id)).map((u) => u.type);
    expect(await where()).toEqual(["SITE"]);
    // Không có cụm, không công trình, nhưng nơi làm việc là Khu vực/Cụm
    const cl = await prisma.location.findFirstOrThrow({ where: { type: "CLUSTER" } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { locationId: cl.id, projects: { set: [] } } });
    expect(await where()).toEqual(["SITE"]);
    // Hồ sơ chỉ ghi Khu vực: chọn được, phiếu KPI lấy cụm đang hiện trên khung chọn; hồ sơ không đổi
    const unitId = (await nominationBoard(rep)).flatMap((x) => x.units).find((u) => u.members.some((m) => m.userId === f.emp.id))!.id;
    const r = await toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId, userId: f.emp.id, on: true });
    expect((await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: r.sheetId! } })).siteId).toBe(unitId);
    const m = (await nominationBoard(rep)).flatMap((x) => x.units).flatMap((u) => u.members).find((x) => x.userId === f.emp.id)!;
    expect(m.item?.sheetId).toBe(r.sheetId);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } })).siteId).toBeNull();
    // Kiêm nhiệm 2 người chấm: mỗi người 1 phiếu, cùng cụm
    await toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId, userId: f.emp.id, on: false });
    await prisma.evalAssign.create({ data: { evaluatorId: f.tpB.id, userId: f.emp.id } });
    await toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId, userId: f.emp.id, on: true });
    expect((await prisma.bchKpiSheet.findMany({ where: { userId: f.emp.id } })).map((x) => [x.siteId, Number(x.weight)])).toEqual([[unitId, 50], [unitId, 50]]);
  });
});

describe("Xếp hạng BTH Công trình: chung mọi cụm của 1 người đánh giá Cấp 1", () => {
  it("hạng 1..N không lặp giữa các cụm; đổi hạng dồn người khác; chưa xếp → BKS thấy trống; gửi thì chốt hạng; cụm đã gửi giữ nguyên hạng", async () => {
    const { f, rep, bks } = await setup();
    const site2 = await prisma.site.create({ data: { code: "CTX2", name: "Cụm 2", locationId: f.site.locationId } });
    const base = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
    const mk = async (code: string, siteId: string) => {
      const u = await prisma.user.create({ data: { code, fullName: code, positionId: base.positionId, gradeId: base.gradeId, departmentId: base.departmentId, locationId: base.locationId, siteId } });
      await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: u.id } });
      return u.id;
    };
    const a = f.emp.id, b = await mk("XB", f.site.id), c = await mk("XC", site2.id), d = await mk("XD", site2.id);
    for (const [userId, unitId] of [[a, f.site.id], [b, f.site.id], [c, site2.id], [d, site2.id]]) await toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId, userId, on: true });
    const items = async () => (await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.units.flatMap((u) => u.members.flatMap((m) => (m.item ? [{ u: m.userId, id: m.item.id, rank: m.item.rank }] : [])));
    const order = async () => (await items()).sort((x, y) => x.rank - y.rank).map((x) => [x.u, x.rank]);
    const idOf = async (u: string) => (await items()).find((x) => x.u === u)!.id;
    expect(await order()).toEqual([[a, 1], [b, 2], [c, 3], [d, 4]]);
    const seen = async () => (await nominationReviewBoard(bks, "SITE")).flatMap((l) => l.items.map((i) => i.rank));
    expect(await seen()).toEqual([null, null, null, null]); // Cấp 1 chưa xếp
    await saveNomination(rep, await idOf(d), { rank: 1 });
    expect(await order()).toEqual([[d, 1], [a, 2], [b, 3], [c, 4]]);
    expect((await seen()).sort()).toEqual([1, 2, 3, 4]);
    // Cụm 2 (d hạng 1, c hạng 4) đã gửi → xếp lại Cụm 1 không đổi hạng của c, d
    await prisma.nominationList.updateMany({ where: { unitId: site2.id }, data: { status: "SUBMITTED" } });
    await saveNomination(rep, await idOf(b), { rank: 1 });
    expect(await order()).toEqual([[d, 1], [b, 2], [a, 3], [c, 4]]);
  });
});

describe("Xoá phiếu KPI công trình: cụm được mở lại cho Cấp 1", () => {
  it("xoá hết người trong BTH đã gửi → BTH về đang lập, chọn lại được; còn người → cũng mở lại kèm lý do", async () => {
    const { purgeBchSheets } = await import("@/server/services/proposals");
    const { f, rep, bks } = await setup();
    const base = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
    const u2 = await prisma.user.create({ data: { code: "X2", fullName: "X2", positionId: base.positionId, gradeId: base.gradeId, departmentId: base.departmentId, locationId: base.locationId, siteId: f.site.id } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: u2.id } });
    const key = (userId: string) => ({ periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId, on: true });
    const status = async () => { const l = await prisma.nominationList.findFirstOrThrow({ where: { unitId: f.site.id, proposerId: f.cht.id } }); return [l.status, l.returnReason]; };
    await toggleNomination(rep, key(f.emp.id)); await toggleNomination(rep, key(u2.id));
    await prisma.nominationList.updateMany({ data: { status: "SUBMITTED", submittedAt: new Date() } });
    await purgeBchSheets(bks, f.period.id, [f.emp.id], "Chấm lại");
    expect(await status()).toEqual(["DRAFT", "BKS xoá 1 người khỏi BTH: Chấm lại"]);
    await prisma.nominationList.updateMany({ data: { status: "SUBMITTED" } });
    await purgeBchSheets(bks, f.period.id, [u2.id], "Chấm lại");
    expect(await status()).toEqual(["DRAFT", null]);
    expect((await toggleNomination(rep, key(f.emp.id))).id).toBeTruthy(); // trước đây bị báo "BTH đã gửi BKS"
  });
});

describe("Giải khác: mỗi Cấp 1 chỉ 1 người, 1 giải trong cả đợt", () => {
  it("chọn 1 người → người khác (kể cả cụm khác) bị chặn mọi giải khác; đổi giải chính người đó được; nhường suất thì chọn lại được; dư từ trước → không gửi được", async () => {
    const { f, rep } = await setup();
    const { awardTitles, saveAwardTitles } = await import("@/server/services/award-titles");
    await saveAwardTitles(f.adminA, { items: [...(await awardTitles()), { code: "", name: "Cống hiến", short: "Cống hiến" }] });
    const ch = (await awardTitles()).find((t) => t.name === "Cống hiến")!.code;
    const site2 = await prisma.site.create({ data: { code: "CTX2", name: "Cụm 2", locationId: f.site.locationId } });
    const base = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
    const u2 = await prisma.user.create({ data: { code: "G2", fullName: "Người Hai", positionId: base.positionId, gradeId: base.gradeId, departmentId: base.departmentId, locationId: base.locationId, siteId: site2.id } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: u2.id } });
    const a = (await toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId: f.site.id, userId: f.emp.id, on: true })).id!;
    const b = (await toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId: site2.id, userId: u2.id, on: true })).id!;
    await saveNomination(rep, a, { award: ch });
    await expectCode(saveNomination(rep, b, { award: ch }), "VALIDATION"); // cùng giải, người khác
    await expectCode(saveNomination(rep, b, { award: "KHAC" }), "VALIDATION"); // giải khác còn lại
    await saveNomination(rep, b, { award: "XS" }); // giải chính không bị ảnh hưởng
    expect((await getNomination(rep, b)).otherBy).toBe(base.fullName);
    expect((await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.others.map((x) => x.userId)).toEqual([f.emp.id]);
    await saveNomination(rep, a, { award: "KHAC" }); // chính người đó đổi giải
    await saveNomination(rep, a, { award: "TOT" }); // nhường suất
    await saveNomination(rep, b, { award: ch });
    // 2 lệnh cùng lúc: chỉ 1 lệnh được
    await saveNomination(rep, b, { award: "XS" });
    const both = await Promise.allSettled([saveNomination(rep, a, { award: ch }), saveNomination(rep, b, { award: "KHAC" })]);
    expect(both.filter((x) => x.status === "fulfilled").length).toBe(1);
    // Dữ liệu chọn từ trước quy tắc: 2 người → chặn gửi, nêu tên
    await prisma.nomination.updateMany({ where: { id: { in: [a, b] } }, data: { award: ch } });
    const l = await prisma.nomination.findUniqueOrThrow({ where: { id: a } });
    const e = await submitNominationList(rep, l.listId).catch((x) => x);
    expect(e.message).toContain("Người Hai");
  });
});
