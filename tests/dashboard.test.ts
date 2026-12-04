import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { dashboard } from "@/server/services/dashboard";
import { actorOf, buildFixture } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture(); });

describe("Tổng quan (dashboard)", () => {
  it("đếm đúng theo trạng thái, xếp hạng đồng hạng, chỉ người có quyền mới thấy điểm", async () => {
    const evs = await prisma.evaluation.findMany({ where: { periodId: f.period.id, kind: "INDIVIDUAL" }, orderBy: { id: "asc" } });
    expect(evs.length).toBe(4);
    const pct = [100, 100, 90];
    for (let i = 0; i < 3; i++) await prisma.evaluation.update({ where: { id: evs[i].id }, data: { status: "FINALIZED", finalPercent: pct[i], classification: "Xuất sắc", finalizedAt: new Date() } });

    const d = await dashboard(await actorOf(f.viewer));
    if (!d.period) throw new Error("thiếu đợt");
    expect(d.ind.total).toBe(4);
    expect(d.ind.FINALIZED).toBe(3);
    expect(d.ind.DRAFT).toBe(1);
    expect(d.dep.total).toBe(1);
    expect(d.byBlock).toHaveLength(1);
    expect(d.byBlock[0].total).toBe(4);
    expect(d.ranking?.avgPercent).toBe("96.7");
    expect(d.ranking?.deptCount).toBe(1);
    expect(d.ranking?.people.map((p) => p.rank)).toEqual([1, 1, 3]);
    expect(d.ranking?.tiedBeyond).toBe(0);

    const e = await dashboard(await actorOf(f.empB));
    if (!e.period) throw new Error("thiếu đợt");
    expect(e.ranking).toBeNull();
  });
});
