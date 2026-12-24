import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { toggleNomination } from "@/server/services/nominations";
import { purgeBchSheets } from "@/server/services/proposals";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("BKS / quản trị xoá phiếu KPI cá nhân để đề xuất lại", () => {
  it("xoá mọi phần + dòng BTH, lưu nhật ký; Cấp 1 không xoá được; chọn lại được ngay", async () => {
    const f = await buildFixture({ open: false });
    const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng" } });
    await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, siteId: f.site.id } });
    await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.emp.id } });
    await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
    await openPeriod(f.adminA, f.period.id);
    const rep = await actorOf(f.cht), bks = await actorOf(f.viewer);
    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId: f.emp.id };
    await toggleNomination(rep, { ...key, on: true });
    expect(await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } })).toBe(1);

    await expectCode(purgeBchSheets(rep, f.period.id, [f.emp.id], "thử"), "FORBIDDEN");
    await expectCode(purgeBchSheets(bks, f.period.id, [f.emp.id], "  "), "VALIDATION");
    const r = await purgeBchSheets(bks, f.period.id, [f.emp.id], "Phiếu kẹt — làm lại");
    expect(r).toEqual({ users: 1, sheets: 1, nominations: 1 });
    expect([await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } }), await prisma.nomination.count({ where: { userId: f.emp.id } })]).toEqual([0, 0]);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "proposal.bch_purged" } });
    expect([log.reason, (log.before as { userId: string }).userId]).toEqual(["Phiếu kẹt — làm lại", f.emp.id]);
    await expectCode(purgeBchSheets(bks, f.period.id, [f.emp.id], "lần 2"), "NOT_FOUND");

    // Cấp 1 chọn lại được ngay
    await toggleNomination(rep, { ...key, on: true });
    expect(await prisma.bchKpiSheet.count({ where: { userId: f.emp.id } })).toBe(1);
    // Quản trị đợt cũng xoá được
    await purgeBchSheets(f.adminA, f.period.id, [f.emp.id], "quản trị");
  });
});
