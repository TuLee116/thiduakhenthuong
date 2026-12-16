import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { listSheets, myKpiSheetTasks, periodSummary, siteKpiResultsBySite } from "@/server/services/site-kpi-sheets";
import { saveUnitReps } from "@/server/services/org";
import { awardBch } from "@/server/kpi/bch-kpi";
import { actorOf, buildFixture } from "./helpers";

describe("Cụm chỉ đánh giá cá nhân (không chấm KPI tập thể cụm — vd nhà tư)", () => {
  it("mở đợt không tạo phiếu KPI cụm; phiếu đã có bị ẩn khỏi danh sách, việc, tổng hợp; xét thi đua cá nhân không phụ thuộc xếp loại cụm", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V8" } });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    const sB = await prisma.site.create({ data: { code: "CT-B", name: "Công trình B", locationId: f.mt.id } });
    await saveUnitReps(f.adminA, "SITE", sB.id, [f.tpB.id]); // cụm thường vẫn chấm KPI cụm
    await prisma.site.update({ where: { id: f.site.id }, data: { clusterKpi: false } });
    await openPeriod(f.adminA, f.period.id);
    expect(await prisma.siteKpiSheet.count({ where: { siteId: sB.id } })).toBe(1);
    expect(await prisma.siteKpiSheet.count({ where: { siteId: f.site.id } })).toBe(0);

    // Đợt đang mở đã có phiếu (cụm được tắt sau): ẩn khỏi danh sách / việc / tổng hợp
    await prisma.site.update({ where: { id: f.site.id }, data: { clusterKpi: true } });
    const f2 = await prisma.period.create({ data: { code: "P2", name: "Đợt 2", startDate: new Date(), endDate: new Date(Date.now() + 864e5), submitDeadline: new Date(Date.now() + 864e5), siteKpiTemplateId: tpl.id } });
    await openPeriod(f.adminA, f2.id);
    expect(await prisma.siteKpiSheet.count({ where: { siteId: f.site.id, periodId: f2.id } })).toBe(1);
    const bch = await actorOf(f.cht);
    expect((await myKpiSheetTasks(bch)).length).toBe(1);
    await prisma.site.update({ where: { id: f.site.id }, data: { clusterKpi: false } });
    expect([(await listSheets(bch)).length, (await myKpiSheetTasks(bch)).length]).toEqual([0, 0]);
    expect((await periodSummary(f.adminA, f2.id))!.rows.map((x) => x.siteId)).toEqual([sB.id]);
    expect((await siteKpiResultsBySite(f2.id)).get(f.site.id)).toMatchObject({ none: true });

    // Chức danh quản lý cụm: không bị "chưa có xếp loại cụm"
    const cfg = { grading: [{ label: "Tốt", min: 85, award: true }, { label: "Cần cải thiện", min: 0, award: false }], fallback: "Cần cải thiện" };
    const r = { cap: 100, classification: "Tốt" };
    expect(awardBch(cfg, { clusterManager: true }, r, {}, null)).toMatchObject({ pending: true });
    expect(awardBch(cfg, { clusterManager: true }, r, {}, null, true)).toEqual({ eligible: true, text: "ĐƯỢC XÉT THI ĐUA" });
  });
});
