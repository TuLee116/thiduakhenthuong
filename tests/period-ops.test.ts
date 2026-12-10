import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { saveScores, submit, getEvaluationView, NOT_SUBMITTED } from "@/server/services/evaluations";
import { adminFinalizePeriod, pausePeriod, publishPeriod, resumePeriod } from "@/server/services/periods";
import { actorOf, buildFixture, expectCode } from "./helpers";

const items = (id: string, dh: [number, number], cl: number) =>
  prisma.evaluationItem.findMany({ where: { evaluationId: id }, include: { criterion: true } }).then((its) =>
    its.map((i) => ({ criterionId: i.criterionId, input: i.criterion.code === "DH" ? { numerator: dh[0], denominator: dh[1] } : { value: cl } })));

describe("Quản trị vận hành đợt: tạm dừng / tiếp tục / chốt đợt", () => {
  it("tạm dừng chặn mọi thao tác (vẫn xem được), tiếp tục thì làm lại được; bắt buộc lý do", async () => {
    const f = await buildFixture();
    const me = await actorOf(f.emp);
    const ev = await f.evalOf(f.emp);
    await expectCode(pausePeriod(f.adminA, f.period.id, ""), "VALIDATION");
    await pausePeriod(f.adminA, f.period.id, "Rà soát tiêu chí");
    const v = await getEvaluationView(me, ev.id);
    expect(v.access.canView).toBe(true);
    expect(v.access.editStage).toBeNull();
    await expectCode(saveScores(me, ev.id, ev.version, 0, await items(ev.id, [18, 20], 70)), "FORBIDDEN");
    await expectCode(pausePeriod(f.adminA, f.period.id, "lần 2"), "VALIDATION"); // đã tạm dừng
    await resumePeriod(f.adminA, f.period.id);
    const s = await saveScores(me, ev.id, ev.version, 0, await items(ev.id, [18, 20], 70));
    expect(s.version).toBeGreaterThan(ev.version);
    expect(await prisma.auditLog.count({ where: { action: { in: ["period.paused", "period.resumed"] } } })).toBe(2);
  });

  it("chốt đợt: hồ sơ đã gửi chốt theo điểm cấp gần nhất, chưa gửi ghi 'Không nộp hồ sơ'; công bố được ngay", async () => {
    const f = await buildFixture();
    const me = await actorOf(f.emp);
    const ev = await f.evalOf(f.emp);
    const s = await saveScores(me, ev.id, ev.version, 0, await items(ev.id, [18, 20], 70));
    await submit(me, ev.id, s.version);
    await expectCode(adminFinalizePeriod(f.adminA, f.period.id, ""), "VALIDATION");
    await expectCode(adminFinalizePeriod(await actorOf(f.emp), f.period.id, "x"), "FORBIDDEN");
    const r = await adminFinalizePeriod(f.adminA, f.period.id, "Hết hạn, BLĐ yêu cầu chốt");
    expect(r.scored).toBeGreaterThanOrEqual(1);
    expect(r.notSubmitted).toBeGreaterThanOrEqual(1);
    const p = await prisma.period.findUniqueOrThrow({ where: { id: f.period.id } });
    expect(p.status).toBe("CLOSED");
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id, status: { not: "FINALIZED" } } })).toBe(0);
    const done = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } });
    expect(done.finalPercent).not.toBeNull();
    expect(done.classification).not.toBe(NOT_SUBMITTED);
    const draft = await prisma.evaluation.findFirstOrThrow({ where: { periodId: f.period.id, kind: "INDIVIDUAL", id: { not: ev.id }, finalPercent: null } });
    expect(draft.classification).toBe(NOT_SUBMITTED);
    expect(await prisma.auditLog.count({ where: { action: "evaluation.admin_finalized", reason: "Hết hạn, BLĐ yêu cầu chốt" } })).toBeGreaterThanOrEqual(2);
    await publishPeriod(f.adminA, f.period.id);
    expect((await prisma.period.findUniqueOrThrow({ where: { id: f.period.id } })).status).toBe("PUBLISHED");
  });
});
