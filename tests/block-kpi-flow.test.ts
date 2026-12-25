import { BLOCK_KPI_ENABLED } from "@/config/features";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, validatePeriod, adminFinalizePeriod } from "@/server/services/periods";
import { saveUnitReps } from "@/server/services/org";
import { saveBlockKpiSetup } from "@/server/services/block-kpi";
import { blockSummary, finalizeBlock, forwardBlock, getBlockView, listBlockSheets, myBlockTasks, returnBlock, saveBlockSheet, submitBlock } from "@/server/services/block-kpi-sheets";
import { BLOCK_KPI_PB7 } from "@/server/kpi/block-kpi-pb7";
import { actorOf, buildFixture, expectCode } from "./helpers";

const unit = (code: string) => BLOCK_KPI_PB7.units.find((u) => u.blockCode === code)!;
/** Đủ điểm mọi tiêu chí (bình chọn để trống — BKS nhập số phiếu) */
const full = (code: string) => ({
  values: Object.fromEntries(unit(code).criteria.filter((c) => c.method !== "BC").map((c) => [c.code, c.method === "KH" ? 1200 : ["TT", "KT1", "CN1"].includes(c.method) ? 1 : c.method === "TMIN" ? (c.norm as number) : 0])),
  notes: { "1": "Theo báo cáo năm" }, dkkc: { C1: 0, C2: 0 },
});
const ver = async (id: string) => (await prisma.blockKpiSheet.findUniqueOrThrow({ where: { id } })).version;

/** Khối Kinh tế - Kế hoạch (đại diện TPA) + Ban Kiểm soát (đại diện TPB); BKS = viewer; Ban lãnh đạo = GĐ */
async function setup() {
  const f = await buildFixture({ open: false });
  const ktkh = await prisma.block.create({ data: { code: "KTKH", name: "Khối Kinh tế - Kế hoạch" } });
  const bks = await prisma.block.create({ data: { code: "BKS", name: "Ban Kiểm soát" } });
  await saveUnitReps(f.adminA, "BLOCK", ktkh.id, [f.tpA.id]);
  await saveUnitReps(f.adminA, "BLOCK", bks.id, [f.tpB.id]);
  const tpl = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7" } });
  await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, plans: { KTKH: 1200 } });
  return { f, ktkh, bksBlock: bks, rep: await actorOf(f.tpA), repBks: await actorOf(f.tpB), bks: await actorOf(f.viewer), lead: await actorOf(f.gd) };
}

