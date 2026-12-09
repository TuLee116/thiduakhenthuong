import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { changedCells, computeStage, siteKpiConfigSchema, summarize, type SiteKpiInput } from "@/server/kpi/site-kpi";
import { SITE_KPI_V8 } from "@/server/kpi/site-kpi-v8";

/** Dữ liệu 15 cụm và kết quả lấy nguyên từ file KPI_15_cum_CT_BCH_V8_v01.xlsx */
type Raw = { actualSL: number; slCum: number; penalty: number; unresolved: number; iv1a: number; tc3: Record<string, number | string> };
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/kpi-cum-v8.json"), "utf8")) as {
  clusters: { info: { code: string; contractCount: number; contractValue: number; plan: number }; stages: Record<"BCH" | "BKS" | "BLD", Raw>;
    expectedTemp: Record<string, (number | string)[]>; expectedGroups: Record<string, (number | string)[]>; expectedTc3Sum: (number | string)[] }[];
  summary: Record<string, number | string | null>[]; avgPenaltyRate: number; threshold: number;
};
const toInput = (info: (typeof fx.clusters)[0]["info"], s: Raw): SiteKpiInput => ({
  contractCount: info.contractCount, contractValue: info.contractValue, plan: info.plan,
  actualSL: s.actualSL, slCum: s.slCum, penalty: s.penalty, unresolved: s.unresolved, iv1a: s.iv1a,
  values: Object.fromEntries(Object.entries(s.tc3).map(([k, v]) => [k, v === "N/A" ? "NA" : (v as number)])),
});
const num = (v: unknown) => (typeof v === "number" ? v : v === "N/A" ? "NA" : null);
const STAGES = ["BCH", "BKS", "BLD"] as const;

describe("KPI Cụm công trình — khớp file Excel V8", () => {
  it("cấu hình V8 hợp lệ (tỷ trọng 100%, tổng điểm chuẩn TC3 = 100, nhóm khớp)", () => {
    expect(siteKpiConfigSchema.safeParse(SITE_KPI_V8).success).toBe(true);
  });

  it("từng phiếu: điểm nhóm I–IV, TC3, quy đổi, điểm A tạm, xếp loại, cờ — đủ 3 cột BCH/BKS/BLĐ", () => {
    for (const c of fx.clusters) {
      STAGES.forEach((st, k) => {
        const r = computeStage(SITE_KPI_V8, toInput(c.info, c.stages[st]));
        const at = `${c.info.code} ${st}`;
        expect(r.missing, at).toEqual([]);
        for (const g of ["I", "II", "III", "IV"]) expect(r.groups[g], `${at} nhóm ${g}`).toEqual(num(c.expectedGroups[g][k]));
        expect(r.tc3Sum, `${at} TC3 cộng`).toEqual(num(c.expectedTc3Sum[k]));
        expect(r.tc1w, `${at} TC1 quy đổi`).toEqual(c.expectedTemp.tc1[k]);
        expect(r.tc2wTemp, `${at} TC2 tạm`).toEqual(c.expectedTemp.tc2tmp[k]);
        expect(r.tc3w, `${at} TC3 quy đổi`).toEqual(c.expectedTemp.tc3[k]);
        expect(r.aTemp, `${at} điểm A tạm`).toEqual(c.expectedTemp.aTmp[k]);
        expect(r.classTemp, `${at} xếp loại tạm`).toEqual(c.expectedTemp.classTmp[k]);
        expect(r.flags.join("; ") || "Không", `${at} cờ`).toEqual(c.expectedTemp.flag[k]);
      });
      // Số ô bên sau điều chỉnh so với bên trước (5.7)
      const inp = STAGES.map((st) => toInput(c.info, c.stages[st]));
      expect(changedCells(SITE_KPI_V8, inp[0], inp[1]).count, `${c.info.code} BKS sửa`).toEqual(c.expectedTemp.changed[1]);
      expect(changedCells(SITE_KPI_V8, inp[1], inp[2]).count, `${c.info.code} BLĐ sửa`).toEqual(c.expectedTemp.changed[2]);
    }
  });

  it("tổng hợp (sheet 2): TC2 so bình quân các cụm, điểm A chính thức, xếp loại, cờ, cổng xét, hạng", () => {
    const list = fx.clusters.map((c, i) => {
      const input = toInput(c.info, c.stages.BLD);
      return { id: c.info.code, order: i + 1, input, stage: computeStage(SITE_KPI_V8, input), missingCount: 0 };
    });
    const s = summarize(SITE_KPI_V8, list);
    expect(s.avgPenaltyRate).toBeCloseTo(fx.avgPenaltyRate, 12);
    expect(s.threshold).toBeCloseTo(fx.threshold, 12);
    s.rows.forEach((r, i) => {
      const e = fx.summary[i];
      const at = r.id;
      expect(r.m41, `${at} 4.1`).toEqual(e.tc2_41);
      expect(r.m42, `${at} 4.2`).toEqual(num(e.tc2_42));
      expect(r.tc2, `${at} TC2`).toEqual(e.tc2);
      expect(r.penaltyRank, `${at} hạng phạt`).toEqual(e.penaltyRank);
      expect([r.h, r.i, r.j, r.a], `${at} H/I/J/A`).toEqual([e.H, e.I, e.J, e.K]);
      expect(r.classification, `${at} xếp loại`).toEqual(e.L);
      expect(r.flag || null, `${at} cờ`).toEqual(e.M);
      expect(r.gate, `${at} cổng xét`).toEqual(e.N);
      expect(r.excellentRank ?? "—", `${at} hạng xuất sắc`).toEqual(e.O);
      expect(r.overallRank, `${at} hạng chung`).toEqual(e.R);
    });
    expect([s.average, s.goodOrBetter, s.flagged, s.eligible]).toEqual([84.1, 8, 4, 7]);
  });

  it("N/A chỉ ở tiêu chí cho phép; thiếu số liệu thì không ra điểm", () => {
    const c = fx.clusters[0];
    const inp = toInput(c.info, c.stages.BLD);
    const a = computeStage(SITE_KPI_V8, { ...inp, values: { ...inp.values, "I.2": "NA" } });
    expect(a.missing).toContain("I.2");
    expect(a.tc3).toBeNull();
    const b = computeStage(SITE_KPI_V8, { ...inp, values: { ...inp.values, "II.4": "NA" } });
    expect(b.missing).toEqual([]);
    expect(b.items["II.4"]).toBe("NA");
    expect(typeof b.groups.II).toBe("number");
  });
});
