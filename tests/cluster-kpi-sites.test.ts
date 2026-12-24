import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { clusterSiteOptions, setClusterKpiSites } from "@/server/services/cluster-kpi-sites";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** Cấp quyền quản trị 1 mục cho tài khoản (BKS chỉ sửa được khi được cấp quyền) */
const grant = async (userId: string, module: string) => { await prisma.userRole.create({ data: { userId, role: "ADMIN" } }); await prisma.adminGrant.create({ data: { userId, module } }); };

describe("Chọn cụm công trình chấm KPI tập thể", () => {
  it("BKS bỏ / chọn lại cụm: đợt đang chạy tạo phiếu cho cụm mới chọn (có đại diện); người khác không được", async () => {
    const f = await buildFixture({ open: false });
    await prisma.site.update({ where: { id: f.site.id }, data: { clusterKpi: false } });
    const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V20" } });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await prisma.site.update({ where: { id: f.site.id }, data: { clusterKpi: true } }); // mở đợt cần ≥1 cụm
    const other = await prisma.site.create({ data: { code: "CT-X", name: "Cụm X", locationId: f.site.locationId, clusterKpi: false } });
    await openPeriod(f.adminA, f.period.id);
    expect(await prisma.siteKpiSheet.count({ where: { periodId: f.period.id } })).toBe(1);
    await expectCode(setClusterKpiSites(await actorOf(f.cht), { ids: [] }), "FORBIDDEN");
    await expectCode(setClusterKpiSites(await actorOf(f.viewer), { ids: [] }), "FORBIDDEN"); // BKS chưa được cấp quyền
    await grant(f.viewer.id, "tieu-chi");
    const bks = await actorOf(f.viewer);
    // Bỏ cụm có phiếu, chọn cụm X (chưa có đại diện → chưa tạo phiếu)
    let r = await setClusterKpiSites(bks, { ids: [other.id] });
    expect(r).toMatchObject({ on: 1, off: 1, created: 0 });
    expect(r.noRep).toHaveLength(1);
    expect((await clusterSiteOptions()).filter((s) => s.on).map((s) => s.code)).toEqual(["CT-X"]);
    // Chọn lại cụm cũ: phiếu cũ còn nguyên, không tạo trùng
    r = await setClusterKpiSites(bks, { ids: [f.site.id] });
    expect(r.created).toBe(0);
    expect(await prisma.siteKpiSheet.count({ where: { periodId: f.period.id } })).toBe(1);
    // Cụm X có đại diện → chọn thì tạo phiếu ngay
    await prisma.unitRep.create({ data: { unit: "SITE", unitId: other.id, userId: f.cht.id } });
    r = await setClusterKpiSites(bks, { ids: [f.site.id, other.id] });
    expect(r.created).toBe(1);
    expect(await prisma.siteKpiSheet.count({ where: { periodId: f.period.id, siteId: other.id } })).toBe(1);
  });
});
