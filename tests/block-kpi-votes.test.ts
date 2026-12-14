import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveUnitReps } from "@/server/services/org";
import { saveBlockKpiSetup } from "@/server/services/block-kpi";
import { getBlockView, saveBlockSheet, submitBlock } from "@/server/services/block-kpi-sheets";
import { blockVoteCounts, campaignAction, createCampaign, submitBallot, updateCampaign, voteResults } from "@/server/services/votes";
import { BLOCK_KPI_PB7 } from "@/server/kpi/block-kpi-pb7";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** Bình chọn kiểu xếp loại (Xuất sắc / Tốt / Không đánh giá) → Tiêu chí 3 phiếu KPI Khối */
describe("Bình chọn Khối/Phòng/Ban — xếp loại Xuất sắc / Tốt cho Tiêu chí 3 KPI Khối", () => {
  it("phiếu xếp loại chỉ nhận 0/1/2; đóng bình chọn → đếm Xuất sắc, Tốt, tổng phiếu; Khối gửi lên tự điền Tiêu chí 3", async () => {
    const f = await buildFixture({ open: false });
    const ktkh = await prisma.block.create({ data: { code: "KTKH", name: "Khối Kinh tế - Kế hoạch" } });
    await saveUnitReps(f.adminA, "BLOCK", ktkh.id, [f.tpA.id]);
    await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: (await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7" } })).id, plans: { KTKH: 1200 } });
    await openPeriod(f.adminA, f.period.id);

    // Cuộc bình chọn xếp loại: 3 cán bộ điều hành (bậc 1A) chấm các Khối; thang tự đặt 0–2, số nguyên
    const g1A = await prisma.grade.create({ data: { code: "1A", name: "Bậc 1A", level: 10 } });
    await prisma.user.updateMany({ where: { id: { in: [f.gd.id, f.fin.id, f.fin2.id] } }, data: { gradeId: g1A.id } });
    const c = await createCampaign(f.adminA, f.period.id);
    await updateCampaign(f.adminA, c.id, c.version, { mode: "GRADE", name: "Bình chọn Khối", rules: null, scoreMin: 0, scoreMax: 100, decimals: 2, targetTypes: ["BLOCK"], departmentIds: [], blockIds: [ktkh.id], requireAll: true, minTargets: 1, excludeOwnUnit: false, voterGradeIds: [g1A.id], voterPositionIds: [] });
    expect(await prisma.voteCampaign.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ mode: "GRADE", decimals: 0 });
    expect(Number((await prisma.voteCampaign.findUniqueOrThrow({ where: { id: c.id } })).scoreMax)).toBe(2);
    await campaignAction(f.adminA, c.id, "open");
    const vote = async (u: typeof f.gd, score: number) => submitBallot(await actorOf(u), c.id, { entries: [{ targetType: "BLOCK", targetId: ktkh.id, score }] });
    await expectCode(vote(f.gd, 3), "VALIDATION"); // ngoài 0–2
    await expectCode(vote(f.gd, 1.5), "VALIDATION"); // không phải số nguyên
    await vote(f.gd, 2); await vote(f.fin, 1); await vote(f.fin2, 0);
    expect(await blockVoteCounts(f.period.id)).toBeNull(); // chưa đóng → chưa dùng
    await campaignAction(f.adminA, c.id, "close");
    expect((await blockVoteCounts(f.period.id))!.get(ktkh.id)).toEqual({ xs: 1, tot: 1, total: 3 });
    const res = await voteResults(f.adminA, c.id);
    expect(res.rows.find((r) => r.targetId === ktkh.id)).toMatchObject({ xs: 1, tot: 1, ratio: 0.6667 });

    // Khối gửi lên → cột BKS có sẵn số phiếu và tỷ lệ (2 / 3 = 66,67% < 70% → 0 điểm)
    const rep = await actorOf(f.tpA);
    const s = await prisma.blockKpiSheet.findFirstOrThrow({ where: { blockId: ktkh.id } });
    const unit = BLOCK_KPI_PB7.units.find((u) => u.blockCode === "KTKH")!;
    const values = Object.fromEntries(unit.criteria.filter((x) => x.method !== "BC").map((x) => [x.code, x.method === "KH" ? 1200 : x.method === "TT" ? 1 : 0]));
    const v = (await saveBlockSheet(rep, s.id, s.version, { values, notes: {}, dkkc: { C1: 0, C2: 0 } })).version;
    await submitBlock(rep, s.id, v);
    const view = await getBlockView(await actorOf(f.viewer), s.id);
    expect([view.stages[1].input!.votes, view.stages[1].input!.values["3"], view.stages[1].result!.items["3"], view.voteCounts]).toEqual([{ xs: 1, tot: 1, total: 3 }, 0.6667, 0, { xs: 1, tot: 1, total: 3 }]);
  });
});
