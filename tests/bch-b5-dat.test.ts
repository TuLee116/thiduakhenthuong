import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { proposeBch } from "@/server/services/proposals";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { getBchView, saveBchSheet } from "@/server/services/bch-kpi-sheets";
import { BCH_KPI_B5 } from "@/server/kpi/bch-kpi-b5";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Mẫu B5 — tiêu chí Đạt / Không đạt (cách tính DAT)", () => {
  it("lưu được Đạt / Không đạt; nhập số vào tiêu chí DAT bị chặn", async () => {
    const f = await buildFixture({ open: false });
    const t = BCH_KPI_B5.titles.find((x) => x.no === 4)!;
    const dat = t.criteria.find((c) => c.method === "DAT")!;
    const num = t.criteria.find((c) => c.method !== "DAT")!;
    const pos = await prisma.position.create({ data: { code: "CHT", name: "Chỉ huy trưởng" } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id } });
    await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
    await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B5" } })).id });
    await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id, evaluatorId: { not: f.cht.id } } });
    await openPeriod(f.adminA, f.period.id);
    const l1 = await actorOf(f.cht);
    const { id } = await proposeBch(l1, f.period.id, f.emp.id);
    const ver = async () => (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version;
    await saveBchSheet(l1, id, await ver(), { values: { [dat.no]: "Không đạt", [num.no]: 0 }, notes: {} });
    expect((await getBchView(l1, id)).stages[0].input?.values[String(dat.no)]).toBe("Không đạt");
    await expectCode(saveBchSheet(l1, id, await ver(), { values: { [dat.no]: 1 }, notes: {} }), "VALIDATION");
    await expectCode(saveBchSheet(l1, id, await ver(), { values: { [num.no]: "Đạt" }, notes: {} }), "VALIDATION");
  });
});
