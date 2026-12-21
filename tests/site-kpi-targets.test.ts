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
    expect((await saveSiteTargets(bks, f.period.id, { rows: [{ sheetId: s.id, plan: 100, actualSL: 92, noCommit: false }] })).changed).toBe(1);
    let view = await getSheetView(bch, s.id);
    expect(view.target).toMatchObject({ plan: 100, noCommit: false });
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
    await expectCode(getSheetView(bks, s.id), "FORBIDDEN"); // Cấp 1 chưa gửi → BKS chưa mở được
    expect((await getSheetView(f.adminA, s.id)).visibleStages).toEqual([0, 1, 2]);
  });
});

describe("Thông tin cụm công trình do BKS thiết lập (V20)", () => {
  it("Cấp 1 không tự nhập A.4/A.5/1.2/2.2/2.3/1.4/IV.5; BKS nhập → phiếu tự lấy; Cấp 1 gửi được dù BKS chưa nhập", async () => {
    const f = await buildFixture({ open: false });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V20" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const s = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    const [bch, bks] = await Promise.all([actorOf(f.cht), actorOf(f.viewer)]);
    // Cấp 1 cố nhập các mục BKS → bị bỏ
    await saveSheet(bch, s.id, s.version, { ...emptySiteKpiInput(), contractCount: 9, contractValue: 999, plan: 10, actualSL: 99, penalty: 5, unresolved: 5, explain: "Phù hợp" });
    let v = await getSheetView(bch, s.id);
    const i0 = v.stages[0].input!;
    expect([i0.contractCount, i0.contractValue, i0.plan, i0.actualSL, i0.penalty, i0.unresolved, i0.explain]).toEqual([null, null, null, null, null, null, null]);
    await saveSiteTargets(bks, f.period.id, { rows: [{ sheetId: s.id, contractCount: 3, contractValue: 500, plan: 100, actualSL: 92, docValue: 80, penalty: 1, unresolved: 0.5, noCommit: false, explain: "Phù hợp", note: "OK" }] });
    v = await getSheetView(bch, s.id);
    const i1 = v.stages[0].input!;
    expect([i1.contractCount, i1.contractValue, i1.plan, i1.actualSL, i1.docValue, i1.penalty, i1.unresolved, i1.explain]).toEqual([3, 500, 100, 92, 80, 1, 0.5, "Phù hợp"]);
    expect(v.stages[0].result?.tc1w).toBe(27.5); // 92% → 25 + 10% giải trình phù hợp
    const board = await siteTargetBoard(bks, f.period.id);
    expect(board![0].target?.note).toBe("OK");
  });
});
