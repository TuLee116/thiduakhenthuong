import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { awardTitles, saveAwardTitles } from "@/server/services/award-titles";
import { nominationBoard, saveNomination, submitNominationList, toggleNomination } from "@/server/services/nominations";
import { actorOf, buildFixture, expectCode, withPdf } from "./helpers";

describe("Điều kiện đủ / chưa đủ 6 tháng của danh hiệu đề xuất", () => {
  it("mặc định Xuất sắc / Tốt chỉ CBNV đủ 6 tháng; CBNV chưa đủ 6 tháng: không cần phiếu KPI, chỉ chọn giải phụ", async () => {
    const f = await buildFixture({ open: false });
    const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
    await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, siteId: f.site.id, tenureShort: true } });
    await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.emp.id } });
    await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const bks = await actorOf(f.viewer), rep = await actorOf(f.cht);
    expect((await awardTitles()).map((t) => [t.code, t.tenure])).toEqual([["XS", "FULL"], ["TOT", "FULL"], ["KHAC", "ALL"]]);
    // BKS thêm 1 giải chỉ cho nhân sự mới
    const saved = await saveAwardTitles(bks, { items: [...(await awardTitles()), { name: "Nhân sự mới triển vọng", tenure: "NEW" }] });
    const d1 = saved.find((t) => t.name === "Nhân sự mới triển vọng")!;
    expect(d1.tenure).toBe("NEW");

    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId: f.emp.id };
    const r = await toggleNomination(rep, { ...key, on: true });
    expect(r.sheetId).toBeNull(); // chưa đủ 6 tháng: không tạo phiếu KPI
    expect(await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } })).toBe(0);
    const m = (await nominationBoard(rep)).flatMap((x) => x.units).flatMap((u) => u.members).find((x) => x.userId === f.emp.id)!;
    expect(m.short).toBe(true);
    await expectCode(saveNomination(rep, r.id!, { award: "XS" }), "VALIDATION");
    await saveNomination(rep, r.id!, { award: d1.code, form: { reason: "Hòa nhập tốt" } });
    // Gửi BKS: không đòi phiếu KPI
    const nl = (await prisma.nomination.findUniqueOrThrow({ where: { id: r.id! }, include: { list: true } })).list;
    await withPdf("BTH_SITE", `${nl.periodId}:${nl.proposerId}`, nl.periodId);
    await submitNominationList(rep, (await prisma.nomination.findUniqueOrThrow({ where: { id: r.id! } })).listId);

    // CBNV đủ 6 tháng: không chọn được giải chỉ dành cho nhân sự mới
    await prisma.user.update({ where: { id: f.emp.id }, data: { tenureShort: false } });
    await prisma.nominationList.updateMany({ data: { status: "RETURNED" } });
    await saveNomination(rep, r.id!, { award: "KHAC", awardOther: "Khác" });
    await expectCode(saveNomination(rep, r.id!, { award: d1.code }), "VALIDATION");
  });
});
