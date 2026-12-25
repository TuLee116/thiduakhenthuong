/**
 * Bộ máy tính điểm KPI tập thể Cụm công trình — tái hiện đúng công thức file "KPI_15_cum_CT_BCH_V8".
 * Thuần tính toán (không đọc CSDL) để kiểm thử được và dùng chung cho màn hình nhập, tổng hợp, xuất Excel.
 *
 * Điểm A = TC1 Sản lượng × w1 + TC2 Phạt × w2 + TC3 (An toàn – Chất lượng – Tiến độ – Hiệu quả) × w3 (mỗi trụ thang 100).
 * Mỗi phiếu có 3 cột: BCH tự đánh giá → BKS kiểm tra → BLĐ chốt (cột BLĐ là điểm chính thức).
 */
import { z } from "zod";

// ───────── Cấu hình bộ KPI (sửa được trên giao diện, lưu cùng phiên bản bộ tiêu chí) ─────────

export const SITE_KPI_METHODS = {
  TL: "Tỷ lệ so với mục tiêu",
  HM: "Trừ đều theo hạn mức số lần",
  CL: "Lỗi nghiêm trọng (từ 1 vụ = 0 điểm, gắn cờ)",
  LZ: "Hiệu quả DT–CP (≤ mục tiêu đủ điểm, về 0 ở mục tiêu + 10%)",
} as const;
export type SiteKpiMethod = keyof typeof SITE_KPI_METHODS;

export const siteKpiCriterionSchema = z.object({
  code: z.string().trim().min(1).max(12),
  group: z.string().trim().min(1).max(8),
  name: z.string().trim().min(1).max(500),
  short: z.string().trim().max(80).default(""),
  unit: z.string().trim().max(20).default(""),
  method: z.enum(["TL", "HM", "CL", "LZ"]),
  /** TL/LZ: tỷ lệ mục tiêu (1 = 100%); HM: hạn mức số lần; CL: 0 */
  target: z.number().min(0),
  maxScore: z.number().min(0).max(100),
  allowNa: z.boolean().default(false),
  /** Phát sinh lỗi ở tiêu chí này thì hệ số K của cụm về 1,00 */
  resetK: z.boolean().default(false),
  naWhen: z.string().max(300).default(""),
  hint: z.string().max(1000).default(""),
  source: z.string().max(300).default(""),
});
export type SiteKpiCriterion = z.infer<typeof siteKpiCriterionSchema>;

