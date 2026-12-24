import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { nominationBoard, saveNomination, toggleNomination } from "@/server/services/nominations";
import { limitBoard } from "@/server/services/nomination-limits";
import { actorOf, buildFixture } from "./helpers";

describe("Cá nhân văn phòng: BTH + phiếu đề xuất, không phiếu tự luận", () => {
  it("đợt không chọn mẫu tự luận cá nhân vẫn hiện CBNV văn phòng được phân công; chọn vào BTH không tạo phiếu; có bảng giới hạn Phòng/Ban", async () => {
    const f = await buildFixture({ open: false });
    await prisma.period.update({ where: { id: f.period.id }, data: { essayIndividualTemplateId: null } });
    await openPeriod(f.adminA, f.period.id);
    const tpa = await actorOf(f.tpA);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    expect(u.members.map((m) => m.userId)).toContain(f.empVP.id);
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    const it = await prisma.nomination.findFirstOrThrow({ where: { userId: f.empVP.id } });
    expect([it.sheetId, await prisma.essaySheet.count({ where: { subjectId: f.empVP.id } })]).toEqual([null, 0]);
    await saveNomination(tpa, it.id, { award: "TOT", form: { reason: "Hoàn thành tốt hồ sơ thanh toán" } } as never);
    expect((await limitBoard(f.adminA, "BLOCK")).some((p) => p.periodId === f.period.id)).toBe(true);
  });
});

describe("Bảng duyệt BTH không hiện BTH do chính mình lập", () => {
  it("Lãnh đạo kiêm Cấp 1 không thấy BTH của mình ở bảng duyệt; Lãnh đạo khác vẫn thấy", async () => {
    const { nominationReviewBoard } = await import("@/server/services/nominations");
    const f = await buildFixture({ open: true });
    await prisma.userRole.create({ data: { userId: f.tpA.id, role: "FINALIZER" } });
    const tpa = await actorOf(f.tpA);
    const u = (await nominationBoard(tpa)).find((x) => x.period.id === f.period.id)!.units.find((x) => x.type === "BLOCK")!;
    await toggleNomination(tpa, { periodId: f.period.id, unitType: "BLOCK", unitId: u.id, userId: f.empVP.id, on: true });
    expect((await nominationReviewBoard(tpa, "BLOCK")).length).toBe(0);
    expect((await nominationReviewBoard(await actorOf(f.gd), "BLOCK")).length).toBe(1);
  });
});
