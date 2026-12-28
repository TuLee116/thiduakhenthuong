/** KPI Cụm V18 — đối chiếu máy tính điểm với file "KPI_15_cum_CT_BCH_V18_du_lieu_gia_dinh" (kết quả do Excel/LibreOffice tính) */
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { computeStage, siteKpiConfigSchema, type SiteKpiInput } from "@/server/kpi/site-kpi";
import { SITE_KPI_V18, SITE_KPI_V20_FILE as SITE_KPI_V20, SITE_KPI_V20 as SITE_KPI_V20_NEW } from "@/server/kpi/site-kpi-v18";

type Exp = { tc1raw: number | string; tc2raw: number; tc3sum: number; k: number; tc3: number; tc1w: number | string; tc2w: number; tc3w: number; total: number; result: string; items: Record<string, number | string>; groups: Record<string, number | string> };
type Fx = { code: string; input: Omit<SiteKpiInput, "values" | "iv1a" | "slCum">; stages: { values: Record<string, number | "NA" | null>; iv1a: number | null; onTime: "Có" | "Không" | null; exp: Exp }[] };
const FX: Fx[] = JSON.parse(readFileSync(join(__dirname, "fixtures/site-kpi-v18.json"), "utf8"));
const FX20: Fx[] = JSON.parse(readFileSync(join(__dirname, "fixtures/site-kpi-v20.json"), "utf8"));
/** File "KPI_15_cum_CT_BCH_V21_du_lieu_gia_dinh": Tiêu chí 01 theo mốc điểm (tối đa 35), giải trình phù hợp +10% số điểm mốc */
const FX21: Fx[] = JSON.parse(readFileSync(join(__dirname, "fixtures/site-kpi-v21.json"), "utf8"));
const cfg = siteKpiConfigSchema.parse(SITE_KPI_V18);
const cfg20 = siteKpiConfigSchema.parse(SITE_KPI_V20);
const na = (x: unknown) => (x === "Không áp dụng" ? "NA" : x);

const cfg21 = siteKpiConfigSchema.parse(SITE_KPI_V20_NEW);
for (const [label, fx, cf] of [["V18", FX, cfg], ["V20 (phạt theo tỷ đồng)", FX20, cfg20], ["V21 (Tiêu chí 01 theo mốc điểm)", FX21, cfg21]] as const)
describe(`KPI Cụm ${label} — khớp file dữ liệu chạy thử (15 cụm × 3 cột)`, () => {
  for (const c of fx) for (const [k, st] of c.stages.entries()) {
    it(`${c.code} · cột ${["Cấp 1", "Cấp 2", "Cấp 3"][k]}`, () => {
      const r = computeStage(cf, { ...c.input, slCum: null, iv1a: st.iv1a, onTime: st.onTime, values: st.values } as SiteKpiInput);
      const e = st.exp;
      for (const [code, v] of Object.entries(e.items)) expect([code, r.items[code]]).toEqual([code, na(v)]);
      for (const [g, v] of Object.entries(e.groups)) expect([g, r.groups[g]]).toEqual([g, na(v)]);
      // Mẫu điểm mốc (V21): file ghi điểm mốc (thang 35); máy tính giữ thang 100 nội bộ → quy về điểm mốc để so
      const tc1 = cf.v18?.tc1Points ? Math.round(((r.tc1 ?? 0) * cf.weights.tc1) / 100 * 100) / 100 : r.tc1;
      expect({ tc1: r.tc1Na ? "NA" : tc1, tc2: r.tc2, tc3sum: r.tc3Sum, k: r.kApplied, tc3: r.tc3, tc1w: r.tc1Na ? "NA" : r.tc1w, tc2w: r.tc2wTemp, tc3w: r.tc3w, total: r.aTemp, result: r.result })
        .toEqual({ tc1: na(e.tc1raw), tc2: e.tc2raw, tc3sum: e.tc3sum, k: e.k, tc3: e.tc3, tc1w: na(e.tc1w), tc2w: e.tc2w, tc3w: e.tc3w, total: e.total, result: c.input.noCommit && e.result === "Không được xét" ? "Chưa được xét trong năm nay" : e.result }); // cụm không ký cam kết: nhãn riêng theo yêu cầu (file ghi "Không được xét")
    });
  }
});

import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { approveSheet, finalizeSheet, getSheetView, periodSummary, saveSheet, saveSiteTargets, submitSheet } from "@/server/services/site-kpi-sheets";
import { actorOf, buildFixture, expectCode, withPdf } from "./helpers";

