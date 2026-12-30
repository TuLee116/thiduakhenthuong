import { expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { ballotDetails, blockVoteTally, submitBallot } from "@/server/services/votes";
import { actorOf, buildFixture } from "./helpers";

it("Chi tiết phiếu bình chọn: Ban Lãnh đạo thấy ai chọn đơn vị nào, khớp tổng số phiếu; chủ hệ thống cũng thấy; BKS, Cấp 1 không thấy", async () => {
  const f = await buildFixture();
  const b2 = await prisma.block.create({ data: { code: "KT2", name: "Khối Kinh tế" } });
  await prisma.voteCampaign.create({ data: { periodId: f.period.id, name: "BC", mode: "GRADE", status: "OPEN", scoreMin: 0, scoreMax: 2, decimals: 0, targetTypes: ["BLOCK"], blockIds: [f.block.id, b2.id], voterUserIds: [f.cht.id, f.tpB.id] } });
  const c = await prisma.voteCampaign.findUniqueOrThrow({ where: { periodId: f.period.id } });
  await prisma.user.update({ where: { id: f.cht.id }, data: { titleText: "Giám đốc Dự án" } });
  const vote = async (u: typeof f.cht, xs: string, tot: string) => submitBallot(await actorOf(u), c.id, { entries: [{ targetType: "BLOCK", targetId: xs, score: "2", comment: null }, { targetType: "BLOCK", targetId: tot, score: "1", comment: "Phối hợp tốt" }] } as never);
  await vote(f.cht, f.block.id, b2.id); await vote(f.tpB, f.block.id, b2.id);
  const d = (await ballotDetails(await actorOf(f.gd), f.period.id))!;
  expect(d.map((r) => [r.name, r.title, r.xs?.name, r.tot?.name, r.tot?.comment])).toEqual([["CHT", "Giám đốc Dự án", "Khối Thi công", "Khối Kinh tế", "Phối hợp tốt"], ["TPB", "Kỹ sư", "Khối Thi công", "Khối Kinh tế", "Phối hợp tốt"]]);
  expect(await ballotDetails(f.adminA, f.period.id)).toEqual(d); // chủ hệ thống
  const t = (await blockVoteTally(f.period.id))!;
  for (const x of t.rows) expect([d.filter((r) => r.xs?.id === x.id).length, d.filter((r) => r.tot?.id === x.id).length]).toEqual([x.xs, x.tot]);
  for (const a of [await actorOf(f.viewer), await actorOf(f.cht)]) expect(await ballotDetails(a, f.period.id)).toBeNull();
});
