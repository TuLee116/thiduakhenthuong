/**
 * KPI TẬP THỂ KHỐI / PHÒNG / BAN văn phòng (mẫu "KPI Phòng ban 7 Khối" v03) — bộ tiêu chí + công thức tính điểm.
 *  - Mỗi Khối 1 phiếu, 3 cột: Khối tự đánh giá → BKS đánh giá → Ban lãnh đạo chốt (Ban Kiểm soát: tự đánh giá → Ban lãnh đạo).
 *  - Tổng điểm (thang 100) = Tiêu chí 1 (25) + Tiêu chí 2 (65) + Tiêu chí 3 (10); điểm mỗi dòng = % đạt × trọng số.
 *    Có N/A (chỉ BKS / Ban lãnh đạo ghi): Tổng = điểm đạt ÷ trọng số các tiêu chí được chấm × 100 (làm tròn 0,1).
 *  - Kết quả: vi phạm điều kiện khống chế → Không xét thi đua tập thể; còn lại ≥ ngưỡng → Được xét thi đua, dưới ngưỡng → Không.
 * Công thức khớp cột Điểm của file Excel gốc (xem tests/block-kpi.test.ts — đối chiếu từng ô với số Excel tính sẵn).
 */
import { z } from "zod";

export const BLOCK_METHODS = ["D2", "BT", "TT", "KT1", "TN", "TMIN", "KH", "KHT", "CN1", "BC"] as const;
export type BlockMethod = (typeof BLOCK_METHODS)[number];
/** Nhóm tiêu chí (tỷ lệ đạt theo nhóm ở bảng tổng hợp) */
export const BLOCK_GROUPS = { TT: "Trọng tâm", AT: "An toàn", CL: "Chất lượng", TD: "Tiến độ", HQ: "Hiệu quả", BC: "Bình chọn" } as const;

const criterionSchema = z.object({
  code: z.string(),
  part: z.number().int().min(1).max(3),
  group: z.enum(["TT", "AT", "CL", "TD", "HQ", "BC"]),
  name: z.string(),
  unit: z.string(),
  /** Định mức hiển thị (KH: lấy theo kế hoạch năm của đợt) */
  normText: z.string().nullable(),
  /** Định mức tính điểm (tỷ lệ dạng thập phân khi pct) — KH, BC: null */
  norm: z.number().nullable(),
  weight: z.number().positive(),
  method: z.enum(BLOCK_METHODS),
  /** Nhập dạng % (lưu thập phân: 92% = 0.92) */
  pct: z.boolean(),
  /** Cách tính điểm (cột Công thức tính điểm) */
  rule: z.string(),
  /** Cách nhập (ghi chú ô nhập của file gốc) */
  hint: z.string().nullable(),
  /** KT1: dòng phụ số mốc đường găng bị trễ (trừ thêm khi vượt số mốc cho phép) */
  gang: z.object({ name: z.string(), unit: z.string(), hint: z.string().nullable() }).optional(),
  /** KHT (v04): tỷ lệ tự tính = dòng 1b ÷ dòng 1a (số dự án đúng hạn ÷ số dự án có mốc) */
  kht: z.object({ a: z.object({ name: z.string(), unit: z.string(), hint: z.string().nullable() }), b: z.object({ name: z.string(), unit: z.string(), hint: z.string().nullable() }) }).optional(),
});
export type BlockCriterion = z.infer<typeof criterionSchema>;

const unitSchema = z.object({
  /** Mã sheet gốc (8.01 … 8.07) */
  key: z.string(),
  /** Mã Khối/Ban trong hệ thống (Tổ chức → Khối/Ban) */
  blockCode: z.string(),
  name: z.string(),
  criteria: z.array(criterionSchema).min(1),
  dkkc: z.array(z.object({ code: z.string(), text: z.string(), hint: z.string().nullable() })),
  /** Tiêu chí 1 theo kế hoạch năm (quản trị nhập khi cấu hình đợt) */
  plan: z.object({ label: z.string(), example: z.number().nullable() }).optional(),
  /** Ban Kiểm soát: tự đánh giá → Ban lãnh đạo (không qua cột BKS) */
  skipBks: z.boolean().optional(),
});
export type BlockUnit = z.infer<typeof unitSchema>;

