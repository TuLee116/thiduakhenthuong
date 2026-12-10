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