export const siteKpiConfigSchema = z.object({
  weights: z.object({ tc1: z.number().min(0).max(100), tc2: z.number().min(0).max(100), tc3: z.number().min(0).max(100) }),
  groups: z.array(z.object({ code: z.string().min(1).max(8), name: z.string().min(1).max(80), max: z.number().min(0).max(100) })).min(1),
  criteria: z.array(siteKpiCriterionSchema).min(1),
  /** Thang xếp loại giảm dần; dưới mức cuối = `fallback` */
  grading: z.array(z.object({ label: z.string().min(1), min: z.number() })).min(1),
  fallback: z.string().min(1),
  /** Cổng xét cụm xuất sắc: A ≥ gate, không cờ lỗi, đủ số liệu */
  /** Bản V8 cũ (v01): ngưỡng cổng xét cụm xuất sắc — v02 bỏ, giữ để đọc phiếu cũ */
  excellentGate: z.number().min(0).max(100).optional(),
  /** Hệ số quy mô K theo tổng giá trị HĐ (tỷ đồng), tăng dần; `exclusive` = phải vượt hẳn mốc */
  kTiers: z.array(z.object({ label: z.string().min(1), min: z.number().min(0), k: z.number().min(0.5).max(2), exclusive: z.boolean().default(false) })).min(1),
  /** Tiêu chí hạn mức: vượt quá hệ số × hạn mức thì gắn cờ */
  hmFlagMultiplier: z.number().min(1),
  tc2: z.object({ max41: z.number().min(0), max42: z.number().min(0), thresholdCoef: z.number().min(0) }),
  /** Bản V18: TC1 theo bậc (+ giải trình phù hợp), TC2 tự tính theo cụm (2.4 mốc tỷ lệ phạt, 2.5 tỷ lệ khắc phục, 2.6 giải trình đúng hạn),
   *  TL dưới tlMin = 0, kết quả xét theo lỗi nghiêm trọng. Không có = cách tính V8. */
  v18: z.object({
    tc1Bands: z.array(z.object({ min: z.number(), score: z.number() })).min(1),
    tc1Bonus: z.number().min(0),
    b24: z.array(z.object({ max: z.number(), score: z.number() })).min(1), over24: z.number(),
    b25: z.array(z.object({ min: z.number(), score: z.number() })).min(1), partial25: z.number(), zero25: z.number(),
    lateFactor: z.number().min(0).max(1), tlMin: z.number().min(0), kMax: z.number().min(1),
    /** Phát sinh lỗi → "Không được xét" / "Chờ Ban Lãnh đạo xem xét" */
    noAward: z.array(z.string()), pending: z.array(z.string()),
    /** Tiêu chí tự tính = doanh thu theo SL hồ sơ ÷ SL hoàn thành (không nhập) */
    autoRatio: z.string().optional(),
    /** V20: biên bản phạt nhập theo tỷ đồng (tỷ lệ = phạt ÷ sản lượng); V18: triệu đồng (÷ sản lượng × 1.000) */
    penaltyUnit: z.enum(["trieu", "ty"]).optional(),
    /** Điểm các mốc TC1 tính thẳng theo điểm tỷ trọng (vd tối đa 35 = tỷ trọng TC1), không theo thang 100 */
    tc1Points: z.boolean().optional(),
  }).optional(),
}).superRefine((c, ctx) => {
  const w = c.weights.tc1 + c.weights.tc2 + c.weights.tc3;
  if (Math.abs(w - 100) > 1e-9) ctx.addIssue({ code: "custom", message: `Tỷ trọng TC1 + TC2 + TC3 phải bằng 100% (đang ${w}%)` });
  for (const g of c.groups) {
    const sum = c.criteria.filter((x) => x.group === g.code).reduce((a, x) => a + x.maxScore, 0);
    if (Math.abs(sum - g.max) > 1e-9) ctx.addIssue({ code: "custom", message: `Nhóm ${g.code}: tổng điểm chuẩn tiêu chí (${sum}) phải bằng điểm nhóm (${g.max})` });
  }
  const gsum = c.groups.reduce((a, g) => a + g.max, 0);
  if (Math.abs(gsum - 100) > 1e-9) ctx.addIssue({ code: "custom", message: `Tổng điểm chuẩn TC3 phải bằng 100 (đang ${gsum})` });
  const codes = new Set<string>();
  for (const x of c.criteria) {
    if (codes.has(x.code)) ctx.addIssue({ code: "custom", message: `Trùng mã tiêu chí ${x.code}` });
    codes.add(x.code);
    if (!c.groups.some((g) => g.code === x.group)) ctx.addIssue({ code: "custom", message: `Tiêu chí ${x.code}: nhóm ${x.group} không tồn tại` });
    if ((x.method === "TL" || x.method === "LZ") && x.target <= 0) ctx.addIssue({ code: "custom", message: `Tiêu chí ${x.code}: mục tiêu phải lớn hơn 0` });
  }
});
export type SiteKpiConfig = z.infer<typeof siteKpiConfigSchema>;

// ───────── Dữ liệu nhập của 1 cột (BCH / BKS / BLĐ) ─────────