export const blockKpiConfigSchema = z.object({
  code: z.string(),
  name: z.string(),
  params: z.object({
    /** Tỷ lệ thuận / nghịch: mỗi 1% thiếu (vượt) định mức trừ bao nhiêu % điểm */
    stepDeduct: z.number(),
    /** Bậc thang: vượt 1 lần còn / vượt 2 lần còn */
    bac1: z.number(), bac2: z.number(),
    /** Theo kế hoạch: dưới khSan 0 điểm, từ khDu đủ điểm, ở giữa tăng đều */
    khSan: z.number(), khDu: z.number(),
    /** Kỹ thuật TC1: số mốc đường găng trễ được phép / mức trừ thêm */
    gangSo: z.number(), gangTru: z.number(),
    /** Bình chọn: tỷ lệ dưới mức này Tiêu chí 3 không có điểm */
    bcSan: z.number(),
    /** Ngưỡng điểm được xét thi đua */
    threshold: z.number(),
    /** 4 = công thức file v04 (Final); thiếu = v03 */
    version: z.number().optional(),
    /** v04 — Theo kế hoạch: bước bậc (0,05 = 5%) */
    khBuoc: z.number().optional(),
    /** v04 — Tỷ lệ ≤ mục tiêu: vượt mục tiêu đến mức này (điểm %) thì 0 điểm, ở giữa giảm đều */
    gtHet: z.number().optional(),
    /** v04 — Bình chọn: 1 phiếu Tốt tính bằng (Xuất sắc = 1) */
    bcTot: z.number().optional(),
    /** v08 — tỷ lệ dưới mức này 0 điểm (TT, KT1) · bậc Tiêu chí 01 (KH, KHT) · điểm theo xếp hạng bình chọn · thang xét */
    tlMin: z.number().optional(),
    tc1Bands: z.array(z.object({ min: z.number(), score: z.number() })).optional(),
    rankScores: z.array(z.object({ rank: z.number().int(), score: z.number() })).optional(),
    grades: z.array(z.object({ label: z.string(), min: z.number() })).optional(),
  }),
  labels: z.object({ self: z.string(), bks: z.string(), lead: z.string(), pass: z.string(), fail: z.string(), dkkc: z.string(), pending: z.string().optional() }),
  parts: z.array(z.object({ no: z.number(), name: z.string(), weight: z.number() })),
  units: z.array(unitSchema).min(1),
});
export type BlockKpiConfig = z.infer<typeof blockKpiConfigSchema>;

export type BlockValue = number | "N/A" | null;
const valueSchema = z.union([z.number().min(0).max(1e9), z.literal("N/A"), z.null()]);
export const blockKpiInputSchema = z.object({
  values: z.record(z.string(), valueSchema).default({}),
  /** Diễn giải / mô tả (tử số, mẫu số, số chứng từ) — cột tự đánh giá; BKS / Ban lãnh đạo ghi căn cứ điều chỉnh */
  notes: z.record(z.string(), z.string().trim().max(1000)).default({}),
  /** KT1: số mốc đường găng bị trễ */
  gang: z.number().int().min(0).max(1000).nullable().optional(),
  /** KHT: 1a số dự án có mốc trong năm, 1b số dự án đúng hạn */
  kht: z.object({ a: z.number().int().min(0).max(100000).nullable(), b: z.number().int().min(0).max(100000).nullable() }).nullable().optional(),
  /** Điều kiện khống chế: số vụ có kết luận bằng văn bản */
  dkkc: z.record(z.string(), z.number().int().min(0).max(1000).nullable()).default({}),
  /** Bình chọn (Tiêu chí 3): số phiếu Xuất sắc, Tốt, tổng phiếu — tỷ lệ tự tính vào ô Tiêu chí 3 */
  votes: z.object({ xs: z.number().int().min(0), tot: z.number().int().min(0), total: z.number().int().min(0) }).nullable().optional(),
});
export type BlockKpiInput = z.infer<typeof blockKpiInputSchema>;
export const emptyBlockInput = (): BlockKpiInput => ({ values: {}, notes: {}, dkkc: {} });

