import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { classificationBreakdown, results } from "@/server/services/reports";
import { actorOf, buildFixture } from "./helpers";

describe("Báo cáo: phân loại theo phòng ban / cụm và lọc theo xếp loại", () => {
  it("đếm hồ sơ đã chốt theo xếp loại, ô dẫn tới đúng danh sách; người không có phạm vi không thấy", async () => {
    const f = await buildFixture();
    const evs = await prisma.evaluation.findMany({ where: { periodId: f.period.id, kind: "INDIVIDUAL" }, orderBy: { createdAt: "asc" } });
    const labels = ["Tốt", "Tốt", "Khá"];
    for (const [i, e] of evs.slice(0, 3).entries()) await prisma.evaluation.update({ where: { id: e.id }, data: { status: "FINALIZED", classification: labels[i], finalPercent: 80 } });

    const byDept = (await classificationBreakdown(f.adminA, { periodId: f.period.id }, "department"))!;
    expect(byDept.total).toBe(3);
    expect(byDept.totals).toEqual({ Tốt: 2, Khá: 1 });
    expect(byDept.labels.indexOf("Tốt")).toBeLessThan(byDept.labels.indexOf("Khá")); // theo thứ tự ngưỡng xếp loại

    const one = byDept.rows.find((r) => r.counts["Tốt"])!;
    const list = await results(f.adminA, { periodId: f.period.id, departmentId: one.id, kind: "INDIVIDUAL", status: "FINALIZED", classification: "Tốt" });
    expect(list.total).toBe(one.counts["Tốt"]);
    expect(list.rows.every((r) => r.classification === "Tốt" && r.canOpen)).toBe(true);

    const bySite = (await classificationBreakdown(f.adminA, { periodId: f.period.id }, "site"))!;
    expect(bySite.rows.every((r) => r.name.length > 0)).toBe(true);
    expect(await classificationBreakdown(await actorOf(f.emp), { periodId: f.period.id }, "department")).toBeNull();
  });
});

describe("Phạm vi xem theo đơn vị", () => {
  it("TP chỉ thấy đơn vị mình; vị trí đánh giá cao nhất (chính sách Xem toàn công ty) thấy toàn bộ, chỉ xem", async () => {
    const f = await buildFixture();
    const { savePolicy } = await import("@/server/services/access");
    const { reportUnits } = await import("@/server/services/reports");
    const total = await prisma.evaluation.count({ where: { periodId: f.period.id } });
    // TP phòng B ngoài tuyến: không thấy gì, danh sách lọc không lộ đơn vị khác
    const tpB0 = await actorOf(f.tpB);
    expect((await results(tpB0, { periodId: f.period.id })).total).toBe(0);
    expect(await reportUnits(tpB0, f.period.id)).toEqual({ blocks: [], departments: [], locations: [], sites: [] });
    // TP phòng A: chỉ phòng / tuyến của mình
    const unitsA = await reportUnits(await actorOf(f.tpA), f.period.id);
    expect(unitsA.departments.every((d) => d === f.dA.id)).toBe(true);
    // Gán chức vụ của TP B vào "Xem toàn công ty"
    const tpBUser = await prisma.user.findUniqueOrThrow({ where: { id: f.tpB.id } });
    await savePolicy(f.adminA, "TOAN_CONG_TY", { gradeIds: [], positionIds: [tpBUser.positionId] });
    const tpB = await actorOf(tpBUser);
    expect(tpB.seesAllResults).toBe(true);
    const all = await results(tpB, { periodId: f.period.id });
    expect(all.total).toBe(total);
    expect(all.rows.every((r) => r.canOpen)).toBe(true);
    const { getEvaluationView } = await import("@/server/services/evaluations");
    const v = await getEvaluationView(tpB, (await f.evalOf(f.empVP)).id);
    expect(v.access.editStage).toBeNull();
  });
});