describe("Phiếu KPI cụm V18 — luồng Cấp 1 → Cấp 2 → Cấp 3 giữ nguyên", () => {
  it("mẫu V18 trong danh mục; thiếu giải trình (1.4) / 2.6 thì không gửi được; chốt xong tổng hợp ra đúng điểm và kết quả file", async () => {
    const f = await buildFixture({ open: false });
    const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V18" } });
    await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
    await openPeriod(f.adminA, f.period.id);
    const sheet = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
    const [bch, bks, bld] = await Promise.all([actorOf(f.cht), actorOf(f.viewer), actorOf(f.gd)]);
    const c = FX.find((x) => x.code === "KV1-HXHQ")!; // tỷ lệ < 100%, có phạt → cần 1.4 và 2.6
    const inp = (k: number) => ({ ...c.input, slCum: null, iv1a: c.stages[k].iv1a, onTime: c.stages[k].onTime, values: c.stages[k].values } as SiteKpiInput);
    // BKS thiết lập Thông tin cụm (sheet 4): A.4, A.5, 1.1, 1.2, 1.4, 2.2, 2.3, IV.5 — Cấp 1 không nhập các mục này
    const ci = c.input as SiteKpiInput;
    await saveSiteTargets(bks, f.period.id, { rows: [{ sheetId: sheet.id, contractCount: ci.contractCount, contractValue: ci.contractValue, plan: ci.plan, actualSL: ci.actualSL, docValue: ci.docValue ?? null, penalty: ci.penalty, unresolved: ci.unresolved, noCommit: !!ci.noCommit, explain: ci.explain ?? null, note: null }] });
    const cur = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } });
    let v = (await saveSheet(bch, sheet.id, cur.version, { ...inp(0), onTime: null })).version;
    const err = await expectCode(submitSheet(bch, sheet.id, v), "VALIDATION");
    expect(String((err as Error).message)).toMatch(/2\.6/);
    v = (await saveSheet(bch, sheet.id, v, inp(0))).version;
    await withPdf("SITE_KPI", sheet.id, (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).periodId);
    await submitSheet(bch, sheet.id, v);
    let view = await getSheetView(bks, sheet.id);
    v = (await saveSheet(bks, sheet.id, view.version, inp(1))).version;
    await approveSheet(bks, sheet.id, v);
    view = await getSheetView(bld, sheet.id);
    v = (await saveSheet(bld, sheet.id, view.version, inp(2))).version;
    await finalizeSheet(bld, sheet.id, v);
    const sum = await periodSummary(bks, f.period.id);
    const row = sum!.rows.find((r) => r.id === sheet.id)!;
    expect([row.a, row.classification, row.overallRank]).toEqual([c.stages[2].exp.total, c.stages[2].exp.result, 1]);
  });
});

describe("V20 — Tiêu chí 01 theo mốc điểm (tối đa 35), giải trình phù hợp +10% số điểm đạt ở mốc", () => {
  const c = siteKpiConfigSchema.parse(SITE_KPI_V20_NEW);
  const base = { ...FX20[0].input, values: FX20[0].stages[0].values, iv1a: FX20[0].stages[0].iv1a, onTime: FX20[0].stages[0].onTime, slCum: null } as SiteKpiInput;
  const run = (actual: number, explain: string | null = "Không phù hợp") => computeStage(c, { ...base, plan: 100, actualSL: actual, noCommit: undefined, explain } as SiteKpiInput);
  it.each([[69.9, 0], [70, 5], [74.9, 5], [75, 10], [80, 15], [85, 20], [90, 25], [95, 30], [99.9, 30], [100, 35], [130, 35]])("thực hiện %s%% → %s điểm", (pct, pts) => {
    expect(run(pct).tc1w).toBe(pts);
  });
  it("giải trình phù hợp: +10% số điểm mốc; đạt 100% thì không cộng", () => {
    expect(run(92, "Phù hợp").tc1w).toBe(27.5);
    expect(run(72, "Phù hợp").tc1w).toBe(5.5);
    expect(run(97, "Phù hợp").tc1w).toBe(33);
    expect(run(100, "Phù hợp").tc1w).toBe(35);
  });
  it("tổng điểm cộng thẳng điểm TC1", () => {
    const r = run(92);
    expect(r.aTemp).toBeCloseTo((r.tc1w ?? 0) + (r.tc2wTemp ?? 0) + (r.tc3w ?? 0), 1);
  });
});