const r2 = (x: number) => Math.round(x * 100 + Number.EPSILON * 100) / 100;
const r1 = (x: number) => Math.round(x * 10 + Number.EPSILON * 10) / 10;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const isV4 = (cfg: Pick<BlockKpiConfig, "params">) => (cfg.params.version ?? 3) >= 4;

/** Tỷ lệ bình chọn, 4 chữ số.
 *  v03: (Xuất sắc + Tốt) ÷ tổng phiếu (tối đa 100%) — tổng 0: N/A.
 *  v04: (Xuất sắc + bcTot × Tốt) ÷ số cán bộ đã bình chọn — số cán bộ 0 hoặc phiếu vượt số cán bộ: chưa có (trống). */
export function voteRatio(v: { xs: number; tot: number; total: number } | null | undefined, params?: BlockKpiConfig["params"]): number | "N/A" | null {
  if (!v) return null;
  // v08: điểm phiếu quy đổi = Xuất sắc + bcTot × Tốt (xếp hạng giữa các Khối ở bước tính điểm)
  if (params && (params.version ?? 3) >= 8) return Math.round((v.xs + (params.bcTot ?? 0.8) * v.tot) * 100) / 100;
  if (params && (params.version ?? 3) >= 4) {
    if (!(v.total > 0) || v.xs + v.tot > v.total) return null;
    return Math.round(((v.xs + (params.bcTot ?? 0.8) * v.tot) / v.total) * 10000) / 10000;
  }
  if (!v.total) return "N/A";
  return Math.round(Math.min(1, (v.xs + v.tot) / v.total) * 10000) / 10000;
}

/** KHT: tỷ lệ = 1b ÷ 1a (tối đa 100%); 1a = 0 → N/A; thiếu số → trống */
export function khtRatio(k: BlockKpiInput["kht"]): number | "N/A" | null {
  if (!k || !isNum(k.a) || !isNum(k.b)) return null;
  if (k.a === 0) return "N/A";
  return Math.min(1, k.b / k.a);
}

/** Theo kế hoạch (v04): dưới khSan: 0; từ khSan đến dưới 100% theo bậc khBuoc (làm tròn xuống); từ 100%: đủ */
const khStep = (p: BlockKpiConfig["params"], r: number) => (r >= 1 ? 1 : r < p.khSan ? 0 : Math.floor(Math.round((r / (p.khBuoc ?? 0.05)) * 1e6) / 1e6) * (p.khBuoc ?? 0.05));

const isV8 = (cfg: Pick<BlockKpiConfig, "params">) => (cfg.params.version ?? 3) >= 8;
/** LOOKUP(ROUND(r,10), mốc, điểm) của Excel: bậc lớn nhất có mốc ≤ r */
const band = (bands: { min: number; score: number }[], r: number) => [...bands].sort((a, b) => a.min - b.min).filter((b) => Math.round(r * 1e10) / 1e10 >= b.min).pop()?.score ?? 0;
/** Xếp hạng điểm phiếu: 1 + số Khối có điểm phiếu cao hơn */
export const voteRank = (points: number, all: (number | null | undefined)[]) => 1 + all.filter((x) => typeof x === "number" && x > points).length;

