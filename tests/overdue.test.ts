import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { lateWork } from "@/server/services/overdue";
import { pausePeriod } from "@/server/services/periods";
import { proposeEssay } from "@/server/services/essay";
import { actorOf, buildFixture } from "./helpers";

describe("Quá hạn nộp: chỉ cảnh báo", () => {
  it("chưa tới hạn → không báo; quá hạn → Cấp 1 thấy phần mình, BKS thấy mọi người, vẫn làm việc được; tạm dừng / đã gửi → hết báo", async () => {
    const f = await buildFixture();
    const [rep, other, bks] = await Promise.all([f.tpA, f.tpB, f.viewer].map((u) => actorOf(u)));
    await proposeEssay(rep, f.period.id, "USER", f.empVP.id);
    expect(await lateWork(rep, true)).toEqual([]);
    await prisma.period.update({ where: { id: f.period.id }, data: { submitDeadline: new Date(Date.now() - 36 * 3600_000) } });
    expect((await lateWork(rep, true)).map((x) => [x.days, x.people.map((p) => [p.name, p.sheets, p.lists])])).toEqual([[2, [["TPA", 1, 0]]]]);
    expect(await lateWork(other, true)).toEqual([]);
    expect(await lateWork(other, false)).toEqual([]);
    await proposeEssay(other, f.period.id, "USER", f.empB.id); // quá hạn vẫn đề xuất được
    expect((await lateWork(bks, false))[0].people.map((p) => p.name)).toEqual(["TPA", "TPB"]);
    await prisma.essaySheet.updateMany({ where: { subjectId: f.empB.id }, data: { status: "IN_REVIEW" } });
    expect((await lateWork(bks, false))[0].people.map((p) => p.name)).toEqual(["TPA"]);
    await pausePeriod(f.adminA, f.period.id, "Họp");
    expect(await lateWork(rep, true)).toEqual([]);
  });
});
