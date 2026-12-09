import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { cleanSimulation, simStatus, startSimulation } from "@/server/services/simulation";
import { dashboard } from "@/server/services/dashboard";
import { exportResults } from "@/server/services/reports";
import { loadActor } from "@/lib/auth";
import { actorOf, buildFixture, expectCode } from "./helpers";

const waitDone = async () => {
  for (let i = 0; i < 600; i++) {
    const s = await simStatus();
    if (s.state === "done" || s.state === "error") return s;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Mô phỏng quá lâu");
};

describe("Mô phỏng đợt xét", () => {
  it("chạy trọn đợt (đủ cấp bậc, trả bổ sung, KPI cụm, bình chọn, công bố); cách ly 2 chiều; xóa sạch", async () => {
    const f = await buildFixture(); // có 1 đợt THẬT đang mở
    const owner = { ...f.adminA, isOwner: true };
    await expectCode(startSimulation(await actorOf(f.tpA), { total: 80, password: "MoPhong@2026" }), "FORBIDDEN");
    await expectCode(startSimulation(owner, { total: 80, password: "yeu" }), "VALIDATION");
    const realUsers = await prisma.user.count();
    await startSimulation(owner, { total: 80, password: "MoPhong@2026" });
    const s = await waitDone();
    if (s.state === "error") throw new Error(s.error);
    expect(s.summary!["Tài khoản"]).toBe(80);
    const [used, of] = String(s.summary!["Cấp bậc có người"]).split("/");
    expect(used).toBe(of); // mọi cấp bậc đều có người
    expect(Number(s.summary!["Lượt trả bổ sung"])).toBeGreaterThan(0);
    const demo = await prisma.period.findUniqueOrThrow({ where: { id: s.periodId! } });
    expect(demo.status).toBe("PUBLISHED");
    expect(await prisma.siteKpiSheet.count({ where: { periodId: demo.id, status: { not: "FINALIZED" } } })).toBe(0);
    expect(await prisma.voteBallot.count({ where: { campaign: { periodId: demo.id } } })).toBeGreaterThan(0);
    // Đợt thật không lẫn người mô phỏng và ngược lại
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id, subjectUser: { isDemo: true } } })).toBe(0);
    expect(await prisma.evaluation.count({ where: { periodId: demo.id, kind: "INDIVIDUAL", subjectUser: { isDemo: false } } })).toBe(0);
    expect(s.accounts!.every((a) => a.loginId.startsWith("mp."))).toBe(true);

    // Người thật (không quản trị) không thấy đợt mô phỏng; tài khoản mô phỏng HĐQT chỉ thấy đợt mô phỏng
    const realView = await dashboard(await actorOf(f.gd));
    expect(realView.period?.id).toBe(f.period.id);
    const h = await prisma.user.findFirstOrThrow({ where: { isDemo: true, roles: { some: { role: "BOARD" } } }, include: { roles: true, scopes: true, adminGrants: true } });
    const demoBoard = (await loadActor(h.id, { id: "s", mfaVerified: false }, h))!;
    expect((await dashboard(demoBoard)).period?.id).toBe(demo.id);
    await expectCode(exportResults(demoBoard, { periodId: f.period.id }), "FORBIDDEN");
    // Đợt "minh họa" do quản trị tự đánh dấu (không mã MP-): người thật vẫn thấy, tài khoản mô phỏng không thấy
    await prisma.period.update({ where: { id: f.period.id }, data: { isDemo: true } });
    expect((await dashboard(await actorOf(f.gd))).period?.id).toBe(f.period.id);
    expect((await dashboard(demoBoard)).period?.id).toBe(demo.id);
    await expectCode(exportResults(demoBoard, { periodId: f.period.id }), "FORBIDDEN");
    // Mã MP- dành riêng cho mô phỏng
    const { createPeriod } = await import("@/server/services/periods");
    await expectCode(createPeriod(owner, { code: "MP-TAY", name: "Tự đặt", startDate: new Date("2026-01-01"), endDate: new Date("2026-12-31"), submitDeadline: new Date("2026-12-01"), individualVersionIds: [], audience: {}, gradingRules: [], awardRules: [], deptAggregation: { individualWeight: 0 }, isDemo: true }), "VALIDATION");

    await expectCode(startSimulation(owner, { total: 80, password: "MoPhong@2026" }), "VALIDATION"); // phải xóa trước
    const c = await cleanSimulation(owner);
    expect(c.users).toBe(80);
    expect(await prisma.user.count()).toBe(realUsers);
    for (const t of ["block", "department", "location", "site", "position", "grade"] as const)
      expect(await (prisma[t] as unknown as { count: (a: object) => Promise<number> }).count({ where: { isDemo: true } })).toBe(0);
    expect(await prisma.period.count({ where: { id: demo.id } })).toBe(0);
    expect(await prisma.evaluation.count({ where: { periodId: f.period.id } })).toBeGreaterThan(0); // dữ liệu thật còn nguyên
  }, 180_000);
});