/** % đạt (0..1) theo công thức file V08 — khớp từng ô cột Điểm */
function achieveV8(cfg: BlockKpiConfig, c: BlockCriterion, v: number, plan: number | null, gang?: number | null, rank?: number | null): number {
  const p = cfg.params, N = c.norm ?? 0, min = p.tlMin ?? 0.7;
  const bands = p.tc1Bands ?? [], bmax = Math.max(1, ...bands.map((b) => b.score));
  const div = (a: number, b: number) => (b === 0 ? NaN : a / b);
  let f: number;
  switch (c.method) {
    case "D2": f = v > N ? 0 : 1; break;
    case "BT": f = v <= N ? 1 - v / (N + 1) : 0; break;
    case "TT": f = v < min ? 0 : Math.max(0, Math.min(div(v, N), 1)); break;
    case "KT1": f = Math.max(0, (v < min ? 0 : Math.min(div(v, N), 1)) - (isNum(gang) && gang > p.gangSo ? p.gangTru : 0)); break;
    case "TMIN": f = Math.min(div(v, N), 1); break;
    case "TN": f = v <= N ? 1 : Math.max(0, 1 - (v - N) / (p.gtHet ?? 0.1)); break;
    case "KH": f = !isNum(plan) || plan <= 0 ? 0 : band(bands, v / plan) / bmax; break;
    case "KHT": f = band(bands, v) / bmax; break;
    case "BC": { const rs = p.rankScores ?? [], rmax = Math.max(1, ...rs.map((x) => x.score)); const r = rank ?? 1; f = ([...rs].sort((a, b) => a.rank - b.rank).filter((x) => x.rank <= r).pop()?.score ?? 0) / rmax; break; }
    case "CN1": f = v >= 1 ? 1 : v < 0.5 ? 0 : 1 - 1.5 * (1 - v); break;
  }
  return Number.isFinite(f) ? Math.max(0, f) : 0;
}

/** % đạt (0..1) theo công thức file v04 — khớp từng ô cột Điểm */
function achieveV4(cfg: BlockKpiConfig, c: BlockCriterion, v: number, plan: number | null, gang?: number | null): number {
  const p = cfg.params, N = c.norm ?? 0;
  const div = (a: number, b: number) => (b === 0 ? NaN : a / b); // Excel IFERROR(…, 0)
  let f: number;
  switch (c.method) {
    case "D2": f = v > N ? 0 : 1; break;
    case "BT": f = v <= N ? 1 - v / (N + 1) : 0; break;
    case "TT": f = Math.max(0, Math.min(div(v, N), 1)); break;
    case "KT1": f = Math.max(0, Math.min(div(v, N), 1) - (isNum(gang) && gang > p.gangSo ? p.gangTru : 0)); break;
    case "TMIN": f = Math.min(div(v, N), 1); break;
    case "TN": f = v <= N ? 1 : Math.max(0, 1 - (v - N) / (p.gtHet ?? 0.1)); break;
    case "KH": f = !isNum(plan) || plan <= 0 ? 0 : khStep(p, v / plan); break;
    case "KHT": f = khStep(p, v); break;
    case "BC": f = v < p.bcSan ? 0 : Math.min(v, 1); break;
    case "CN1": f = v >= 1 ? 1 : v < 0.5 ? 0 : 1 - 1.5 * (1 - v); break;
  }
  return Number.isFinite(f) ? Math.max(0, f) : 0;
}