describe("KPI tập thể Khối / Phòng / Ban văn phòng (mẫu 7 Khối)", () => {
  it("mở đợt tạo phiếu theo mã Khối; Khối tự đánh giá → BKS → Ban lãnh đạo chốt; N/A chỉ BKS/Ban lãnh đạo; bình chọn; khống chế; tổng hợp", async () => {
    const { f, ktkh, rep, bks, lead } = await setup();
    const v = await validatePeriod(f.period.id);
    expect(v.issues.filter((i) => i.message.startsWith("KPI Khối")).map((i) => i.message)).toEqual([expect.stringContaining("5 Khối trong mẫu chưa có ở Tổ chức")]);
    expect((await openPeriod(f.adminA, f.period.id)).blockKpiSheets).toBe(2);
    const s = await prisma.blockKpiSheet.findFirstOrThrow({ where: { blockId: ktkh.id } });
    expect(Number(s.plan)).toBe(1200);
    expect((await myBlockTasks(rep)).map((x) => x.id)).toEqual([s.id]);

    // Cấp 1: Khối không tự ghi N/A; thiếu ô thì chặn gửi; bình chọn để trống được
    await expectCode(saveBlockSheet(rep, s.id, s.version, { ...full("KTKH"), values: { ...full("KTKH").values, "2.2": "N/A" } }), "VALIDATION");
    let ver0 = (await saveBlockSheet(rep, s.id, s.version, { ...full("KTKH"), values: { "1": 1020 } })).version;
    await expectCode(submitBlock(rep, s.id, ver0), "VALIDATION");
    ver0 = (await saveBlockSheet(rep, s.id, ver0, { ...full("KTKH"), values: { ...full("KTKH").values, "1": 1020 } })).version;
    await expectCode(forwardBlock(bks, s.id, ver0), "FORBIDDEN");
    await submitBlock(rep, s.id, ver0);
    let view = await getBlockView(rep, s.id);
    expect(view.visibleStages).toEqual([0]); // Cấp 1 không thấy cột BKS / Ban lãnh đạo
    expect(view.stages[0].result!.items["1"]).toBe(12.5); // 1.020 / 1.200 = 85% → 50% × 25

    // Cấp 2 – BKS: nhận sẵn số Khối, nhập số phiếu bình chọn (tự tính tỷ lệ), ghi N/A, điều chỉnh
    view = await getBlockView(bks, s.id);
    expect(view.stages[1].input!.values).toEqual(view.stages[0].input!.values);
    await expectCode(forwardBlock(bks, s.id, view.version), "VALIDATION"); // chưa có bình chọn
    const bksIn = { ...view.stages[1].input!, values: { ...view.stages[1].input!.values, "2.2": 3, "2.6": "N/A" as const }, votes: { xs: 6, tot: 7, total: 15 }, notes: { "2.2": "Theo BB kiểm tra 05/11" } };
    await expectCode(saveBlockSheet(bks, s.id, view.version, { ...bksIn, votes: { xs: 10, tot: 7, total: 15 } }), "VALIDATION"); // vượt tổng phiếu
    const v1 = (await saveBlockSheet(bks, s.id, view.version, bksIn)).version;
    view = await getBlockView(bks, s.id);
    expect([view.stages[1].input!.values["3"], view.stages[1].result!.items["3"], view.stages[1].result!.items["2.2"], view.stages[1].result!.naWeight]).toEqual([0.8667, 8.67, 7, 10]);
    expect(view.changes[1]).toEqual(["2.2", "2.6", "3"]);
    await forwardBlock(bks, s.id, v1);

    // Cấp 3 – Ban lãnh đạo: nhận sẵn số BKS, ghi khống chế → Không xét thi đua tập thể dù đủ điểm; trả lại BKS được
    view = await getBlockView(lead, s.id);
    expect(view.stages[2].input!.values).toEqual(view.stages[1].input!.values);
    expect(view.stages[2].input!.notes).toEqual({}); // căn cứ điều chỉnh để Ban lãnh đạo tự ghi
    await returnBlock(lead, s.id, view.version, "Xem lại 2.2");
    expect((await prisma.blockKpiSheet.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("IN_REVIEW");
    await forwardBlock(bks, s.id, await ver(s.id));
    view = await getBlockView(lead, s.id);
    const v2 = (await saveBlockSheet(lead, s.id, view.version, { ...view.stages[2].input!, dkkc: { C1: 0, C2: 1 } })).version;
    await finalizeBlock(lead, s.id, v2);
    view = await getBlockView(lead, s.id);
    expect(view.stages[2].result).toMatchObject({ violations: ["C2"], eligible: false, result: "Không xét thi đua tập thể" });
    expect(view.changes[2]).toEqual(["C2"]);

    // Tổng hợp: kết quả chính thức = cột Ban lãnh đạo; đại diện chỉ thấy Khối mình; người không liên quan bị chặn
    const sum = await blockSummary(f.adminA, f.period.id);
    const row = sum.rows.find((r) => r.id === s.id)!;
    expect(row).toMatchObject({ official: true, total: view.stages[2].result!.total, result: "Không xét thi đua tập thể", rank: 1 });
    expect(row.parts![1]).toBe(12.5);
    expect((await blockSummary(rep, f.period.id)).rows.map((r) => r.id)).toEqual([s.id]);
    await expectCode(blockSummary(await actorOf(f.empB), f.period.id), "FORBIDDEN");
    expect((await listBlockSheets(rep)).find((x) => x.id === s.id)!.total).toBe(view.stages[0].result!.total); // Cấp 1 chỉ thấy điểm cột mình
  });

  it("Ban Kiểm soát: tự đánh giá → Ban lãnh đạo (không qua cột BKS); trả lại về Ban; quản trị chốt đợt chốt cả phiếu Khối", async () => {
    const { f, bksBlock, repBks, bks, lead } = await setup();
    await openPeriod(f.adminA, f.period.id);
    const s = await prisma.blockKpiSheet.findFirstOrThrow({ where: { blockId: bksBlock.id } });
    const v0 = (await saveBlockSheet(repBks, s.id, s.version, full("BKS"))).version;
    await submitBlock(repBks, s.id, v0);
    expect((await prisma.blockKpiSheet.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("PENDING_FINAL");
    let view = await getBlockView(lead, s.id);
    expect([view.skipBks, view.visibleStages, view.stages[2].input!.values]).toEqual([true, [0, 2], full("BKS").values]);
    expect((await getBlockView(bks, s.id)).access.edit).toBe(false); // BKS không chấm phiếu của chính Ban Kiểm soát
    await returnBlock(lead, s.id, view.version, "Bổ sung");
    expect((await prisma.blockKpiSheet.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("RETURNED");
    view = await getBlockView(repBks, s.id);
    await submitBlock(repBks, s.id, view.version);
    const r = await adminFinalizePeriod(f.adminA, f.period.id, "Hết hạn");
    expect(r.blockKpi).toBe(2);
  });
});

describe("KPI Khối: bổ sung phiếu cho Khối có đại diện sau khi mở đợt", () => {
  it("Ban Kiểm soát chưa có đại diện lúc mở → không có phiếu; gán đại diện, tạm dừng đợt, lưu lại KPI Khối → có phiếu; phiếu cũ giữ nguyên", async () => {
    const f = await buildFixture({ open: false });
    const ktkh = await prisma.block.create({ data: { code: "KTKH", name: "Khối Kinh tế - Kế hoạch" } });
    const bks = await prisma.block.create({ data: { code: "BKS", name: "Ban Kiểm soát" } });
    await saveUnitReps(f.adminA, "BLOCK", ktkh.id, [f.tpA.id]);
    const tpl = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7" } });
    await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, plans: { KTKH: 1200 } });
    await openPeriod(f.adminA, f.period.id);
    const old = await prisma.blockKpiSheet.findMany({ where: { periodId: f.period.id } });
    expect(old.map((x) => x.blockId)).toEqual([ktkh.id]);
    await saveUnitReps(f.adminA, "BLOCK", bks.id, [f.tpB.id]);
    await prisma.period.update({ where: { id: f.period.id }, data: { paused: true } });
    await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, plans: { KTKH: 1200 } });
    const now = await prisma.blockKpiSheet.findMany({ where: { periodId: f.period.id }, orderBy: { createdAt: "asc" } });
    expect(now.map((x) => x.blockId).sort()).toEqual([ktkh.id, bks.id].sort());
    expect(now.find((x) => x.blockId === ktkh.id)!.id).toBe(old[0].id);
    expect(now.find((x) => x.blockId === bks.id)!.preparerId).toBe(f.tpB.id);
  });
});

describe("KPI Khối: tự thêm phiếu khi gán đại diện lúc đợt đang mở", () => {
  it.skipIf(!BLOCK_KPI_ENABLED)("không cần tạm dừng: lưu đại diện Ban Kiểm soát → có phiếu ngay; lưu lại không tạo trùng", async () => {
    const f = await buildFixture({ open: false });
    const ktkh = await prisma.block.create({ data: { code: "KTKH", name: "Khối Kinh tế - Kế hoạch" } });
    const bks = await prisma.block.create({ data: { code: "BKS", name: "Ban Kiểm soát" } });
    await saveUnitReps(f.adminA, "BLOCK", ktkh.id, [f.tpA.id]);
    const tpl = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7" } });
    await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, plans: { KTKH: 1200 } });
    await openPeriod(f.adminA, f.period.id);
    expect(await prisma.blockKpiSheet.count()).toBe(1);
    await saveUnitReps(f.adminA, "BLOCK", bks.id, [f.tpB.id]);
    await saveUnitReps(f.adminA, "BLOCK", bks.id, [f.tpB.id]);
    expect((await prisma.blockKpiSheet.findMany()).map((x) => x.blockId).sort()).toEqual([ktkh.id, bks.id].sort());
  });
});
