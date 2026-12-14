/** KPI 7 Khối v04 (Final): công thức khớp file Excel KPI_Phong_ban_7_Khoi_v04 (ví dụ mục hướng dẫn + đối chiếu LibreOffice) */
import { describe, expect, it } from "vitest";
import { BLOCK_KPI_PB7_V04 as cfg } from "@/server/kpi/block-kpi-pb7-v04";
import { blockKpiConfigSchema, computeBlock, khtRatio, voteRatio, type BlockKpiInput, type BlockValue } from "@/server/kpi/block-kpi";

const unit = (code: string) => cfg.units.find((u) => u.blockCode === code)!;
const inp = (values: Record<string, BlockValue>, extra: Partial<BlockKpiInput> = {}): BlockKpiInput => ({ values, notes: {}, dkkc: {}, gang: null, votes: null, ...extra });
const pts = (code: string, c: string, v: BlockValue, extra: Partial<BlockKpiInput> = {}, plan: number | null = 1200) => computeBlock(cfg, unit(code), inp({ [c]: v }, extra), plan).items[c];

describe("KPI 7 Khối v04", () => {
  it("cấu hình hợp lệ, mỗi Khối đủ 100%, không còn điều kiện khống chế", () => {
    expect(() => blockKpiConfigSchema.parse(cfg)).not.toThrow();
    for (const u of cfg.units) { expect(u.criteria.reduce((s, c) => s + c.weight, 0)).toBe(100); expect(u.dkkc).toEqual([]); }
  });
  it("ví dụ mục hướng dẫn", () => {
    expect(pts("KTKH", "2.4", 0)).toBe(5); // Tối đa 1 lần, 0 lần: đủ điểm
    expect(pts("HTNT", "2.3", 1)).toBe(8); // Tối đa 4, điểm chuẩn 10: 1 lần → 8
    expect(pts("BKS", "2.2", 0)).toBe(10); // BKS 2.2 Tối đa 3: 0/1/2/3/4 → 10/7.5/5/2.5/0
    expect(pts("BKS", "2.2", 1)).toBe(7.5);
    expect(pts("BKS", "2.2", 3)).toBe(2.5);
    expect(pts("BKS", "2.2", 4)).toBe(0);
    expect(pts("CNCDS", "2.7", 7)).toBe(10); // TMIN 5 buổi, chuẩn 10
    expect(pts("KYTH", "2.6", 7)).toBe(4.38); // TMIN 8 buổi, chuẩn 5: 7 buổi → 4.38
    expect(pts("BKS", "2.3", 0.86)).toBe(9.56); // TT ≥90%, chuẩn 10: 86% → 9.56
    expect(pts("KTKH", "2.5", 0.12)).toBe(4); // TN ≤10%, chuẩn 5: 12% → 4
    expect(pts("KTKH", "2.5", 0.15)).toBe(2.5);
    expect(pts("KTKH", "2.5", 0.2)).toBe(0);
    expect(pts("KTKH", "1", 1020)).toBe(21.25); // KH 1200, thực hiện 1020 = 85% → 21.25
    expect(pts("KTKH", "1", 880)).toBe(0); // dưới 75% → 0
    expect(pts("KTKH", "1", 1300)).toBe(25);
  });
  it("bình chọn: (Xuất sắc + 0,8 × Tốt) ÷ số cán bộ; dưới 70% → 0", () => {
    const r = voteRatio({ xs: 6, tot: 7, total: 15 }, cfg.params);
    expect(r).toBe(0.7733);
    expect(pts("KTKH", "3", r)).toBe(7.73);
    expect(pts("KTKH", "3", 0.69)).toBe(0);
    expect(voteRatio({ xs: 9, tot: 9, total: 15 }, cfg.params)).toBeNull(); // vượt số cán bộ
  });
  it("4.07 TC1: tỷ lệ chuyển đổi số tự tính từ 1a, 1b", () => {
    expect(khtRatio({ a: 4, b: 3 })).toBe(0.75);
    expect(khtRatio({ a: 0, b: 0 })).toBe("N/A");
    expect(khtRatio({ a: 4, b: null })).toBeNull();
    expect(pts("CNCDS", "1", null, { kht: { a: 4, b: 3 } })).toBe(18.75);
    expect(pts("CNCDS", "1", null, { kht: { a: 4, b: 4 } })).toBe(25);
    expect(computeBlock(cfg, unit("CNCDS"), inp({}, { kht: { a: 0, b: 0 } }), null).items["1"]).toBe("NA");
    expect(computeBlock(cfg, unit("CNCDS"), inp({}, { kht: { a: 4, b: null } }), null).missing).toContain("1b");
  });
  it("còn ô trống → Chưa đánh giá; đủ ô ≥ 85 → Được xét thi đua", () => {
    const u = unit("HTNT");
    const full = Object.fromEntries(u.criteria.map((c) => [c.code, c.method === "KH" ? 1200 : c.method === "BC" ? 1 : 0])) as Record<string, BlockValue>;
    const ok = computeBlock(cfg, u, inp(full), 1200);
    expect(ok.total).toBe(100);
    expect(ok.result).toBe(cfg.labels.pass);
    const pend = computeBlock(cfg, u, inp({ ...full, "2.3": null }), 1200);
    expect(pend.pending).toBe(true);
    expect(pend.eligible).toBe(false);
    expect(pend.result).toBe("Chưa đánh giá");
  });
});
