import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { getSheetView, saveSheet, saveSiteTargets, siteTargetBoard } from "@/server/services/site-kpi-sheets";
import { emptySiteKpiInput } from "@/server/kpi/site-kpi";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("BKS giao mục tiêu sản lượng cho cụm", () => {
  it("BKS nhập kế hoạch → phiếu BCH nhận và khoá; BCH nhập khác bị ghi đè; bỏ mục tiêu thì BCH tự nhập lại", async () => {
    const f = await buildFixture({ open: false });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V20" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const s = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    const [bch, bks] = await Promise.all([actorOf(f.cht), actorOf(f.viewer)]);
    expect(await siteTargetBoard(bch, f.period.id)).toBeNull();
    await expectCode(saveSiteTargets(bch, f.period.id, { rows: [{ sheetId: s.id, plan: 100, noCommit: false }] }), "FORBIDDEN");
    let v = (await saveSheet(bch, s.id, s.version, { ...emptySiteKpiInput(), plan: 50, actualSL: 92 })).version;
    expect((await saveSiteTargets(bks, f.period.id, { rows: [{ sheetId: s.id, plan: 100, noCommit: false }] })).changed).toBe(1);
    let view = await getSheetView(bch, s.id);
    expect(view.target).toEqual({ plan: 100, noCommit: false });
    expect(view.stages[0].input?.plan).toBe(100);
    expect(view.stages[0].result?.tc1w).toBe(25); // 92% → 25 điểm
    v = (await saveSheet(bch, s.id, view.version, { ...view.stages[0].input!, plan: 10 })).version;
    const e = await prisma.siteKpiEntry.findFirstOrThrow({ where: { sheetId: s.id, stage: 0 } });
    expect((e.input as { plan: number }).plan).toBe(100);
    // Không ký cam kết
    await saveSiteTargets(bks, f.period.id, { rows: [{ sheetId: s.id, plan: null, noCommit: true }] });
    view = await getSheetView(bch, s.id);
    expect(view.stages[0].result?.tc1Na).toBe(true);
    // Bỏ mục tiêu
    await saveSiteTargets(bks, f.period.id, { rows: [{ sheetId: s.id, plan: null, noCommit: false }] });
    view = await getSheetView(bch, s.id);
    expect(view.target).toBeNull();
    expect((await siteTargetBoard(bks, f.period.id))![0].target).toBeNull();
    expect(v).toBeGreaterThan(0);
  });
});

describe("Cấp 1 chỉ thấy phần mình chấm", () => {
  it("người lập phiếu cụm có quyền xem toàn bộ báo cáo vẫn chỉ thấy cột Cấp 1, không thấy kết quả của BKS / LĐ", async () => {
    const f = await buildFixture({ open: false });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V20" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const s = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    const bch = { ...(await actorOf(f.cht)), seesAllResults: true };
    const v = await getSheetView(bch, s.id);
    expect(v.visibleStages).toEqual([0]);
    const bks = await actorOf(f.viewer);
    expect((await getSheetView(bks, s.id)).visibleStages).toEqual([0, 1, 2]);
  });
});
