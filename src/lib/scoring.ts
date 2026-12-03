/**
 * Tính điểm phía máy chủ. Hàm thuần, không truy cập CSDL → dễ kiểm thử.
 *
 * Quy ước:
 *  - MANUAL: nhập trực tiếp 0..max.
 *  - RATIO:  điểm = max × tử số / mẫu số. Mẫu số = 0 xử lý theo params.zeroDenominator (FULL | ZERO | NA).
 *  - TIERS:  giá trị ≥ mốc lớn nhất thỏa mãn → điểm của mốc; không đạt mốc nào → 0.
 *  - Làm tròn: half-up theo số chữ số thập phân của tiêu chí.
 *  - Không áp dụng (NA): naPolicy EXCLUDE → loại khỏi mẫu và quy đổi tổng về thang đầy đủ;
 *    FULL → tính đủ điểm; ZERO → tính 0.
 *  - Tổng = Σ điểm × trọng số; % = Tổng / Σ (max × trọng số) × 100.
 */
import Decimal from "decimal.js";

export type Method = "MANUAL" | "RATIO" | "TIERS";
export type NaPolicyT = "EXCLUDE" | "FULL" | "ZERO";

export type CriterionDef = {
  id: string;
  code: string;
  name: string;
  maxScore: number | string | Decimal;
  weight: number | string | Decimal;
  method: Method;
  params: RatioParams | TierParams | Record<string, unknown>;
  decimals: number;
  naPolicy: NaPolicyT;
  allowNa: boolean;
};

export type RatioParams = {
  numeratorLabel?: string;
  denominatorLabel?: string;
  zeroDenominator?: "FULL" | "ZERO" | "NA";
};
export type TierParams = { valueLabel?: string; tiers: { min: number; score: number }[] };

export type ItemInput = { value?: number | null; numerator?: number | null; denominator?: number | null; na?: boolean };

export type ItemResult =
  | { ok: true; score: Decimal | null; na: boolean; note?: string }
  | { ok: false; error: string };

const D = (v: number | string | Decimal) => new Decimal(v as Decimal.Value);
const round = (v: Decimal, dp: number) => v.toDecimalPlaces(dp, Decimal.ROUND_HALF_UP);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function naResult(c: CriterionDef, note?: string): ItemResult {
  const max = D(c.maxScore);
  if (c.naPolicy === "FULL") return { ok: true, score: round(max, c.decimals), na: false, note };
  if (c.naPolicy === "ZERO") return { ok: true, score: new Decimal(0), na: false, note };
  return { ok: true, score: null, na: true, note };
}

export function scoreItem(c: CriterionDef, input: ItemInput | null | undefined): ItemResult {
  if (!input) return { ok: false, error: "Chưa nhập" };
  const max = D(c.maxScore);
  if (input.na) {
    if (!c.allowNa) return { ok: false, error: "Tiêu chí này không cho phép chọn 'Không áp dụng'" };
    return naResult(c, "Không áp dụng");
  }
  switch (c.method) {
    case "MANUAL": {
      if (!isNum(input.value)) return { ok: false, error: "Chưa nhập điểm" };
      if (input.value < 0 || D(input.value).gt(max)) return { ok: false, error: `Điểm phải từ 0 đến ${max.toString()}` };
      return { ok: true, score: round(D(input.value), c.decimals), na: false };
    }
    case "RATIO": {
      const p = c.params as RatioParams;
      const { numerator: n, denominator: d } = input;
      if (!isNum(n) || !isNum(d)) return { ok: false, error: "Chưa nhập đủ tử số và mẫu số" };
      if (n < 0 || d < 0 || !Number.isInteger(n) || !Number.isInteger(d))
        return { ok: false, error: "Số liệu phải là số nguyên không âm" };
      if (n > d) return { ok: false, error: `${p.numeratorLabel ?? "Tử số"} không được lớn hơn ${p.denominatorLabel ?? "mẫu số"}` };
      if (d === 0) {
        const rule = p.zeroDenominator ?? "NA";
        const note = "Không có đầu việc đến hạn";
        if (rule === "FULL") return { ok: true, score: round(max, c.decimals), na: false, note };
        if (rule === "ZERO") return { ok: true, score: new Decimal(0), na: false, note };
        return { ok: true, score: null, na: true, note };
      }
      return { ok: true, score: round(max.mul(n).div(d), c.decimals), na: false };
    }
    case "TIERS": {
      const p = c.params as TierParams;
      if (!isNum(input.value)) return { ok: false, error: "Chưa nhập giá trị" };
      const tiers = [...(p.tiers ?? [])].sort((a, b) => b.min - a.min);
      const hit = tiers.find((t) => input.value! >= t.min);
      const s = hit ? Decimal.min(D(hit.score), max) : new Decimal(0);
      return { ok: true, score: round(s, c.decimals), na: false };
    }
  }
}

