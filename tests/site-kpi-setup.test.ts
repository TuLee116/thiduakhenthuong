import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, validatePeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { actorOf, buildFixture, expectCode } from "./helpers";

async function setup() {
  const f = await buildFixture({ open: false });
  const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V8" } }); // nạp sẵn bởi migration
  const s2 = await prisma.site.create({ data: { code: "CT-B", name: "Công trình B", locationId: f.mt.id } });
  return { f, tpl, s2 };
}

describe("KPI Cụm công trình — cấu hình đợt & mở đợt", () => {
  it("mẫu V8 có sẵn; phân công, kiểm tra, mở đợt tạo phiếu cho từng cụm (chụp cấu hình)", async () => {
    const { f, tpl, s2 } = await setup();
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, assignments: [
      { siteId: f.site.id, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id },
      { siteId: s2.id, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id },
    ] });
    const v = await validatePeriod(f.period.id);
    expect(v.issues.filter((i) => i.message.startsWith("KPI cụm"))).toEqual([]);
    const r = await openPeriod(f.adminA, f.period.id);
    expect(r.siteKpiSheets).toBe(2);
    const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId: f.period.id }, orderBy: { createdAt: "asc" } });
    expect(sheets.map((s) => s.status)).toEqual(["DRAFT", "DRAFT"]);
    expect((sheets[0].config as { weights: { tc1: number } }).weights.tc1).toBe(35);
    expect(sheets.map((s) => (s.snapshot as { code: string }).code).sort()).toEqual(["CT-A", "CT-B"]);
    // Phiếu cụm không lẫn vào hồ sơ cá nhân / phiếu phòng ban
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id, kind: "INDIVIDUAL" } })).toBeGreaterThan(0);
    // Đã mở thì không đổi cấu hình KPI cụm được
    await expectCode(saveSiteKpiSetup(f.adminA, f.period.id, { templateId: null, assignments: [] }), "VALIDATION");
  });

  it("báo lỗi khi chưa chọn cụm, xung đột quyền; người không phải quản trị bị chặn; bỏ mẫu thì xoá phân công", async () => {
    const { f, tpl } = await setup();
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, assignments: [] });
    expect((await validatePeriod(f.period.id)).issues.map((i) => i.message).join("\n")).toContain("KPI cụm: chọn BKS (cấp 2) và Lãnh đạo (cấp 3) của đợt để tự phân công theo đại diện cụm, hoặc phân công tay");
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, assignments: [{ siteId: f.site.id, preparerId: f.cht.id, checkerId: f.cht.id, finalizerId: f.gd.id }] });
    const v = await validatePeriod(f.period.id);
    expect(v.ok).toBe(false);
    expect(v.issues.some((i) => i.message.includes("xung đột quyền"))).toBe(true);
    await expectCode(saveSiteKpiSetup(await actorOf(f.tpA), f.period.id, { templateId: null, assignments: [] }), "FORBIDDEN");
    await expectCode(saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, assignments: [
      { siteId: f.site.id, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id },
      { siteId: f.site.id, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id },
    ] }), "VALIDATION");
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: null, assignments: [{ siteId: f.site.id, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id }] });
    expect(await prisma.siteKpiAssignment.count({ where: { periodId: f.period.id } })).toBe(0);
    const r = await openPeriod(f.adminA, f.period.id);
    expect(r.siteKpiSheets).toBe(0);
  });
});