/** % đạt (0..1) của 1 tiêu chí theo cách quy đổi — khớp công thức cột Điểm của file gốc */
export function achieve(cfg: BlockKpiConfig, c: BlockCriterion, v: number, plan: number | null, gang?: number | null, rank?: number | null): number {
  if (isV8(cfg)) return achieveV8(cfg, c, v, plan, gang, rank);
  if (isV4(cfg)) return achieveV4(cfg, c, v, plan, gang);
  const p = cfg.params, N = c.norm ?? 0;
  let f: number;
  switch (c.method) {
    case "D2": f = v === 0 ? 1 : 0; break;
    case "BT": f = v <= N ? 1 : v <= N + 1 ? p.bac1 : v <= N + 2 ? p.bac2 : 0; break;
    case "TT": case "KT1": f = v >= N ? 1 : Math.max(0, 1 - p.stepDeduct * (N - v)); break;
    case "TN": f = v <= N ? 1 : Math.max(0, 1 - p.stepDeduct * (v - N)); break;
    case "TMIN": f = N > 0 ? Math.min(1, v / N) : 0; break;
    case "KH": {
      if (!isNum(plan) || plan <= 0) { f = 0; break; }
      const r = v / plan;
      f = r >= p.khDu ? 1 : r < p.khSan ? 0 : (r - p.khSan) / (p.khDu - p.khSan);
      break;
    }
    case "CN1": f = v >= 1 ? 1 : v < 0.5 ? 0 : 1 - 1.5 * (1 - v); break;
    case "KHT": f = khStep(p, v); break;
    case "BC": f = v < p.bcSan ? 0 : v; break;
  }
  f = Math.max(0, f);
  // Kỹ thuật TC1: trễ quá số mốc đường găng cho phép → trừ thêm
  if (c.method === "KT1" && isNum(gang) && gang > p.gangSo) f = Math.max(0, f - p.gangTru);
  return f;
}

export type BlockResult = {
  /** Điểm từng tiêu chí ("NA" = không chấm, loại khỏi mẫu số) */
  items: Record<string, number | "NA">;
  /** Điểm theo Tiêu chí 1 / 2 / 3 */
  parts: Record<number, number>;
  /** Tỷ lệ đạt theo nhóm (điểm đạt ÷ trọng số được chấm) */
  groups: Record<string, number | null>;
  /** Trọng số các tiêu chí ghi N/A */
  naWeight: number;
  /** Tổng điểm thang 100 (có N/A thì quy đổi) */
  total: number;
  /** Dòng điều kiện khống chế vi phạm */
  violations: string[];
  result: string;
  eligible: boolean;
  /** Ô chưa nhập */
  missing: string[];
  /** v04: còn ô trống → "Chưa đánh giá" (không xếp hạng) */
  pending?: boolean;
  /** v08 — xếp hạng điểm phiếu bình chọn giữa các Khối */
  voteRank?: number | null;
};

