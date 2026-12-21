import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { syncSiteSnapshots } from "@/server/services/site-snapshots";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { buildFixture } from "./helpers";

describe("Đổi mã / tên cụm ở Tổ chức → nhãn trên phiếu đã tạo đồng bộ theo", () => {
  it("phiếu cụm: code, name, location cập nhật; số liệu giữ nguyên", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V21" } });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await openPeriod(f.adminA, f.period.id);
    const s0 = await prisma.siteKpiSheet.findFirstOrThrow({ where: { siteId: f.site.id } });
    await prisma.site.update({ where: { id: f.site.id }, data: { code: "KV1-BN", name: "Cụm Bà Nà" } });
    await prisma.location.update({ where: { id: f.mt.id }, data: { name: "Khu vực 1 (Đà Nẵng)" } });
    await prisma.$transaction((tx) => syncSiteSnapshots(tx, { siteIds: [f.site.id] }));
    const s1 = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: s0.id } });
    expect(s1.snapshot).toMatchObject({ code: "KV1-BN", name: "Cụm Bà Nà", location: "Khu vực 1 (Đà Nẵng)" });
    expect([s1.status, s1.version]).toEqual([s0.status, s0.version]);
  });
});