export type NumOrNa = number | "NA" | null;
export const siteKpiInputSchema = z.object({
  /** 1.4 Số HĐ đang thi công · 1.5 Tổng giá trị HĐ (tỷ) · 2.1 Kế hoạch SL năm (tỷ) */
  contractCount: z.number().int().min(0).nullable(),
  contractValue: z.number().min(0).nullable(),
  plan: z.number().min(0).nullable(),
  /** 2.2 SL thực hiện trong năm (tỷ) */
  actualSL: z.number().min(0).nullable(),
  /** 3.1 SL hoàn thành lũy kế (tỷ) · 3.2 Tổng phạt (triệu) · 3.3 Phạt chưa khắc phục được (triệu) */
  slCum: z.number().min(0).nullable(),
  penalty: z.number().min(0).nullable(),
  unresolved: z.number().min(0).nullable(),
  /** IV.1a Số HĐ đã có số liệu DT–CP */
  iv1a: z.number().int().min(0).nullable(),
  /** Thực tế từng tiêu chí TC3: số, "NA" (chỉ tiêu chí cho phép) hoặc null = chưa nhập */
  values: z.record(z.string(), z.union([z.number().min(0), z.literal("NA"), z.null()])),
  /** Diễn giải / mô tả của BCH theo từng mục (V8 v02, cột I) — mã mục → nội dung */
  notes: z.record(z.string(), z.string().trim().max(500)).optional(),
  /** V18 — 1.4 BKS đánh giá giải trình chưa đạt kế hoạch · 2.6 giải trình biên bản phạt đúng hạn · doanh thu theo SL hồ sơ (tỷ) */
  explain: z.enum(["Phù hợp", "Không phù hợp", "Chưa có"]).nullable().optional(),
  onTime: z.enum(["Có", "Không"]).nullable().optional(),
  docValue: z.number().min(0).nullable().optional(),
  /** V18 — cụm không ký cam kết sản lượng: Tiêu chí 01 "Không áp dụng" (không xét thi đua) */
  noCommit: z.boolean().optional(),
});
export type SiteKpiInput = z.infer<typeof siteKpiInputSchema>;

export const emptySiteKpiInput = (): SiteKpiInput => ({ contractCount: null, contractValue: null, plan: null, actualSL: null, slCum: null, penalty: null, unresolved: null, iv1a: null, values: {} });

