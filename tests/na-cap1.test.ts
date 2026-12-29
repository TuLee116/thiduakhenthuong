/** N/A chỉ BKS / Lãnh đạo ghi; Cấp 1 nhập đủ mọi tiêu chí (KPI cá nhân BCH + KPI cụm) */
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { forwardBch, returnBch, saveBchSheet, submitBch } from "@/server/services/bch-kpi-sheets";
import { proposeBch } from "@/server/services/proposals";
import type { BchTitle } from "@/server/kpi/bch-kpi";
import { actorOf, buildFixture, expectCode } from "./helpers";

async function setup(code: "B4" | "B5") {
  const f = await buildFixture({ open: false });
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code } });
  const t = (tpl.config as unknown as { titles: BchTitle[] }).titles.find((x) => x.criteria.some((c) => c.allowNa) && !x.projects)
    ?? (tpl.config as unknown as { titles: BchTitle[] }).titles.find((x) => x.criteria.some((c) => c.allowNa))!;
  const pos = await prisma.position.create({ data: { code: "PX", name: "Chức vụ X" } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: t.no }]);
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id } });
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
  await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.emp.id } });
  await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id });
  await openPeriod(f.adminA, f.period.id);
  const rep = await actorOf(f.cht), bks = await actorOf(f.viewer);
  const { id } = await proposeBch(rep, f.period.id, f.emp.id);
  const na = String(t.criteria.find((c) => c.allowNa)!.no);
  const full = { values: Object.fromEntries(t.criteria.map((c) => [String(c.no), c.method === "PASS" || c.method === "DAT" ? "Đạt" : 0])) as Record<string, unknown>, notes: {}, projects: t.projects ? 1 : null, plans: Object.fromEntries(t.criteria.filter((c) => c.method === "KH").map((c) => [String(c.no), 1])) };
  const ver = async () => (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version;
  const val = async (stage: number) => ((await prisma.bchKpiEntry.findUniqueOrThrow({ where: { sheetId_stage: { sheetId: id, stage } } })).input as { values: Record<string, unknown> }).values[na];
  return { rep, bks, id, na, full, ver, val };
}

describe.each(["B4", "B5"] as const)("KPI cá nhân BCH – mẫu %s", (code) => {
  it("Cấp 1 ghi N/A bị bỏ, phải nhập mới gửi được; BKS ghi N/A được, giữ lại khi Cấp 1 gửi lại, chuyển sang Lãnh đạo", async () => {
    const { rep, bks, id, na, full, ver, val } = await setup(code);
    await saveBchSheet(rep, id, await ver(), { ...full, values: { ...full.values, [na]: "N/A" } });
    expect(await val(0)).toBeNull();
    await expectCode(submitBch(rep, id, await ver()), "VALIDATION");
    // phiếu nháp cũ (trước quy tắc) còn N/A trong CSDL → cũng phải nhập
    await prisma.bchKpiEntry.update({ where: { sheetId_stage: { sheetId: id, stage: 0 } }, data: { input: { ...full, values: { ...full.values, [na]: "N/A" } } as object } });
    await expectCode(submitBch(rep, id, await ver()), "VALIDATION");
    await saveBchSheet(rep, id, await ver(), full);
    await submitBch(rep, id, await ver());
    expect(await val(1)).toBe(full.values[na]);
    await saveBchSheet(bks, id, await ver(), { ...full, values: { ...full.values, [na]: "N/A" }, bksNotes: { [na]: "Không phát sinh" } });
    expect(await val(1)).toBe("N/A");
    await returnBch(bks, id, await ver(), "Bổ sung mục khác");
    await submitBch(rep, id, await ver());
    expect([await val(0), await val(1)]).toEqual([full.values[na], "N/A"]);
    await forwardBch(bks, id, await ver());
    expect(await val(2)).toBe("N/A");
  });
});
