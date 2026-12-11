import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod, validatePeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles, suggestTitleNo } from "@/server/services/bch-kpi";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("KPI cá nhân theo chức danh — cấu hình đợt", () => {
  it("gắn chức vụ → chức danh theo tên; chỉ quản trị; đợt chỉ chọn mẫu, cảnh báo chức danh chưa gắn chức vụ", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } });
    const pCht = await prisma.position.create({ data: { code: "CHT", name: "Chỉ huy trưởng (hiện trường)" } });
    expect(suggestTitleNo(BCH_KPI_B4, "Chỉ huy trưởng (hiện trường)")).toBe(4);
    expect(suggestTitleNo(BCH_KPI_B4, "giam sat")).toBe(8);
    await expectCode(savePositionTitles(await actorOf(f.emp), [{ positionId: pCht.id, titleNo: 4 }]), "FORBIDDEN");
    await savePositionTitles(f.adminA, [{ positionId: pCht.id, titleNo: 4 }]);
    await expectCode(saveBchSetup(await actorOf(f.tpA), f.period.id, { templateId: tpl.id }), "FORBIDDEN");
    await expectCode(saveBchSetup(f.adminA, f.period.id, { templateId: "khong-co" }), "VALIDATION");
    await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id });
    const v = await validatePeriod(f.period.id);
    expect(v.ok).toBe(true);
    const w = v.issues.find((i) => i.message.startsWith("KPI chức danh:"))!;
    expect(w.severity).toBe("warning");
    expect(w.message).toContain(`${BCH_KPI_B4.titles.length - 1} chức danh chưa gắn chức vụ`);
  });

  it("mở đợt không tạo phiếu cá nhân (chỉ tạo khi đại diện đề xuất); bỏ phân công cũ còn sót; đã mở thì không đổi mẫu", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } });
    await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await prisma.bchKpiAssignment.create({ data: { periodId: f.period.id, userId: f.emp.id, titleNo: 4, assessorId: f.cht.id, reviewerId: "" } });
    await openPeriod(f.adminA, f.period.id);
    expect(await prisma.bchKpiSheet.count({ where: { periodId: f.period.id } })).toBe(0);
    expect(await prisma.bchKpiAssignment.count({ where: { periodId: f.period.id } })).toBe(0);
    await expectCode(saveBchSetup(f.adminA, f.period.id, { templateId: null }), "VALIDATION");
  });
});
