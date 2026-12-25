import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { blockVoteCounts, blockVoteTally, campaignAction, createCampaign, submitBallot, updateCampaign, voteResults } from "@/server/services/votes";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** Bình chọn xếp loại năm 2026: mỗi người chọn 1 Khối Xuất sắc + 1 Khối Tốt (khác nhau); thống kê số phiếu, không quy đổi điểm */
describe("Bình chọn Khối/Phòng/Ban — 1 Xuất sắc + 1 Tốt mỗi người", () => {
  it("chặn thiếu / thừa / trùng; bảng tổng hợp tạm tính khi đang mở, đếm XS / Tốt / tổng", async () => {
    const f = await buildFixture({ open: false });
    const bs = await Promise.all([["KTKH", "Khối Kinh tế - Kế hoạch"], ["TCKT", "Khối Tài chính - Kế toán"], ["BKS", "Ban Kiểm soát"]].map(([code, name]) => prisma.block.create({ data: { code, name } })));
    await openPeriod(f.adminA, f.period.id);
    const g1A = await prisma.grade.create({ data: { code: "1A", name: "Bậc 1A", level: 10 } });
    await prisma.user.updateMany({ where: { id: { in: [f.gd.id, f.fin.id, f.fin2.id] } }, data: { gradeId: g1A.id } });
    const c = await createCampaign(f.adminA, f.period.id);
    await updateCampaign(f.adminA, c.id, c.version, { mode: "GRADE", name: "Bình chọn Khối", rules: null, scoreMin: 0, scoreMax: 100, decimals: 2, targetTypes: ["BLOCK"], departmentIds: [], blockIds: bs.map((b) => b.id), requireAll: true, minTargets: 1, excludeOwnUnit: false, voterGradeIds: [g1A.id], voterPositionIds: [] });
    expect(await blockVoteTally(f.period.id)).toBeNull(); // chưa mở
    await campaignAction(f.adminA, c.id, "open");
    const e = (id: string, score: number) => ({ targetType: "BLOCK" as const, targetId: id, score });
    const vote = async (u: typeof f.gd, entries: ReturnType<typeof e>[]) => submitBallot(await actorOf(u), c.id, { entries });
    await expectCode(vote(f.gd, [e(bs[0].id, 2)]), "VALIDATION"); // thiếu Tốt
    await expectCode(vote(f.gd, [e(bs[0].id, 2), e(bs[1].id, 2), e(bs[2].id, 1)]), "VALIDATION"); // 2 Xuất sắc
    await expectCode(vote(f.gd, [e(bs[0].id, 2), e(bs[0].id, 1)]), "VALIDATION"); // trùng Khối
    await vote(f.gd, [e(bs[0].id, 2), e(bs[1].id, 1), e(bs[2].id, 0)]);
    await vote(f.fin, [e(bs[0].id, 2), e(bs[2].id, 1)]);
    // Đang mở: BKS / Lãnh đạo xem tạm tính
    const t = (await blockVoteTally(f.period.id))!;
    expect([t.status, t.ballots, t.voters, t.xs, t.tot]).toEqual(["OPEN", 2, 3, 2, 2]);
    expect(t.rows.map((r) => [r.code, r.xs, r.tot, r.total])).toEqual([["KTKH", 2, 0, 2], ["BKS", 0, 1, 1], ["TCKT", 0, 1, 1]]);
    expect((await voteResults(f.adminA, c.id)).rows.find((r) => r.targetId === bs[0].id)).toMatchObject({ xs: 2, tot: 0 });
    expect(await prisma.voteEntry.count()).toBe(4); // chỉ lưu 2 lựa chọn / phiếu
    await campaignAction(f.adminA, c.id, "close");
    expect((await blockVoteCounts(f.period.id))!.get(bs[0].id)).toEqual({ xs: 2, tot: 0, total: 2 });
    expect((await blockVoteTally(f.period.id))!.status).toBe("CLOSED");
  });
});