export type TotalResult = {
  total: Decimal | null;
  percent: Decimal | null;
  totalMax: Decimal;
  complete: boolean;
  errors: Record<string, string>;
  items: Record<string, ItemResult>;
};

export function scoreTotal(criteria: CriterionDef[], inputs: Record<string, ItemInput | null | undefined>): TotalResult {
  let totalMax = new Decimal(0);
  let applicableMax = new Decimal(0);
  let raw = new Decimal(0);
  const errors: Record<string, string> = {};
  const items: Record<string, ItemResult> = {};
  for (const c of criteria) {
    const w = D(c.weight);
    const cmax = D(c.maxScore).mul(w);
    totalMax = totalMax.add(cmax);
    const r = scoreItem(c, inputs[c.id]);
    items[c.id] = r;
    if (!r.ok) {
      errors[c.id] = r.error;
      applicableMax = applicableMax.add(cmax); // thiếu dữ liệu: tính 0, không loại khỏi mẫu
      continue;
    }
    if (r.na) continue;
    applicableMax = applicableMax.add(cmax);
    raw = raw.add(r.score!.mul(w));
  }
  if (applicableMax.isZero()) return { total: null, percent: null, totalMax, complete: Object.keys(errors).length === 0, errors, items };
  const total = round(raw.mul(totalMax).div(applicableMax), 2);
  const percent = totalMax.isZero() ? null : round(total.div(totalMax).mul(100), 2);
  return { total, percent, totalMax, complete: Object.keys(errors).length === 0, errors, items };
}

export type GradingRule = { label: string; minPercent: number };
export function classify(percent: Decimal | number | null, rules: GradingRule[]): string | null {
  if (percent === null) return null;
  const p = D(percent);
  const sorted = [...rules].sort((a, b) => b.minPercent - a.minPercent);
  return sorted.find((r) => p.gte(r.minPercent))?.label ?? null;
}

export type AwardRule = { title: string; kind: "INDIVIDUAL" | "DEPARTMENT"; minPercent: number; classifications?: string[] };
export function proposeAwards(
  kind: "INDIVIDUAL" | "DEPARTMENT",
  percent: Decimal | number | null,
  classification: string | null,
  rules: AwardRule[],
): string[] {
  if (percent === null) return [];
  const p = D(percent);
  return rules
    .filter((r) => r.kind === kind && p.gte(r.minPercent))
    .filter((r) => !r.classifications?.length || (classification !== null && r.classifications.includes(classification)))
    .map((r) => r.title);
}

/** Điểm phòng ban tổng hợp: (1 − w) × % tập thể + w × % bình quân cá nhân */
export function compositeDeptPercent(collective: Decimal | null, individualAvg: Decimal | null, individualWeight: number) {
  if (collective === null) return null;
  if (!individualWeight || individualAvg === null) return round(collective, 2);
  const w = new Decimal(individualWeight);
  return round(collective.mul(new Decimal(1).sub(w)).add(individualAvg.mul(w)), 2);
}

export function toCriterionDef(c: {
  id: string;
  code: string;
  name: string;
  maxScore: unknown;
  weight: unknown;
  method: string;
  params: unknown;
  decimals: number;
  naPolicy: string;
  allowNa: boolean;
}): CriterionDef {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    maxScore: String(c.maxScore),
    weight: String(c.weight),
    method: c.method as Method,
    params: (c.params ?? {}) as CriterionDef["params"],
    decimals: c.decimals,
    naPolicy: c.naPolicy as NaPolicyT,
    allowNa: c.allowNa,
  };
}