/** Tính 1 cột (tự đánh giá / BKS / Ban lãnh đạo) */
export function computeBlock(cfg: BlockKpiConfig, unit: BlockUnit, inp: BlockKpiInput, plan: number | null, ctx: { votePoints?: (number | null | undefined)[] } = {}): BlockResult {
  let voteRk: number | null = null;
  const items: Record<string, number | "NA"> = {};
  const parts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
  const gp: Record<string, { pts: number; w: number; n: number }> = {};
  const missing: string[] = [];
  let earned = 0, naWeight = 0;
  const all = unit.criteria.reduce((s, c) => s + c.weight, 0);
  for (const c of unit.criteria) {
    // KHT: tỷ lệ tự tính từ 2 dòng 1a, 1b (BKS / Ban lãnh đạo ghi N/A ở ô tỷ lệ thì giữ N/A)
    const v = c.method === "KHT" && inp.values[c.code] !== "N/A" ? khtRatio(inp.kht) : inp.values[c.code];
    if (c.kht) { if (!isNum(inp.kht?.a)) missing.push(`${c.code}a`); if (!isNum(inp.kht?.b)) missing.push(`${c.code}b`); }
    if (v === "N/A") { items[c.code] = "NA"; naWeight += c.weight; continue; }
    if (c.method === "BC" && isV8(cfg) && isNum(v)) voteRk = voteRank(v, ctx.votePoints ?? [v]);
    const pts = isNum(v) ? r2(achieve(cfg, c, v, plan, inp.gang, c.method === "BC" ? voteRk : null) * c.weight) : 0;
    if (!isNum(v) && !c.kht) missing.push(c.code);
    if (c.gang && !isNum(inp.gang)) missing.push(`${c.code}a`);
    items[c.code] = pts;
    earned += pts;
    parts[c.part] = r2(parts[c.part] + pts);
    gp[c.group] = { pts: (gp[c.group]?.pts ?? 0) + pts, w: (gp[c.group]?.w ?? 0) + c.weight, n: (gp[c.group]?.n ?? 0) + (isNum(v) ? 1 : 0) };
  }
  // Nhóm chưa nhập ô nào (vd bình chọn chưa có số phiếu) → chưa có tỷ lệ
  const groups = Object.fromEntries(Object.keys(BLOCK_GROUPS).map((g) => [g, gp[g] && gp[g].w > 0 && gp[g].n > 0 ? Math.round((gp[g].pts / gp[g].w) * 10000) / 10000 : null]));
  const denom = all - naWeight;
  const total = denom <= 0 ? 0 : r1((earned / denom) * 100);
  const violations: string[] = [];
  for (const d of unit.dkkc) {
    const n = inp.dkkc[d.code];
    if (!isNum(n)) missing.push(d.code);
    else if (n > 0) violations.push(d.code);
  }
  // v04: cột chưa nhập đủ → "Chưa đánh giá" (không xếp hạng); không còn điều kiện khống chế
  const pending = isV4(cfg) && missing.length > 0;
  const eligible = !pending && !violations.length && total >= cfg.params.threshold;
  if (isV8(cfg)) {
    // V08: Tiêu chí 01 Không áp dụng → Không được xét; còn lại theo thang Xuất sắc / Tốt
    const tc1Na = unit.criteria.filter((c) => c.part === 1).every((c) => items[c.code] === "NA");
    const g = [...(cfg.params.grades ?? [])].sort((a, b) => b.min - a.min).find((x) => total >= x.min);
    const ok = !pending && !tc1Na && !!g;
    return { items, parts, groups, naWeight, total, violations, result: pending ? (cfg.labels.pending ?? "Chưa đánh giá") : ok ? g!.label : cfg.labels.fail, eligible: ok, missing, pending, voteRank: voteRk };
  }
  const result = pending ? (cfg.labels.pending ?? "Chưa đánh giá") : violations.length ? cfg.labels.dkkc : eligible ? cfg.labels.pass : cfg.labels.fail;
  return { items, parts, groups, naWeight, total, violations, result, eligible, missing, pending };
}

/** Ô bên sau điều chỉnh so với bên trước (giá trị tiêu chí, số mốc đường găng, điều kiện khống chế) */
export function blockChanged(unit: BlockUnit, a: BlockKpiInput | null, b: BlockKpiInput | null): string[] {
  if (!a || !b) return [];
  const out: string[] = [];
  const same = (x: unknown, y: unknown) => String(x ?? "") === String(y ?? "");
  for (const c of unit.criteria) {
    if (!same(a.values[c.code], b.values[c.code])) out.push(c.code);
    if (c.gang && !same(a.gang, b.gang)) out.push(`${c.code}a`);
    if (c.kht) { if (!same(a.kht?.a, b.kht?.a)) out.push(`${c.code}a`); if (!same(a.kht?.b, b.kht?.b)) out.push(`${c.code}b`); }
  }
  for (const d of unit.dkkc) if (!same(a.dkkc[d.code], b.dkkc[d.code])) out.push(d.code);
  return out;
}

/** Định mức hiển thị (KH theo kế hoạch năm của đợt) */
export function normLabel(c: BlockCriterion, plan: number | null, unit?: BlockUnit) {
  if (c.method !== "KH") return c.normText ?? "—";
  return isNum(plan) && plan > 0 ? `Bằng ${unit?.plan?.label.toLowerCase() ?? "kế hoạch năm"}: ${plan.toLocaleString("vi-VN")} ${c.unit.toLowerCase()}` : "Chưa có kế hoạch (quản trị nhập khi cấu hình đợt)";
}
