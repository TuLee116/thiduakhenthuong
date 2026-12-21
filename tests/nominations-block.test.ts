import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { nominationBoard, saveNomination, submitNominationList, toggleNomination } from "@/server/services/nominations";
import { actorOf, buildFixture } from "./helpers";

describe("Đề xuất khen thưởng Cá nhân Khối Phòng/Ban: chỉ phiếu đề xuất, không có phiếu KPI / tự luận", () => {
  it("chọn CBNV văn phòng → không tạo phiếu chấm; điền phiếu đề xuất là gửi BKS được", async () => {
    const f = await buildFixture(); // đợt đang mở, có mẫu tự luận cá nhân
    const rep = await actorOf(f.tpB); // TPB chấm EMPB (văn phòng, Phòng QL – Khối TC)
    const u = (await nominationBoard(rep)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    const r = await toggleNomination(rep, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empB.id, on: true });
    expect(r.sheetId).toBeNull();
    expect(await prisma.essaySheet.count({ where: { subjectType: "USER", subjectId: f.empB.id } })).toBe(0);
    await saveNomination(rep, r.id!, { award: "TOT", priority: 1, form: { reason: "Hoàn thành tốt", achievements: [{ content: "Quy trình mới", result: "Rút ngắn 2 ngày", evidence: "QĐ số 5" }], conditions: [true, true, true, true] } });
    const l = await prisma.nominationList.findFirstOrThrow({ where: { proposerId: f.tpB.id, unitType: "BLOCK" } });
    await submitNominationList(rep, l.id);
    expect((await prisma.nominationList.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("SUBMITTED");
  });
});