/** Làm tròn như ROUND của Excel (nửa xa số 0) */
export function xround(x: number, d = 0) {
  const f = 10 ** d;
  return (Math.sign(x) * Math.round((Math.abs(x) + Number.EPSILON) * f)) / f;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function kTier(cfg: SiteKpiConfig, contractValue: number | null) {
  if (!isNum(contractValue)) return null;
  const tiers = [...cfg.kTiers].sort((a, b) => a.min - b.min);
  let hit = tiers[0];
  for (const t of tiers) if (t.exclusive ? contractValue > t.min : contractValue >= t.min) hit = t;
  return hit;
}

export function classify(cfg: SiteKpiConfig, a: number | null) {
  if (!isNum(a)) return null;
  for (const g of [...cfg.grading].sort((x, y) => y.min - x.min)) if (a >= g.min) return g.label;
  return cfg.fallback;
}

/** Điểm 1 tiêu chí TC3 */
export function scoreCriterion(c: SiteKpiCriterion, v: NumOrNa, ctx: { iv1a: number | null; contractCount: number | null }): NumOrNa {
  if (v === null || v === undefined) return 0; // V8 v02: ô để trống → tiêu chí đó 0 điểm
  if (v === "NA") return "NA";
  switch (c.method) {
    case "CL": return xround(v > c.target ? 0 : c.maxScore, 2);
    case "HM": return xround(v <= c.target ? c.maxScore * (1 - v / (c.target + 1)) : 0, 2);
    case "TL": return xround(c.maxScore * Math.min(v / c.target, 1), 2);
    case "LZ": {
      const base = v <= c.target ? 1 : Math.max(0, (c.target + 0.1 - v) / 0.1);
      const enough = (ctx.iv1a ?? 0) < (ctx.contractCount ?? 0) ? 0 : 1; // thiếu số liệu HĐ nào trong cụm → 0 điểm
      return xround(c.maxScore * base * enough, 2);
    }
  }
}

export type StageResult = {
  /** Các mục chưa nhập (mã) — rỗng = đã nhập đủ */
  missing: string[];
  kTier: { label: string; k: number } | null;
  kApplied: number | null;
  tc1: number | null;
  penaltyRate: number | null;
  /** Mục 4.2 (0..max42) hoặc "NA" khi không bị phạt */
  tc2m42: NumOrNa;
  items: Record<string, NumOrNa>;
  groups: Record<string, NumOrNa>;
  tc3Sum: number | null;
  tc3: number | null;
  /** Quy đổi theo tỷ trọng (bước 5 phiếu) — TC2 tạm chưa gồm mục 4.1 */
  tc1w: number | null; tc2wTemp: number | null; tc3w: number | null;
  aTemp: number | null;
  classTemp: string | null;
  flags: string[];
  /** V18: TC1 "Không áp dụng" (cụm không ký cam kết) · điểm TC2 (thang 100) · kết quả xét */
  tc1Na?: boolean;
  tc1Ratio?: number | null;
  tc2m24?: number;
  tc2?: number;
  result?: string;
  /** Cột BCH tự đánh giá: tiêu chí Tiêu chí 03 có số thực tế nhưng thiếu diễn giải → chỉ tính 50% số điểm đạt */
  halfNote?: string[];
};

/** Cột BCH tự đánh giá (Cấp 1): Tiêu chí 03 phải có cả số thực tế + diễn giải mới đủ điểm; thiếu diễn giải → 50% điểm đạt */
export const NOTE_HALF = 0.5;
export type StageOpts = { noteRule?: boolean };

/** Tính 1 cột phiếu (BCH / BKS / BLĐ) */
export function computeStage(cfg: SiteKpiConfig, inp: SiteKpiInput, opts: StageOpts = {}): StageResult {
  if (cfg.v18) return computeStageV18(cfg, cfg.v18, inp, opts);
  const missing: string[] = [];
  const need = (code: string, v: unknown) => { if (v === null || v === undefined || v === "") missing.push(code); };
  need("1.4", inp.contractCount); need("1.5", inp.contractValue); need("2.1", inp.plan); need("2.2", inp.actualSL);
  need("3.1", inp.slCum); need("3.2", inp.penalty); need("3.3", inp.unresolved);
  const tier = kTier(cfg, inp.contractValue);
  const items: Record<string, NumOrNa> = {};
  for (const c of cfg.criteria) {
    const raw = inp.values[c.code] ?? null;
    const v: NumOrNa = raw === "NA" && !c.allowNa ? null : raw;
    if (v === null) missing.push(c.code);
    items[c.code] = scoreCriterion(c, v, inp);
  }
  const hasLZ = cfg.criteria.some((c) => c.method === "LZ");
  if (hasLZ) need("IV.1a", inp.iv1a);
  const groups: Record<string, NumOrNa> = {};
  for (const g of cfg.groups) {
    const cs = cfg.criteria.filter((c) => c.group === g.code);
    if (cs.length && cs.every((c) => items[c.code] === "NA")) { groups[g.code] = "NA"; continue; }
    const scored = cs.filter((c) => isNum(items[c.code]));
    const denom = cs.filter((c) => items[c.code] !== "NA").reduce((a, c) => a + c.maxScore, 0);
    groups[g.code] = denom > 0 ? xround((scored.reduce((a, c) => a + (items[c.code] as number), 0) / denom) * g.max, 2) : null;
  }
  // V8 v02: luôn tính (ô trống = 0 điểm); danh sách "missing" vẫn giữ để nhắc nhập đủ trước khi gửi
  const live = cfg.groups.filter((g) => groups[g.code] !== "NA");
  const denomG = live.reduce((a, g) => a + g.max, 0);
  const tc3Sum: number | null = denomG > 0 ? xround((live.reduce((a, g) => a + (isNum(groups[g.code]) ? (groups[g.code] as number) : 0), 0) / denomG) * 100, 2) : null;
  const resetK = cfg.criteria.some((c) => c.resetK && isNum(inp.values[c.code]) && (inp.values[c.code] as number) > 0);
  // Chưa nhập giá trị HĐ → K của bậc thấp nhất (V8 v02: K_NHO)
  const baseK = tier?.k ?? [...cfg.kTiers].sort((a, b) => a.min - b.min)[0]?.k ?? 1;
  const kApplied = resetK ? 1 : baseK;
  const tc3 = isNum(tc3Sum) && isNum(kApplied) ? xround(Math.min(100, tc3Sum * kApplied), 2) : null;
  const tc1 = isNum(inp.actualSL) && isNum(inp.plan) && inp.plan > 0 ? xround(Math.min(100, (100 * inp.actualSL) / inp.plan), 2) : 0;
  const penaltyRate = isNum(inp.penalty) && isNum(inp.slCum) && inp.slCum > 0 ? inp.penalty / (inp.slCum * 1000) : null;
  const tc2m42: NumOrNa = !isNum(inp.penalty) || !isNum(inp.unresolved) ? null
    : inp.penalty === 0 ? "NA" : xround(cfg.tc2.max42 * (1 - Math.min(1, inp.unresolved / inp.penalty)), 2);
  const w = cfg.weights;
  const tc1w = isNum(tc1) ? xround((tc1 * w.tc1) / 100, 1) : null;
  const tc2wTemp = tc2m42 === null ? null : tc2m42 === "NA" ? w.tc2 : xround((tc2m42 * w.tc2) / 100, 1);
  const tc3w = isNum(tc3) ? xround((tc3 * w.tc3) / 100, 1) : null;
  const aTemp = xround((tc1w ?? 0) + (tc2wTemp ?? 0) + (tc3w ?? 0), 1);
  const flags: string[] = [];
  for (const c of cfg.criteria) {
    const v = inp.values[c.code];
    if (!isNum(v)) continue;
    if (c.method === "CL" && v > 0) flags.push(c.code);
    if (c.method === "HM" && v > cfg.hmFlagMultiplier * c.target) flags.push(`${c.code} (vượt ${cfg.hmFlagMultiplier}×HM)`);
  }
  return { missing, kTier: tier ? { label: tier.label, k: tier.k } : null, kApplied, tc1, penaltyRate, tc2m42, items, groups, tc3Sum, tc3, tc1w, tc2wTemp, tc3w, aTemp, classTemp: classify(cfg, aTemp), flags };
}

/** noCommit: cụm không ký cam kết sản lượng (Tiêu chí 01 Không áp dụng) — không xét thi đua, không xếp hạng trong năm */
export const SITE_KQ = { none: "Chưa đánh giá", pending: "Chờ Ban Lãnh đạo xem xét", noCommit: "Chưa được xét trong năm nay" } as const;

/** V18 — tái hiện phiếu "5.xx" file KPI_15_cum_CT_BCH_V18 (mục B, C) */
function computeStageV18(cfg: SiteKpiConfig, v: NonNullable<SiteKpiConfig["v18"]>, inp: SiteKpiInput, opts: StageOpts = {}): StageResult {
  const missing: string[] = [];
  const need = (code: string, x: unknown) => { if (x === null || x === undefined || x === "") missing.push(code); };
  if (!inp.noCommit) need("1.1", inp.plan); // cụm không ký cam kết: không cần kế hoạch (Tiêu chí 01 Không áp dụng)
  need("1.2", inp.actualSL); need("2.2", inp.penalty); need("2.3", inp.unresolved);
  const tier = kTier(cfg, inp.contractValue);
  // TC1: tỷ lệ thực hiện / cam kết theo bậc; chưa đạt 100% và giải trình phù hợp → × (1 + thưởng)
  const tc1Na = !!inp.noCommit || !isNum(inp.plan) || inp.plan <= 0;
  const ratio = !tc1Na && isNum(inp.actualSL) ? inp.actualSL / inp.plan! : null;
  if (!tc1Na && isNum(ratio) && ratio < 1 && !inp.explain) missing.push("1.4");
  let tc1: number | null = null;
  if (!tc1Na) {
    const r = isNum(ratio) ? xround(ratio, 10) : 0;
    const band = [...v.tc1Bands].sort((a, b) => a.min - b.min).filter((b) => r >= b.min).pop();
    const base = isNum(ratio) ? xround(band?.score ?? 0, 2) : 0;
    const cap = v.tc1Points ? cfg.weights.tc1 : 100;
    tc1 = isNum(ratio) && ratio < 1 && inp.explain === "Phù hợp" ? Math.min(cap, xround(base * (1 + v.tc1Bonus), 2)) : base;
  }
  /** Theo điểm tỷ trọng: tc1Pts = điểm mốc (+ thưởng); tc1 quy về thang 100 để tổng hợp */
  const tc1Pts = v.tc1Points && tc1 !== null ? tc1 : null;
  if (tc1Pts !== null) tc1 = cfg.weights.tc1 > 0 ? xround((tc1Pts * 100) / cfg.weights.tc1, 4) : 0;
  // TC2: 2.4 tỷ lệ phạt chưa khắc phục / SL hoàn thành · 2.5 tỷ lệ đã khắc phục · 2.6 giải trình đúng hạn
  const sl = inp.actualSL, pen = inp.penalty, un = inp.unresolved;
  const tc2Have = isNum(sl) && isNum(pen) && isNum(un);
  const rate24 = tc2Have && sl! > 0 ? Math.min(un!, pen!) / (sl! * (v.penaltyUnit === "ty" ? 1 : 1000)) : null;
  const m24 = !tc2Have ? 0 : rate24 === null ? (un === 0 ? [...v.b24].sort((a, b) => a.max - b.max)[0].score : 0)
    : xround([...v.b24].sort((a, b) => a.max - b.max).find((b) => xround(rate24 - b.max, 12) <= 0)?.score ?? v.over24, 2);
  const rate25: number | "NA" | null = !isNum(pen) || !isNum(un) ? null : pen === 0 ? "NA" : 1 - Math.min(1, un / pen);
  const m25: NumOrNa = !tc2Have ? 0 : rate25 === null ? 0 : rate25 === "NA" ? "NA"
    : xround(xround(rate25, 10) >= 1 ? [...v.b25].sort((a, b) => b.min - a.min)[0].score : [...v.b25].sort((a, b) => b.min - a.min).find((b) => b.min < 1 && xround(rate25 - b.min, 10) >= 0)?.score ?? (xround(rate25, 10) > 0 ? v.partial25 : v.zero25), 2);
  if (isNum(pen) && pen > 0 && !inp.onTime) missing.push("2.6");
  const tc2 = !tc2Have ? 0 : xround((m25 === "NA" ? (m24 / cfg.tc2.max41) * 100 : m24 + (m25 as number)) * (isNum(pen) && pen > 0 && inp.onTime !== "Có" ? v.lateFactor : 1), 2);
  // TC3
  const items: Record<string, NumOrNa> = {};
  const halfNote: string[] = [];
  for (const c of cfg.criteria) {
    let raw = inp.values[c.code] ?? null;
    if (c.code === v.autoRatio) raw = isNum(inp.actualSL) && inp.actualSL > 0 && isNum(inp.docValue) ? inp.docValue / inp.actualSL : null;
    const x: NumOrNa = raw === "NA" && !c.allowNa ? null : raw;
    if (x === null && c.code !== v.autoRatio) missing.push(c.code);
    if (x === null) { items[c.code] = 0; continue; }
    if (x === "NA") { items[c.code] = "NA"; continue; }
    items[c.code] = c.method === "TL" ? xround(x < v.tlMin ? 0 : c.maxScore * Math.min(x / c.target, 1), 2) : scoreCriterion(c, x, inp);
    // Cột BCH: có số thực tế nhưng thiếu diễn giải → 50% điểm đạt (dòng tự tính IV.5 không áp dụng)
    if (opts.noteRule && c.code !== v.autoRatio && !(inp.notes?.[c.code] ?? "").trim() && isNum(items[c.code])) {
      items[c.code] = xround((items[c.code] as number) * NOTE_HALF, 2);
      halfNote.push(c.code);
    }
  }
  if (cfg.criteria.some((c) => c.method === "LZ")) need("IV.1a", inp.iv1a);
  const groups: Record<string, NumOrNa> = {};
  for (const g of cfg.groups) {
    const cs = cfg.criteria.filter((c) => c.group === g.code);
    if (cs.length && cs.every((c) => items[c.code] === "NA")) { groups[g.code] = "NA"; continue; }
    const denom = cs.filter((c) => items[c.code] !== "NA").reduce((a, c) => a + c.maxScore, 0);
    groups[g.code] = denom > 0 ? xround((cs.reduce((a, c) => a + (isNum(items[c.code]) ? (items[c.code] as number) : 0), 0) / denom) * g.max, 2) : 0;
  }
  const live = cfg.groups.filter((g) => groups[g.code] !== "NA");
  const denomG = live.reduce((a, g) => a + g.max, 0);
  const tc3Sum = denomG > 0 ? xround((live.reduce((a, g) => a + (groups[g.code] as number), 0) / denomG) * 100, 2) : 0;
  const hit = (codes: string[]) => codes.some((code) => isNum(inp.values[code]) && (inp.values[code] as number) > 0);
  const resetK = cfg.criteria.some((c) => c.resetK && isNum(inp.values[c.code]) && (inp.values[c.code] as number) > 0);
  const baseK = xround(Math.min(v.kMax, isNum(inp.contractValue) && inp.contractValue > 0 ? tier?.k ?? 1 : [...cfg.kTiers].sort((a, b) => a.min - b.min)[0]?.k ?? 1), 3);
  const kApplied = resetK ? 1 : baseK;
  const tc3 = xround(Math.min(100, tc3Sum * kApplied), 2);
  const w = cfg.weights;
  const tc1w = tc1Na ? null : tc1Pts !== null ? xround(tc1Pts, 2) : xround(((tc1 ?? 0) * w.tc1) / 100, 1);
  const tc2w = xround((tc2 * w.tc2) / 100, 1);
  const tc3w = xround((tc3 * w.tc3) / 100, 1);
  const total = tc1Na ? xround(((tc2w + tc3w) * 100) / (w.tc2 + w.tc3), 1) : xround((tc1w ?? 0) + tc2w + tc3w, 1);
  const tc3Missing = cfg.criteria.some((c) => c.code !== v.autoRatio && (inp.values[c.code] ?? null) === null);
  const result = tc3Missing ? SITE_KQ.none : inp.noCommit ? SITE_KQ.noCommit : tc1Na || hit(v.noAward) ? cfg.fallback : hit(v.pending) ? SITE_KQ.pending : classify(cfg, total)!;
  const flags: string[] = [];
  for (const c of cfg.criteria) {
    const x = inp.values[c.code];
    if (isNum(x) && c.method === "CL" && x > 0) flags.push(c.code);
  }
  return {
    missing, kTier: tier ? { label: tier.label, k: tier.k } : null, kApplied, tc1: tc1Na ? null : tc1, penaltyRate: rate24, tc2m42: m25, items, groups, tc3Sum, tc3,
    tc1w, tc2wTemp: tc2w, tc3w, aTemp: total, classTemp: result, flags, tc1Na, tc1Ratio: ratio, tc2m24: m24, tc2, result, halfNote,
  };
}

/** Số ô thực tế bên sau sửa so với bên trước (đánh dấu đỏ trên phiếu) */
export function changedCells(cfg: SiteKpiConfig, prev: SiteKpiInput, next: SiteKpiInput) {
  const keys = ["actualSL", "slCum", "penalty", "unresolved", "iv1a"] as const;
  let n = 0;
  const cells: string[] = [];
  const label: Record<(typeof keys)[number], string> = { actualSL: "2.2", slCum: "3.1", penalty: "3.2", unresolved: "3.3", iv1a: "IV.1a" };
  for (const k of keys) if (prev[k] !== null && next[k] !== null && prev[k] !== next[k]) { n++; cells.push(label[k]); }
  for (const c of cfg.criteria) {
    const a = prev.values[c.code] ?? null, b = next.values[c.code] ?? null;
    if (a !== null && b !== null && a !== b) { n++; cells.push(c.code); }
  }
  return { count: n, cells };
}

// ───────── Tổng hợp các cụm (sheet 2) — dùng cột chính thức (BLĐ chốt) ─────────

export type ClusterOfficial = { id: string; order: number; input: SiteKpiInput; stage: StageResult; missingCount: number };
export type ClusterSummary = {
  id: string;
  penaltyRate: number | null; m41: number | null; unresolvedRate: number | "NA" | null; m42: NumOrNa; tc2: number | null; penaltyRank: number | null;
  h: number | null; i: number | null; j: number | null; a: number | null;
  classification: string | null; flag: string;
  /** Hạng xếp loại: theo điểm A cao → thấp, bằng điểm cùng hạng (V8 v02) */
  overallRank: number | null;
  /** Thứ tự hiển thị: hạng, bằng điểm theo thứ tự phiếu */
  order: number | null;
  missingCount: number;
};

export function summarize(cfg: SiteKpiConfig, list: ClusterOfficial[]) {
  const rates = list.map((c) => c.stage.penaltyRate).filter(isNum);
  const avg = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : 0;
  const threshold = avg * cfg.tc2.thresholdCoef;
  const w = cfg.weights;
  const rows: ClusterSummary[] = list.map((c) => {
    if (cfg.v18) {
      const st = c.stage;
      const p = c.input.penalty, u = c.input.unresolved;
      const ur = !isNum(p) || !isNum(u) ? null : p === 0 ? "NA" as const : Math.min(1, u / p);
      return { id: c.id, penaltyRate: st.penaltyRate, m41: st.tc2m24 ?? null, unresolvedRate: ur, m42: st.tc2m42, tc2: st.tc2 ?? null, penaltyRank: null,
        h: st.tc1w, i: st.tc2wTemp, j: st.tc3w, a: st.aTemp, classification: st.result ?? null, flag: st.flags.join("; "), overallRank: null, order: null, missingCount: c.missingCount };
    }
    const rate = c.stage.penaltyRate;
    const m41 = !isNum(rate) ? null : xround(threshold === 0 ? cfg.tc2.max41 : Math.max(0, cfg.tc2.max41 * (1 - rate / threshold)), 2);
    const p = c.input.penalty, u = c.input.unresolved;
    const unresolvedRate = !isNum(p) || !isNum(u) ? null : p === 0 ? "NA" as const : Math.min(1, u / p);
    const m42: NumOrNa = unresolvedRate === null ? null : unresolvedRate === "NA" ? "NA" : xround(cfg.tc2.max42 * (1 - unresolvedRate), 2);
    const tc2 = m41 === null || m42 === null ? null : m42 === "NA" ? xround((m41 / cfg.tc2.max41) * 100, 1) : xround(m41 + m42, 1);
    // V8 v02: thiếu số liệu tính 0 (N() trong Excel) — luôn ra điểm A
    const h = xround(((isNum(c.stage.tc1) ? c.stage.tc1 : 0) * w.tc1) / 100, 1);
    const i = xround(((isNum(tc2) ? tc2 : 0) * w.tc2) / 100, 1);
    const j = xround(((isNum(c.stage.tc3) ? c.stage.tc3 : 0) * w.tc3) / 100, 1);
    const a = xround(h + i + j, 1);
    const flag = c.stage.flags.join("; ");
    return { id: c.id, penaltyRate: rate, m41, unresolvedRate, m42, tc2, penaltyRank: null, h, i, j, a, classification: classify(cfg, a), flag, overallRank: null, order: null, missingCount: c.missingCount };
  });
  const seq = new Map(list.map((c) => [c.id, c.order]));
  // V18: chỉ xếp hạng cụm đã đánh giá và Tiêu chí 01 có áp dụng (sheet 2 cột X)
  const ranked = (r: ClusterSummary) => !cfg.v18 || (r.h !== null && r.classification !== SITE_KQ.none);
  for (const r of rows) {
    if (cfg.v18) {
      if (isNum(r.penaltyRate)) r.penaltyRank = rows.filter((x) => isNum(x.penaltyRate) && (x.penaltyRate as number) < (r.penaltyRate as number)).length + 1;
      if (!ranked(r)) continue;
      const A = r.a ?? -Infinity;
      r.overallRank = 1 + rows.filter((x) => ranked(x) && (x.a ?? -Infinity) > A).length;
      r.order = r.overallRank + rows.filter((x) => ranked(x) && (x.a ?? -Infinity) === A && seq.get(x.id)! < seq.get(r.id)!).length;
      continue;
    }
    if (isNum(r.penaltyRate)) r.penaltyRank = rows.filter((x) => isNum(x.penaltyRate) && (x.penaltyRate as number) < (r.penaltyRate as number)).length + 1;
    const A = r.a ?? -Infinity;
    r.overallRank = 1 + rows.filter((x) => (x.a ?? -Infinity) > A).length;
    r.order = r.overallRank + rows.filter((x) => (x.a ?? -Infinity) === A && seq.get(x.id)! < seq.get(r.id)!).length;
  }
  const valid = rows.map((r) => r.a).filter(isNum);
  return {
    avgPenaltyRate: avg, threshold, rows,
    average: valid.length ? xround(valid.reduce((a, b) => a + b, 0) / valid.length, 1) : null,
    /** Số cụm đạt từ mức thứ 2 của thang trở lên (vd "Tốt trở lên") */
    goodOrBetter: (() => { const sorted = [...cfg.grading].sort((x, y) => y.min - x.min); const m = sorted[Math.min(1, sorted.length - 1)].min; return rows.filter((r) => isNum(r.a) && r.a >= m).length; })(),
    flagged: rows.filter((r) => r.flag).length,
    /** Số phiếu đã nhập đủ (không còn mục trống) */
    complete: rows.filter((r) => r.missingCount === 0).length,
  };
}
