import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getEssayView, proposeEssay, saveEssaySheet, submitEssay } from "@/server/services/essay";
import { adminFinalizePeriod, pausePeriod, publishPeriod, resumePeriod } from "@/server/services/periods";
import { actorOf, buildFixture, expectCode } from "./helpers";

const ver = async (id: string) => (await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).version;
const ans = { answers: { 1: { text: "Tốt", score: 50 }, 2: { score: 30 } } };

describe("Quản trị vận hành đợt: tạm dừng / tiếp tục / chốt đợt", () => {
  it("tạm dừng chặn mọi thao tác (vẫn xem được), tiếp tục thì làm lại được; bắt buộc lý do", async () => {
    const f = await buildFixture();
    const rep = await actorOf(f.tpA);
    const { id } = await proposeEssay(rep, f.period.id, "USER", f.empVP.id);
    await expectCode(pausePeriod(f.adminA, f.period.id, ""), "VALIDATION");
    await pausePeriod(f.adminA, f.period.id, "Rà soát mẫu phiếu");
    const v = await getEssayView(rep, id);
    expect(v.access.edit).toBe(false);
    await expectCode(saveEssaySheet(rep, id, await ver(id), ans), "FORBIDDEN");
    await expectCode(proposeEssay(rep, f.period.id, "USER", f.emp.id), "VALIDATION"); // tạm dừng: không đề xuất
    await expectCode(pausePeriod(f.adminA, f.period.id, "lần 2"), "VALIDATION"); // đã tạm dừng
    await resumePeriod(f.adminA, f.period.id);
    await saveEssaySheet(rep, id, await ver(id), ans);
    expect(await prisma.auditLog.count({ where: { action: { in: ["period.paused", "period.resumed"] } } })).toBe(2);
  });

  it("chốt đợt: mọi phiếu chưa chốt chốt theo số liệu mới nhất, có lý do; công bố được ngay", async () => {
    const f = await buildFixture();
    const rep = await actorOf(f.tpA);
    const { id: a } = await proposeEssay(rep, f.period.id, "USER", f.empVP.id);
    await saveEssaySheet(rep, a, await ver(a), ans);
    await submitEssay(rep, a, await ver(a));
    await proposeEssay(rep, f.period.id, "BLOCK", f.block.id); // còn nháp
    await expectCode(adminFinalizePeriod(f.adminA, f.period.id, ""), "VALIDATION");
    await expectCode(adminFinalizePeriod(rep, f.period.id, "x"), "FORBIDDEN");
    const r = await adminFinalizePeriod(f.adminA, f.period.id, "Hết hạn, BLĐ yêu cầu chốt");
    expect(r).toEqual({ nominationLists: 0, siteKpi: 0, bchKpi: 0, essay: 2, blockKpi: 0 });
    expect((await prisma.period.findUniqueOrThrow({ where: { id: f.period.id } })).status).toBe("CLOSED");
    expect(await prisma.essaySheet.count({ where: { periodId: f.period.id, status: { not: "FINALIZED" } } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "period.admin_finalized", reason: "Hết hạn, BLĐ yêu cầu chốt" } })).toBe(1);
    await publishPeriod(f.adminA, f.period.id);
    expect((await prisma.period.findUniqueOrThrow({ where: { id: f.period.id } })).status).toBe("PUBLISHED");
  });
});
