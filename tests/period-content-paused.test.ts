import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, pausePeriod, resumePeriod } from "@/server/services/periods";
import { saveUnitReps } from "@/server/services/org";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { saveBlockKpiSetup } from "@/server/services/block-kpi";
import { getBlockView } from "@/server/services/block-kpi-sheets";
import { getSheetView } from "@/server/services/site-kpi-sheets";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Đợt tạm dừng: sửa lại nội dung đánh giá (Bước 2)", () => {
  it("đợt đang chạy chặn; tạm dừng thì đổi mẫu cụm / Khối / kế hoạch năm → phiếu chưa chốt cập nhật, phiếu đã chốt giữ nguyên", async () => {
    const f = await buildFixture({ open: false });
    const ktkh = await prisma.block.create({ data: { code: "KTKH", name: "Khối Kinh tế - Kế hoạch" } });
    await saveUnitReps(f.adminA, "BLOCK", ktkh.id, [f.tpA.id]);
    const [v18, v20, b4, b8] = await Promise.all([
      prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V18" } }), prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V20" } }),
      prisma.blockKpiTemplate.findFirstOrThrow({ where: { code: { not: "PB7-V08" }, active: true } }), prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7-V08" } }),
    ]);
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: v18.id });
    await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: b4.id, plans: { KTKH: 1000 } });
    await openPeriod(f.adminA, f.period.id);
    const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId: f.period.id }, orderBy: { id: "asc" } });
    expect(sheets.length).toBeGreaterThan(0);
    // Đợt đang chạy: không đổi được
    await expectCode(saveSiteKpiSetup(f.adminA, f.period.id, { templateId: v20.id }), "VALIDATION");
    // 1 phiếu cụm đã chốt → giữ nguyên
    const done = sheets[0];
    await prisma.siteKpiSheet.update({ where: { id: done.id }, data: { status: "FINALIZED" } });
    await pausePeriod(f.adminA, f.period.id, "Đổi mẫu KPI");
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: v20.id });
    await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: b8.id, plans: { KTKH: 1950 } });
    await expectCode(saveSiteKpiSetup(f.adminA, f.period.id, { templateId: null }), "VALIDATION"); // đã có phiếu: không bỏ được
    const after = await prisma.siteKpiSheet.findMany({ where: { periodId: f.period.id }, orderBy: { id: "asc" } });
    const code = (s: { snapshot: unknown }) => (s.snapshot as { template: { code: string } }).template.code;
    expect(code(after[0])).toBe("V18");
    for (const s of after.slice(1)) expect(code(s)).toBe("V20");
    const blk = await prisma.blockKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    expect([code(blk), Number(blk.plan)]).toEqual(["PB7-V08", 1950]);
    await resumePeriod(f.adminA, f.period.id);
    const bks = await actorOf(f.viewer);
    // Phiếu Cấp 1 chưa gửi: BKS chưa mở được; quản trị đợt xét mở được
    if (after[1]) { await expectCode(getSheetView(bks, after[1].id), "FORBIDDEN"); expect((await getSheetView(f.adminA, after[1].id)).id).toBe(after[1].id); }
    await expectCode(getBlockView(bks, blk.id), "FORBIDDEN");
    expect((await getBlockView(f.adminA, blk.id)).id).toBe(blk.id);
    expect(await prisma.auditLog.count({ where: { action: { in: ["period.site_kpi_saved", "period.block_kpi_saved"] }, entityId: f.period.id } })).toBe(4);
  });
});
