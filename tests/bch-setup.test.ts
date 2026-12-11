import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, validatePeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles, suggestBchAssignments, suggestTitleNo } from "@/server/services/bch-kpi";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import { actorOf, buildFixture, expectCode } from "./helpers";

async function setup() {
  const f = await buildFixture({ open: false });
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } });
  const pCht = await prisma.position.create({ data: { code: "CHT", name: "Chỉ huy trưởng (hiện trường)" } });
  const pGs = await prisma.position.create({ data: { code: "GS", name: "Giám sát" } });
  await prisma.user.update({ where: { id: f.cht.id }, data: { positionId: pCht.id, departmentId: f.dA.id } });
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pGs.id } }); // EMP ở Công trình A, cùng cụm với CHT
  return { f, tpl, pCht, pGs };
}

describe("KPI cá nhân BCH — cấu hình đợt", () => {
  it("ánh xạ chức vụ → chức danh theo tên; gợi ý người đánh giá cấp 1 theo quy chế (cùng cụm)", async () => {
    const { f, tpl, pCht, pGs } = await setup();
    expect(suggestTitleNo(BCH_KPI_B4, "Chỉ huy trưởng (hiện trường)")).toBe(4);
    expect(suggestTitleNo(BCH_KPI_B4, "giam sat")).toBe(8);
    await expectCode(savePositionTitles(await actorOf(f.emp), [{ positionId: pGs.id, titleNo: 8 }]), "FORBIDDEN");
    await savePositionTitles(f.adminA, [{ positionId: pCht.id, titleNo: 4 }, { positionId: pGs.id, titleNo: 8 }]);
    const { rows } = await suggestBchAssignments(f.adminA, f.period.id, { templateId: tpl.id, reviewerId: f.viewer.id });
    const gs = rows.find((r) => r.userId === f.emp.id)!;
    expect(gs).toMatchObject({ titleNo: 8, siteId: f.site.id, assessorId: f.cht.id, reviewerId: f.viewer.id }); // Giám sát ← Chỉ huy trưởng cùng cụm
    expect(rows.find((r) => r.userId === f.cht.id)!.assessorId).toBe(""); // CHT ← Quản lý dự án: chưa có → chọn tay
  });

  it("mở đợt: tạo phiếu KPI BCH (chụp cấu hình chức danh); người có phiếu KPI BCH không làm hồ sơ tự đánh giá thường", async () => {
    const { f, tpl, pCht, pGs } = await setup();
    await savePositionTitles(f.adminA, [{ positionId: pCht.id, titleNo: 4 }, { positionId: pGs.id, titleNo: 8 }]);
    const { rows } = await suggestBchAssignments(f.adminA, f.period.id, { templateId: tpl.id, reviewerId: f.viewer.id });
    const fixed = rows.map((r) => (r.assessorId ? r : { ...r, assessorId: f.tpA.id }));
    await expectCode(saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id, assignments: [...fixed, fixed[0]] }), "VALIDATION"); // trùng người
    await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id, assignments: fixed });
    const v = await validatePeriod(f.period.id);
    expect(v.issues.filter((i) => i.severity === "error" && i.message.includes("KPI chức danh"))).toEqual([]);
    const r = await openPeriod(f.adminA, f.period.id);
    expect(r.bchKpiSheets).toBe(2);
    const sheet = await prisma.bchKpiSheet.findFirstOrThrow({ where: { userId: f.emp.id } });
    expect((sheet.snapshot as { title: { name: string } }).title.name).toBe("Giám sát");
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id, subjectUserId: { in: [f.emp.id, f.cht.id] } } })).toBe(0);
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id, kind: "INDIVIDUAL" } })).toBeGreaterThan(0); // người khác vẫn có hồ sơ thường
  });
});
