import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { myVoteList, myVotes } from "@/server/services/votes";
import { actorOf, buildFixture } from "./helpers";

describe("Trang Bình chọn: báo đúng trạng thái cuộc bình chọn", () => {
  it("có tên trong danh sách nhưng cuộc chưa mở → hiện “Chưa mở” (không có phiếu); mở rồi → bình chọn được", async () => {
    const f = await buildFixture();
    await prisma.voteCampaign.deleteMany({ where: { periodId: f.period.id } });
    const c = await prisma.voteCampaign.create({ data: { periodId: f.period.id, name: "Bình chọn phòng ban", targetTypes: ["BLOCK"], voterUserIds: [f.cht.id] } });
    const a = await actorOf(f.cht);
    expect(await myVotes(a)).toHaveLength(0);
    expect((await myVoteList(a)).map((x) => x.status)).toEqual(["DRAFT"]);
    await prisma.voteCampaign.update({ where: { id: c.id }, data: { status: "OPEN", openedAt: new Date() } });
    expect(await myVotes(a)).toHaveLength(1);
    expect((await myVoteList(await actorOf(f.emp))).length).toBe(0);
  });
});
