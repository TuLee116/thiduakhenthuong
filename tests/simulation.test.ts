import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { cleanSimulation, simStatus, startSimulation } from "@/server/services/simulation";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { proposeEssay } from "@/server/services/essay";
import { loadActor } from "@/lib/auth";
import { actorOf, buildFixture, expectCode } from "./helpers";

const waitDone = async () => {
  for (let i = 0; i < 900; i++) {
    const s = await simStatus();
    if (s.state === "done" || s.state === "error") return s;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Mô phỏng quá lâu");
};

describe("Mô phỏng đợt xét (quy trình đại diện – 3 cấp)", () => {
  it("chạy trọn đợt (đề xuất, trả lại, BKS điều chỉnh, Lãnh đạo chốt, bình chọn, công bố); cách ly 2 chiều; xóa sạch", async () => {
    const f = await buildFixture(); // có 1 đợt THẬT đang mở
    await proposeEssay(await actorOf(f.tpA), f.period.id, "USER", f.empVP.id); // dữ liệu thật
    const owner = { ...f.adminA, isOwner: true };
    await expectCode(startSimulation(await actorOf(f.tpA), { total: 80, password: "MoPhong@2026" }), "FORBIDDEN");
    await expectCode(startSimulation(owner, { total: 80, password: "yeu" }), "VALIDATION");
    const realUsers = await prisma.user.count();
    await startSimulation(owner, { total: 80, password: "MoPhong@2026" });
    const s = await waitDone();
    if (s.state === "error") throw new Error(s.error);
    expect(Number(s.summary!["Tài khoản đánh giá"]) + Number(s.summary!["CBNV (danh sách)"])).toBe(80);
    expect(Number(s.summary!["Phiếu KPI chức danh (đề xuất)"])).toBeGreaterThan(0);
    expect(Number(s.summary!["Phiếu tự luận"])).toBeGreaterThan(0);
    // Kiêm nhiệm 2 cụm: mỗi phần do đại diện cụm đó chấm, đều đã chốt
    expect(Number(s.summary!["CBNV kiêm nhiệm 2 cụm"])).toBeGreaterThan(0);
    const multi = await prisma.bchKpiSheet.groupBy({ by: ["userId"], where: { periodId: s.periodId! }, _count: true, having: { userId: { _count: { gt: 1 } } } });
    expect(multi.length).toBeGreaterThan(0);
    const parts = await prisma.bchKpiSheet.findMany({ where: { periodId: s.periodId!, userId: multi[0].userId } });
    expect(new Set(parts.map((x) => x.assessorId)).size).toBe(parts.length);
    expect(parts.reduce((t, x) => t + Number(x.weight), 0)).toBeCloseTo(100, 1);
    const demo = await prisma.period.findUniqueOrThrow({ where: { id: s.periodId! } });
    expect(demo.status).toBe("PUBLISHED");
    const where = { periodId: demo.id, status: { not: "FINALIZED" as const } };
    expect([await prisma.siteKpiSheet.count({ where }), await prisma.bchKpiSheet.count({ where }), await prisma.essaySheet.count({ where })]).toEqual([0, 0, 0]);
    expect(await prisma.siteKpiSheet.count({ where: { periodId: demo.id } })).toBeGreaterThan(0);
    expect(await prisma.auditLog.count({ where: { action: { in: ["bch.returned", "essay.returned", "sitekpi.returned"] } } })).toBeGreaterThan(0);
    expect(await prisma.voteBallot.count({ where: { campaign: { periodId: demo.id } } })).toBeGreaterThan(0);
    // CBNV mô phỏng chỉ là danh sách (không đăng nhập)
    expect(await prisma.user.count({ where: { isDemo: true, evaluator: false, passwordHash: { not: null } } })).toBe(0);
    // Đợt thật không lẫn người mô phỏng và ngược lại
    expect(await prisma.essaySheet.count({ where: { periodId: f.period.id, assessorId: { in: (await prisma.user.findMany({ where: { isDemo: true }, select: { id: true } })).map((u) => u.id) } } })).toBe(0);
    expect(await prisma.bchKpiSheet.count({ where: { periodId: demo.id, userId: { in: (await prisma.user.findMany({ where: { isDemo: false }, select: { id: true } })).map((u) => u.id) } } })).toBe(0);
    expect(s.accounts!.every((a) => a.loginId.startsWith("mp."))).toBe(true);

    // Người thật không thấy đợt mô phỏng; HĐQT mô phỏng chỉ thấy đợt mô phỏng
    expect((await reportPeriods(await actorOf(f.gd))).map((p) => p.id)).toEqual([f.period.id]);
    const h = await prisma.user.findFirstOrThrow({ where: { isDemo: true, roles: { some: { role: "BOARD" } } }, include: { roles: true, adminGrants: true } });
    const demoBoard = (await loadActor(h.id, { id: "s", mfaVerified: false }, h))!;
    expect((await reportPeriods(demoBoard)).map((p) => p.id)).toEqual([demo.id]);
    const rep = await periodReport(demoBoard, demo.id);
    expect(rep.all).toBe(true);
    expect(rep.site!.rows.length).toBeGreaterThan(0);
    await expectCode(periodReport(demoBoard, f.period.id), "FORBIDDEN");
    // Đại diện cụm mô phỏng chỉ thấy cụm của mình
    const siteRep = await prisma.user.findFirstOrThrow({ where: { isDemo: true, code: "MP-CT01" }, include: { roles: true, adminGrants: true } });
    const r1 = await periodReport((await loadActor(siteRep.id, { id: "s2", mfaVerified: false }, siteRep))!, demo.id);
    expect(r1.all).toBe(false);
    expect(new Set(r1.site!.rows.map((r) => r.siteId)).size).toBe(1);
    // Mã MP- dành riêng cho mô phỏng
    const { createPeriod } = await import("@/server/services/periods");
    await expectCode(createPeriod(owner, { code: "MP-TAY", name: "Tự đặt", startDate: new Date("2026-01-01"), endDate: new Date("2026-12-31"), submitDeadline: new Date("2026-12-01"), isDemo: true }), "VALIDATION");

    await expectCode(startSimulation(owner, { total: 80, password: "MoPhong@2026" }), "VALIDATION"); // phải xóa trước
    const c = await cleanSimulation(owner);
    expect(c.users).toBe(80);
    expect(await prisma.user.count()).toBe(realUsers);
    for (const t of ["block", "department", "location", "site", "position", "grade"] as const)
      expect(await (prisma[t] as unknown as { count: (a: object) => Promise<number> }).count({ where: { isDemo: true } })).toBe(0);
    expect(await prisma.period.count({ where: { id: demo.id } })).toBe(0);
    expect(await prisma.essayTemplate.count({ where: { code: { startsWith: "MP-" } } })).toBe(0);
    expect(await prisma.essaySheet.count({ where: { periodId: f.period.id } })).toBe(1); // dữ liệu thật còn nguyên
    expect(await prisma.unitRep.count()).toBe(2);
  }, 240_000);
});
