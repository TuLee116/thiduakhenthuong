import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { saveScores, submit } from "@/server/services/evaluations";
import { savePolicy } from "@/server/services/access";
import { exportFollowUp, followUp } from "@/server/services/followup";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture(); });
const items = (id: string) =>
  prisma.evaluationItem.findMany({ where: { evaluationId: id }, include: { criterion: true } }).then((its) =>
    its.map((i) => ({ criterionId: i.criterionId, input: i.criterion.code === "DH" ? { numerator: 18, denominator: 20 } : { value: 70 } })));

describe("Đôn đốc", () => {
  it("Chưa nộp, tồn đọng theo người duyệt (đếm ngày chờ), xuất Excel; chỉ người có quyền Màn hình tổng", async () => {
    await expectCode(followUp(await actorOf(f.emp)), "FORBIDDEN");
    await savePolicy(f.adminA, "BKS", { gradeIds: [f.grade.id], positionIds: [] });
    const viewer = await actorOf(f.gd);

    const before = await followUp(viewer);
    if (!before.period) throw new Error("thiếu đợt");
    const total = await prisma.evaluation.count({ where: { periodId: f.period.id, kind: "INDIVIDUAL" } });
    expect(before.totals.notSubmitted).toBe(total);

    // EMP nộp hồ sơ cách đây 5 ngày → rời danh sách chưa nộp, BCH (cấp 1) đang giữ, chờ 5 ngày
    const ev = await f.evalOf(f.emp);
    const me = await actorOf(f.emp);
    const v = (await saveScores(me, ev.id, ev.version, 0, await items(ev.id))).version;
    await submit(me, ev.id, v);
    await prisma.evaluation.update({ where: { id: ev.id }, data: { submittedAt: new Date(Date.now() - 5 * 86_400_000) } });

    const d = await followUp(viewer, f.period.id);
    if (!d.period) throw new Error("thiếu đợt");
    expect(d.totals.notSubmitted).toBe(total - 1);
    expect(d.notSubmitted.some((x) => x.id === ev.id)).toBe(false);
    const step = await prisma.evaluationStep.findFirstOrThrow({ where: { evaluationId: ev.id, status: "PENDING" } });
    const row = d.backlog.find((x) => x.approverId === step.approverId)!;
    expect(row.review).toBeGreaterThanOrEqual(1);
    expect(row.oldestDays).toBe(5);

    const { buffer } = await exportFollowUp(viewer, f.period.id);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["1. Chưa nộp hồ sơ", "2. Tồn đọng duyệt-chốt", "3. KPI cụm chưa chốt"]);
    expect(wb.worksheets[0].rowCount - 1).toBe(total - 1);
  });
});
