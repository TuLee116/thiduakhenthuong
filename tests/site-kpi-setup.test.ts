import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, validatePeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { saveUnitReps } from "@/server/services/org";
import { actorOf, buildFixture, expectCode } from "./helpers";

async function setup() {
  const f = await buildFixture({ open: false }); // CT-A có đại diện CHT
  const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V8" } }); // nạp sẵn bởi migration
  const s2 = await prisma.site.create({ data: { code: "CT-B", name: "Công trình B", locationId: f.mt.id } });
  return { f, tpl, s2 };
}

describe("KPI Cụm công trình — cấu hình đợt & mở đợt (tự phân công theo đại diện cụm)", () => {
  it("cụm chưa có đại diện: cảnh báo, không có phiếu; có đại diện: mở đợt tạo phiếu (cấp 2/3 theo vai trò, chụp cấu hình)", async () => {
    const { f, tpl, s2 } = await setup();
    await expectCode(saveSiteKpiSetup(await actorOf(f.tpA), f.period.id, { templateId: tpl.id }), "FORBIDDEN");
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    let v = await validatePeriod(f.period.id);
    expect(v.ok).toBe(true);
    expect(v.issues.find((i) => i.message.startsWith("KPI cụm: 1 cụm chưa có đại diện"))?.ref).toBe("CT-B – Công trình B");
    await saveUnitReps(f.adminA, "SITE", s2.id, [f.tpB.id]);
    v = await validatePeriod(f.period.id);
    expect(v.issues.filter((i) => i.message.startsWith("KPI cụm"))).toEqual([]);
    const r = await openPeriod(f.adminA, f.period.id);
    expect(r.siteKpiSheets).toBe(2);
    const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId: f.period.id }, orderBy: { createdAt: "asc" } });
    expect(sheets.map((s) => [(s.snapshot as { code: string }).code, s.preparerId, s.checkerId, s.finalizerId, s.status]).sort()).toEqual([
      ["CT-A", f.cht.id, "", "", "DRAFT"], ["CT-B", f.tpB.id, "", "", "DRAFT"],
    ]);
    expect((sheets[0].config as { weights: { tc1: number } }).weights.tc1).toBe(35);
    await expectCode(saveSiteKpiSetup(f.adminA, f.period.id, { templateId: null }), "VALIDATION"); // đã mở: không đổi
  });

  it("không cụm nào có đại diện → lỗi chặn mở; đại diện bị khoá → lỗi; bỏ mẫu → không phiếu", async () => {
    const { f, tpl } = await setup();
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await prisma.user.update({ where: { id: f.cht.id }, data: { active: false } });
    expect((await validatePeriod(f.period.id)).issues.some((i) => i.severity === "error" && i.message.includes("đại diện cụm đã bị khoá"))).toBe(true);
    await prisma.unitRep.deleteMany({ where: { unit: "SITE" } });
    const v = await validatePeriod(f.period.id);
    expect(v.ok).toBe(false);
    expect(v.issues.map((i) => i.message).join("\n")).toContain("KPI cụm: chưa cụm nào có đại diện");
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: null });
    const r = await openPeriod(f.adminA, f.period.id);
    expect(r.siteKpiSheets).toBe(0);
  });
});
