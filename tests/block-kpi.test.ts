import { describe, expect, it } from "vitest";
import { blockChanged, blockKpiConfigSchema, computeBlock, voteRatio, type BlockKpiInput } from "@/server/kpi/block-kpi";
import { BLOCK_KPI_PB7 } from "@/server/kpi/block-kpi-pb7";
import fixture from "./fixtures/block-kpi-pb7.json";

/** Số liệu & kết quả Excel tính sẵn (file KPI_Phong_ban_7_Khoi_v03.xlsx, cột Khối / BKS / Ban lãnh đạo) */
type Fx = { key: string; stages: { values: Record<string, number | string | null>; points: Record<string, number | string>; gang: number | null; dkkc: Record<string, number>; total: number; result: string }[] }[];
const PLAN: Record<string, number> = { "8.02": 1200, "8.06": 150 };

describe("KPI 7 Khối văn phòng (mẫu PB7) — khớp file Excel gốc", () => {
  it("cấu hình hợp lệ: 7 Khối, mỗi Khối tổng trọng số 100, tỷ trọng 25 / 65 / 10", () => {
    const cfg = blockKpiConfigSchema.parse(BLOCK_KPI_PB7);
    expect(cfg.units.map((u) => u.blockCode)).toEqual(["BKS", "KTKH", "TCKT", "HCNS", "KYTH", "HTNT", "CNCDS"]);
    for (const u of cfg.units) {
      expect(u.criteria.reduce((s, c) => s + c.weight, 0)).toBe(100);
      for (const p of cfg.parts) expect(u.criteria.filter((c) => c.part === p.no).reduce((s, c) => s + c.weight, 0)).toBe(p.weight);
      expect(u.dkkc.map((d) => d.code)).toEqual(["C1", "C2"]);
    }
    expect(cfg.params).toEqual({ stepDeduct: 5, bac1: 0.7, bac2: 0.4, khSan: 0.7, khDu: 1, gangSo: 2, gangTru: 0.2, bcSan: 0.7, threshold: 85 });
    expect(cfg.units[0].skipBks).toBe(true);
  });

  it("từng ô điểm, tổng điểm, kết quả xét thi đua của cả 7 Khối × 3 cột = số Excel", () => {
    for (const u of fixture as Fx) {
      const unit = BLOCK_KPI_PB7.units.find((x) => x.key === u.key)!;
      for (const st of u.stages) {
        const inp: BlockKpiInput = { values: Object.fromEntries(Object.entries(st.values).map(([k, v]) => [k, v === "N/A" ? "N/A" : typeof v === "number" ? v : v === null ? null : Number(v)])), notes: {}, gang: st.gang, dkkc: st.dkkc };
        const r = computeBlock(BLOCK_KPI_PB7, unit, inp, PLAN[u.key] ?? null);
        for (const [code, pts] of Object.entries(st.points)) expect([u.key, code, r.items[code]]).toEqual([u.key, code, pts === "N/A" ? "NA" : pts]);
        expect([u.key, r.total, r.result]).toEqual([u.key, st.total, st.result]);
      }
    }
  });

  it("ví dụ trong hướng dẫn: bậc thang, tỷ lệ thuận, theo kế hoạch, N/A, đường găng, bình chọn, khống chế", () => {
    const ktkh = BLOCK_KPI_PB7.units.find((u) => u.blockCode === "KTKH")!;
    const kyth = BLOCK_KPI_PB7.units.find((u) => u.blockCode === "KYTH")!;
    const base = (u: typeof ktkh, v: Record<string, number | "N/A">): BlockKpiInput => ({ values: v, notes: {}, dkkc: { C1: 0, C2: 0 } });
    // Theo kế hoạch: 1.020 / 1.200 = 85% → 50% × 25 = 12,5 · dưới 70% → 0 · đủ kế hoạch → 25
    expect(computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 1: 1020 }), 1200).items["1"]).toBe(12.5);
    expect(computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 1: 800 }), 1200).items["1"]).toBe(0);
    expect(computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 1: 1300 }), 1200).items["1"]).toBe(25);
    expect(computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 1: 1300 }), null).items["1"]).toBe(0); // chưa có kế hoạch
    // Bậc thang (tối đa 2 lần, trọng số 10): 3 lần → 7 · 4 → 4 · 5 → 0
    expect([3, 4, 5].map((n) => computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 2.2: n }), 1200).items["2.2"])).toEqual([7, 4, 0]);
    // Tỷ lệ thuận (≥ 90%, trọng số 10): 86% → 8
    expect(computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 2.7: 0.86 }), 1200).items["2.7"]).toBe(8);
    // N/A (BKS / Ban lãnh đạo ghi): loại trọng số khỏi mẫu số
    const all = Object.fromEntries(ktkh.criteria.map((c) => [c.code, c.method === "KH" ? 1200 : c.method === "BC" ? 1 : c.method === "TT" ? 1 : 0])) as Record<string, number | "N/A">;
    const na = computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { ...all, 2.2: "N/A" }), 1200);
    expect([na.naWeight, na.total, na.items["2.2"]]).toEqual([10, 100, "NA"]);
    // Kỹ thuật TC1: 90% (định mức 95%) = 75%; trễ 3 mốc (> 2) trừ thêm 20% → 55% × 25 = 13,75; trễ 2 mốc → 18,75
    expect(computeBlock(BLOCK_KPI_PB7, kyth, { ...base(kyth, { 1: 0.9 }), gang: 3 }, null).items["1"]).toBe(13.75);
    expect(computeBlock(BLOCK_KPI_PB7, kyth, { ...base(kyth, { 1: 0.9 }), gang: 2 }, null).items["1"]).toBe(18.75);
    expect(computeBlock(BLOCK_KPI_PB7, kyth, base(kyth, { 1: 0.9 }), null).missing).toContain("1a");
    // Bình chọn: 15 phiếu, 6 Xuất sắc + 7 Tốt = 86,67% → 8,67 · dưới 70% → 0 · chưa có phiếu → N/A
    expect(voteRatio({ xs: 6, tot: 7, total: 15 })).toBe(0.8667);
    expect(computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 3: 0.8667 }), 1200).items["3"]).toBe(8.67);
    expect(computeBlock(BLOCK_KPI_PB7, ktkh, base(ktkh, { 3: 0.6 }), 1200).items["3"]).toBe(0);
    expect(voteRatio({ xs: 0, tot: 0, total: 0 })).toBe("N/A");
    // Điều kiện khống chế: dù đủ điểm vẫn Không xét thi đua tập thể
    const dk = computeBlock(BLOCK_KPI_PB7, ktkh, { ...base(ktkh, all), dkkc: { C1: 0, C2: 1 } }, 1200);
    expect([dk.total, dk.eligible, dk.result, dk.violations]).toEqual([100, false, "Không xét thi đua tập thể", ["C2"]]);
    // Ô điều chỉnh so với bên trước
    expect(blockChanged(kyth, { values: { 1: 0.9 }, notes: {}, gang: 3, dkkc: { C1: 0 } }, { values: { 1: 0.85 }, notes: {}, gang: 2, dkkc: { C1: 1 } })).toEqual(["1", "1a", "C1"]);
  });
});
