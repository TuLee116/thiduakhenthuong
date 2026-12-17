/** KPI Cụm V18 — đối chiếu máy tính điểm với file "KPI_15_cum_CT_BCH_V18_du_lieu_gia_dinh" (kết quả do Excel/LibreOffice tính) */
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { computeStage, siteKpiConfigSchema, type SiteKpiInput } from "@/server/kpi/site-kpi";
import { SITE_KPI_V18, SITE_KPI_V20 } from "@/server/kpi/site-kpi-v18";

type Exp = { tc1raw: number | string; tc2raw: number; tc3sum: number; k: number; tc3: number; tc1w: number | string; tc2w: number; tc3w: number; total: number; result: string; items: Record<string, number | string>; groups: Record<string, number | string> };
type Fx = { code: string; input: Omit<SiteKpiInput, "values" | "iv1a" | "slCum">; stages: { values: Record<string, number | "NA" | null>; iv1a: number | null; onTime: "Có" | "Không" | null; exp: Exp }[] };
const FX: Fx[] = JSON.parse(readFileSync(join(__dirname, "fixtures/site-kpi-v18.json"), "utf8"));
const FX20: Fx[] = JSON.parse(readFileSync(join(__dirname, "fixtures/site-kpi-v20.json"), "utf8"));
const cfg = siteKpiConfigSchema.parse(SITE_KPI_V18);
const cfg20 = siteKpiConfigSchema.parse(SITE_KPI_V20);
const na = (x: unknown) => (x === "Không áp dụng" ? "NA" : x);

for (const [label, fx, cf] of [["V18", FX, cfg], ["V20 (phạt theo tỷ đồng)", FX20, cfg20]] as const)
describe(`KPI Cụm ${label} — khớp file dữ liệu chạy thử (15 cụm × 3 cột)`, () => {
  for (const c of fx) for (const [k, st] of c.stages.entries()) {
    it(`${c.code} · cột ${["Cấp 1", "Cấp 2", "Cấp 3"][k]}`, () => {
      const r = computeStage(cf, { ...c.input, slCum: null, iv1a: st.iv1a, onTime: st.onTime, values: st.values } as SiteKpiInput);
      const e = st.exp;
      for (const [code, v] of Object.entries(e.items)) expect([code, r.items[code]]).toEqual([code, na(v)]);
      for (const [g, v] of Object.entries(e.groups)) expect([g, r.groups[g]]).toEqual([g, na(v)]);
      expect({ tc1: r.tc1Na ? "NA" : r.tc1, tc2: r.tc2, tc3sum: r.tc3Sum, k: r.kApplied, tc3: r.tc3, tc1w: r.tc1Na ? "NA" : r.tc1w, tc2w: r.tc2wTemp, tc3w: r.tc3w, total: r.aTemp, result: r.result })
        .toEqual({ tc1: na(e.tc1raw), tc2: e.tc2raw, tc3sum: e.tc3sum, k: e.k, tc3: e.tc3, tc1w: na(e.tc1w), tc2w: e.tc2w, tc3w: e.tc3w, total: e.total, result: e.result });
    });
  }
});

import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { approveSheet, finalizeSheet, getSheetView, periodSummary, saveSheet, submitSheet } from "@/server/services/site-kpi-sheets";
import { actorOf, buildFixture, expectCode } from "./helpers";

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
    let v = (await saveSheet(bch, sheet.id, 1, { ...inp(0), explain: null, onTime: null })).version;
    const err = await expectCode(submitSheet(bch, sheet.id, v), "VALIDATION");
    expect(String((err as Error).message)).toMatch(/1\.4/);
    v = (await saveSheet(bch, sheet.id, v, inp(0))).version;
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
