import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deletePeriod } from "@/server/services/periods";
import { proposeEssay, saveEssaySheet } from "@/server/services/essay";
import { bulkAccounts } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Xoá đợt xét", () => {
  it("xoá được đợt đang cấu hình, ghi nhật ký; mẫu phiếu vẫn giữ", async () => {
    const f = await buildFixture({ open: false });
    await deletePeriod(f.adminA, f.period.id);
    expect(await prisma.period.findUnique({ where: { id: f.period.id } })).toBeNull();
    expect(await prisma.essayTemplate.count()).toBe(2);
    expect(await prisma.auditLog.count({ where: { action: "period.deleted", entityId: f.period.id } })).toBe(1);
  });

  it("đợt đã mở/công bố: quản trị xoá vĩnh viễn khi gõ đúng mã + lý do; xoá sạch phiếu; tài khoản liên quan xoá được sau đó", async () => {
    const f = await buildFixture();
    const rep = await actorOf(f.tpA);
    await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id, evaluatorId: { not: f.tpA.id } } }); // EMP: 1 người chấm (TPA) → 1 phiếu
    const { id } = await proposeEssay(rep, f.period.id, "USER", f.emp.id);
    await saveEssaySheet(rep, id, (await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).version, { answers: { 1: { text: "Tốt", score: 50 } } });
    await expectCode(deletePeriod(f.adminA, f.period.id), "VALIDATION"); // thiếu mã xác nhận
    await expectCode(deletePeriod(f.adminA, f.period.id, { confirmCode: "SAI", reason: "x" }), "VALIDATION");
    await expectCode(deletePeriod(f.adminA, f.period.id, { confirmCode: f.period.code }), "VALIDATION"); // thiếu lý do
    await expectCode(deletePeriod(rep, f.period.id, { confirmCode: f.period.code, reason: "x" }), "FORBIDDEN");
    const r = await deletePeriod(f.adminA, f.period.id, { confirmCode: f.period.code.toLowerCase(), reason: "Đợt thử nghiệm" });
    expect(r.essaySheets).toBe(1);
    expect(await prisma.period.count({ where: { id: f.period.id } })).toBe(0);
    expect(await prisma.essaySheet.count()).toBe(0);
    expect(await prisma.essayEntry.count()).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "period.deleted_permanently", reason: "Đợt thử nghiệm" } })).toBe(1);
    const d = await bulkAccounts(f.adminA, { action: "delete", ids: [f.emp.id], reason: "Tài khoản thử" });
    expect(d.done).toBe(1);
  });
});
