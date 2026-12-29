/** KPI cá nhân BCH B5 v02 — đối chiếu máy tính điểm với file "KPI_ca_nhan_BCH_B5_v02_du_lieu_gia_dinh" (33 chức danh × Cấp 1 / Cấp 2) */
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { bchConfigSchema, computeBch, type BchInput } from "@/server/kpi/bch-kpi";
import { BCH_KPI_B5 } from "@/server/kpi/bch-kpi-b5";

type St = { values: Record<string, string | number | null>; subs: Record<string, number | null>; plans: Record<string, number | null>; projects: number | null; exp: { groups: (number | string)[]; total: number; items: Record<string, number | string> } };
const FX: { no: number; stages: St[] }[] = JSON.parse(readFileSync(join(__dirname, "fixtures/kpi-bch-b5.json"), "utf8"));
const cfg = bchConfigSchema.parse(BCH_KPI_B5);
const na = (x: unknown) => (x === "Không áp dụng" || x === "N/A" ? "NA" : x);

describe("KPI cá nhân BCH B5 v02 — khớp file dữ liệu chạy thử", () => {
  it("33 chức danh; tổng trọng số mỗi chức danh = 100", () => {
    expect(cfg.titles.length).toBe(33);
    for (const t of cfg.titles) expect([t.no, t.criteria.reduce((a, c) => a + c.weight, 0)]).toEqual([t.no, 100]);
  });
  for (const t of FX) for (const [k, st] of t.stages.entries()) {
    it(`Chức danh ${t.no} · cột ${["Cấp 1", "Cấp 2"][k]}`, () => {
      const title = cfg.titles.find((x) => x.no === t.no)!;
      const inp: BchInput = { values: st.values, notes: {}, subs: st.subs, plans: st.plans, projects: st.projects };
      const r = computeBch(cfg, title, inp);
      for (const [no, v] of Object.entries(st.exp.items)) expect([no, r.items[no]]).toEqual([no, na(v)]);
      expect(title.groups.map((g) => r.groups[g.code])).toEqual(st.exp.groups.map(na));
      expect(r.total).toBe(st.exp.total);
    });
  }
});

import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { proposeBch } from "@/server/services/proposals";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { forwardBch, finalizeBch, getBchView, saveBchSheet, submitBch } from "@/server/services/bch-kpi-sheets";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Phiếu KPI cá nhân B5 — luồng Cấp 1 → Cấp 2 → Cấp 3 giữ nguyên", () => {
  it("mẫu B5: phiếu chụp cách tính B5; tiêu chí KH cần kế hoạch; điểm khớp file; không xếp loại theo điểm (đúng file)", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B5" } });
    const pos = await prisma.position.create({ data: { code: "GDDH", name: "Giám đốc điều hành" } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id } });
    await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 1 }]);
    await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id, evaluatorId: { not: f.cht.id } } });
    await openPeriod(f.adminA, f.period.id);
    const l1 = await actorOf(f.cht);
    const { id } = await proposeBch(l1, f.period.id, f.emp.id);
    const sheet = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } });
    expect((sheet.config as { formula?: string }).formula).toBe("B5");
    const st = FX.find((x) => x.no === 1)!.stages;
    const inp = (k: number, plans = st[k].plans) => ({ values: st[k].values, notes: Object.fromEntries(Object.keys(st[k].values).map((n) => [n, "Có văn bản"])), subs: st[k].subs, plans, projects: st[k].projects });
    // Cấp 1 không ghi N/A: tiêu chí N/A của file mẫu → nhập kết quả
    const own = (plans?: (typeof st)[number]["plans"]) => { const x = inp(0, plans); return { ...x, values: Object.fromEntries(Object.entries(x.values).map(([n, y]) => [n, y === "N/A" ? (["PASS", "DAT"].includes(BCH_KPI_B5.titles.find((t) => t.no === 1)!.criteria.find((c) => String(c.no) === n)!.method) ? "Đạt" : 0) : y])) }; };
    let v = (await saveBchSheet(l1, sheet.id, sheet.version, own({}))).version;
    await expectCode(submitBch(l1, sheet.id, v), "VALIDATION"); // thiếu kế hoạch tiêu chí KH
    v = (await saveBchSheet(l1, sheet.id, v, own())).version;
    await submitBch(l1, sheet.id, v);
    const bks = await actorOf(f.viewer);
    let view = await getBchView(bks, sheet.id);
    expect(typeof view.stages[0].result?.total).toBe("number"); // điểm khớp file mẫu (có N/A): xem các bài tính điểm ở trên
    v = (await saveBchSheet(bks, sheet.id, view.version, inp(1))).version;
    await forwardBch(bks, sheet.id, v);
    const lead = await actorOf(f.fin);
    view = await getBchView(lead, sheet.id);
    await finalizeBch(lead, sheet.id, view.version);
    view = await getBchView(lead, sheet.id);
    expect([view.status, (view.stages[2]?.result ?? view.stages[1].result)?.a]).toEqual(["FINALIZED", st[1].exp.total]);
    expect(view.award).toMatchObject({ eligible: false, pending: true }); // file B5 không có thang xếp loại: xét qua BTH đề xuất
  });
});

describe("B5 – DT–CP: ≤ 100% đủ điểm, > 100% trừ điểm", () => {
  it("0% và 95% → đủ điểm; 103% → giảm; 110% → 0", async () => {
    const { scoreBchB5 } = await import("@/server/kpi/bch-kpi");
    const c = BCH_KPI_B5.titles.flatMap((t) => t.criteria).find((x) => x.method === "DTCP")!;
    expect(scoreBchB5(c, 0)).toBe(c.weight);
    expect(scoreBchB5(c, 0.95)).toBe(c.weight);
    expect(scoreBchB5(c, 1)).toBe(c.weight);
    expect(scoreBchB5(c, 1.03)).toBeCloseTo(c.weight * 0.7, 2);
    expect(scoreBchB5(c, 1.1)).toBe(0);
  });
});

describe("B5 – ghi chú: ví dụ theo đúng tiêu chí", () => {
  it("DT–CP 10 điểm: 103% → 7; LOI định mức theo số dự án", async () => {
    const { b5Hint } = await import("@/server/kpi/bch-kpi");
    const all = BCH_KPI_B5.titles.flatMap((t) => t.criteria);
    const d = all.find((x) => x.method === "DTCP" && x.weight === 10)!;
    expect(b5Hint(d, null)).toContain("Điểm tối đa 10: đến 100% → 10; 103% → 7; 105% → 5; từ 110% → 0 điểm.");
    expect(b5Hint(d, null)).not.toContain("tối đa 15");
    const l = all.find((x) => x.method === "LOI" && x.normPerProject === 2 && x.weight === 10)!;
    expect(b5Hint(l, 3)).toContain("Định mức 6 lần (2 lần/dự án × 3 dự án), điểm tối đa 10");
    for (const c of all) expect(b5Hint(c, 2)).toMatch(/Ví dụ:/);
  });
});
