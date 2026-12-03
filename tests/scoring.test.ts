import { describe, expect, it } from "vitest";
import { classify, compositeDeptPercent, proposeAwards, scoreItem, scoreTotal, type CriterionDef } from "@/lib/scoring";
import Decimal from "decimal.js";

const ratio = (zero: "FULL" | "ZERO" | "NA" = "NA"): CriterionDef => ({ id: "dh", code: "DH", name: "Đúng hạn", maxScore: 20, weight: 1, method: "RATIO", params: { zeroDenominator: zero }, decimals: 2, naPolicy: "EXCLUDE", allowNa: false });
const manual = (id: string, max: number, extra: Partial<CriterionDef> = {}): CriterionDef => ({ id, code: id.toUpperCase(), name: id, maxScore: max, weight: 1, method: "MANUAL", params: {}, decimals: 1, naPolicy: "EXCLUDE", allowNa: false, ...extra });

describe("Tính điểm", () => {
  it("Ví dụ đặc tả: 20 × 18/20 = 18 điểm", () => {
    const r = scoreItem(ratio(), { numerator: 18, denominator: 20 });
    expect(r.ok && r.score?.toString()).toBe("18");
  });

  it("Làm tròn half-up 2 chữ số: 20 × 2/3 = 13.33; 20 × 1/6 = 3.33", () => {
    const a = scoreItem(ratio(), { numerator: 2, denominator: 3 });
    const b = scoreItem(ratio(), { numerator: 1, denominator: 6 });
    expect(a.ok && a.score?.toString()).toBe("13.33");
    expect(b.ok && b.score?.toString()).toBe("3.33");
    const c = scoreItem({ ...manual("x", 10), decimals: 0 }, { value: 7.5 });
    expect(c.ok && c.score?.toString()).toBe("8");
  });

  it("Không có đầu việc đến hạn (mẫu số 0) theo quy tắc riêng", () => {
    const na = scoreItem(ratio("NA"), { numerator: 0, denominator: 0 });
    const full = scoreItem(ratio("FULL"), { numerator: 0, denominator: 0 });
    const zero = scoreItem(ratio("ZERO"), { numerator: 0, denominator: 0 });
    expect(na.ok && na.na).toBe(true);
    expect(full.ok && full.score?.toString()).toBe("20");
    expect(zero.ok && zero.score?.toString()).toBe("0");
  });

  it("Chặn số liệu sai: tử > mẫu, số âm, số lẻ, vượt điểm tối đa", () => {
    expect(scoreItem(ratio(), { numerator: 21, denominator: 20 }).ok).toBe(false);
    expect(scoreItem(ratio(), { numerator: -1, denominator: 20 }).ok).toBe(false);
    expect(scoreItem(ratio(), { numerator: 1.5, denominator: 20 }).ok).toBe(false);
    expect(scoreItem(manual("x", 10), { value: 11 }).ok).toBe(false);
    expect(scoreItem(manual("x", 10), { na: true }).ok).toBe(false); // không cho phép NA
  });

  it("Mốc quy đổi", () => {
    const c: CriterionDef = { id: "t", code: "T", name: "t", maxScore: 20, weight: 1, method: "TIERS", params: { tiers: [{ min: 95, score: 20 }, { min: 85, score: 16 }, { min: 70, score: 12 }] }, decimals: 0, naPolicy: "EXCLUDE", allowNa: false };
    const s = (v: number) => { const r = scoreItem(c, { value: v }); return r.ok ? r.score?.toString() : "err"; };
    expect([s(100), s(95), s(90), s(70), s(69)]).toEqual(["20", "20", "16", "12", "0"]);
  });

  it("Không áp dụng: loại khỏi mẫu và quy đổi về thang đầy đủ", () => {
    const cs = [manual("a", 80), manual("b", 20, { allowNa: true })];
    const r = scoreTotal(cs, { a: { value: 60 }, b: { na: true } });
    // 60/80 × 100 = 75
    expect(r.total?.toString()).toBe("75");
    expect(r.percent?.toString()).toBe("75");
    expect(r.complete).toBe(true);
  });

  it("NA chính sách FULL / ZERO", () => {
    const full = scoreTotal([manual("a", 50), manual("b", 50, { allowNa: true, naPolicy: "FULL" })], { a: { value: 40 }, b: { na: true } });
    const zero = scoreTotal([manual("a", 50), manual("b", 50, { allowNa: true, naPolicy: "ZERO" })], { a: { value: 40 }, b: { na: true } });
    expect(full.total?.toString()).toBe("90");
    expect(zero.total?.toString()).toBe("40");
  });

  it("Thiếu dữ liệu → chưa hoàn tất, tính 0", () => {
    const r = scoreTotal([manual("a", 50), manual("b", 50)], { a: { value: 40 } });
    expect(r.complete).toBe(false);
    expect(r.total?.toString()).toBe("40");
    expect(r.errors.b).toBeTruthy();
  });

  it("Trọng số", () => {
    const r = scoreTotal([manual("a", 10, { weight: 2 }), manual("b", 10)], { a: { value: 5 }, b: { value: 10 } });
    expect(r.total?.toString()).toBe("20");
    expect(r.totalMax.toString()).toBe("30");
    expect(r.percent?.toString()).toBe("66.67");
  });

  it("Xếp loại và đề xuất danh hiệu", () => {
    const rules = [{ label: "Xuất sắc", minPercent: 90 }, { label: "Tốt", minPercent: 80 }];
    expect(classify(new Decimal(90), rules)).toBe("Xuất sắc");
    expect(classify(new Decimal(89.99), rules)).toBe("Tốt");
    expect(classify(new Decimal(50), rules)).toBeNull();
    const awards = [
      { title: "CSTĐ", kind: "INDIVIDUAL" as const, minPercent: 92, classifications: ["Xuất sắc"] },
      { title: "LĐTT", kind: "INDIVIDUAL" as const, minPercent: 80 },
      { title: "TT", kind: "DEPARTMENT" as const, minPercent: 80 },
    ];
    expect(proposeAwards("INDIVIDUAL", new Decimal(95), "Xuất sắc", awards)).toEqual(["CSTĐ", "LĐTT"]);
    expect(proposeAwards("INDIVIDUAL", new Decimal(85), "Tốt", awards)).toEqual(["LĐTT"]);
    expect(proposeAwards("DEPARTMENT", new Decimal(85), null, awards)).toEqual(["TT"]);
  });

  it("Điểm tập thể có đưa điểm cá nhân theo tỷ lệ", () => {
    expect(compositeDeptPercent(new Decimal(80), new Decimal(90), 0.3)?.toString()).toBe("83");
    expect(compositeDeptPercent(new Decimal(80), null, 0.3)?.toString()).toBe("80");
    expect(compositeDeptPercent(new Decimal(80), new Decimal(90), 0)?.toString()).toBe("80");
  });
});
