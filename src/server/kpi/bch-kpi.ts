/**
 * KPI CÁ NHÂN BAN CHỈ HUY CÔNG TRƯỜNG (33 chức danh) — tính điểm thuần, khớp file KPI_ca_nhan_BCH_B4_v04.
 *  - Người đánh giá cấp 1 nhập Thực tế + Diễn giải → BKS duyệt (điểm chính thức).
 *  - Ô Thực tế trống: 0 điểm · thiếu Diễn giải: 50% điểm · N/A không ghi lý do: 0 điểm.
 *  - Tiêu chí N/A: chia trọng số cho tiêu chí còn lại cùng nhóm; nhóm toàn N/A: chia cho các nhóm còn lại.
 *  - ĐKKC: nhóm vi phạm = 0; tổng điểm tối đa 64 (An toàn, Chất lượng) hoặc 74 (Tiến độ, Hiệu quả).
 *  - Xét thi đua: theo xếp loại; không xét nếu vi phạm ĐKKC, lỗi KPI công trình (I.1, II.1, IV.3, IV.5),
 *    hoặc cấp quản lý cụm thuộc cụm xếp loại "Cần cải thiện".
 */
import { z } from "zod";
import { xround } from "./site-kpi";

export const BCH_GROUPS = ["I", "II", "III", "IV"] as const;
export type BchGroup = (typeof BCH_GROUPS)[number];

const criterionSchema = z.object({
  no: z.number().int(),
  group: z.enum(BCH_GROUPS),
  name: z.string(),
  unit: z.string().nullable(),
  /** Định mức / mục tiêu: số, hoặc "Đạt" (tiêu chí Đạt/Không đạt) */
  norm: z.union([z.number(), z.string()]).nullable(),
  /** Phụ trách nhiều dự án (GĐĐH, TBP ATLĐ khu vực): định mức = định mức 1 dự án × số dự án (mục 1.10) */
  normPerProject: z.number().optional(),
  /** Trọng số (%) trong phiếu */
  weight: z.number().min(0),
  /** COUNT: đếm lỗi theo định mức · ZERO: lỗi nghiêm trọng (định mức 0) · RATIO: tỷ lệ/sản lượng ≥ mục tiêu ·
   *  DOWN: càng thấp càng tốt, về 0 tại zeroAt · PASS: Đạt / Không đạt */
  method: z.enum(["COUNT", "ZERO", "RATIO", "DOWN", "PASS", "LOI", "NT", "TTP", "KH", "DTCP", "TN", "DAT"]),
  allowNa: z.boolean(),
  /** Giá trị vượt mức này = 0 điểm (vd tỷ lệ > 100% là nhập sai) */
  maxValue: z.number().nullable().optional(),
  /** DOWN: giá trị mà tại đó điểm về 0 */
  zeroAt: z.number().optional(),
  /** Dòng phụ (vd "6a – trong đó sự cố nghiêm trọng"): để trống hoặc > 0 thì tiêu chí = 0 */
  sub: z.object({ code: z.string(), name: z.string(), unit: z.string().nullable() }).optional(),
  hint: z.string().optional(),
});
export type BchCriterion = z.infer<typeof criterionSchema>;

const titleSchema = z.object({
  no: z.number().int(),
  sheet: z.string().optional(),
  name: z.string(),
  section: z.string(),
  grade: z.string(),
  /** Người đánh giá cấp 1 (theo quy chế, mô tả) */
  assessor: z.string(),
  /** Cấp quản lý cụm: áp dụng điều kiện xếp loại cụm khi xét thi đua */
  clusterManager: z.boolean(),
  /** Mục nhập "số dự án" (1.10) — có ở chức danh phụ trách nhiều dự án */
  projects: z.object({ code: z.string(), label: z.string() }).optional(),
  groups: z.array(z.object({ code: z.enum(BCH_GROUPS), name: z.string() })),
  criteria: z.array(criterionSchema).min(1),
  /** Mã ĐKKC áp cho từng nhóm (vd AT2, CL1…) */
  dkkc: z.record(z.string(), z.string().nullable()),
});
export type BchTitle = z.infer<typeof titleSchema>;

export const bchConfigSchema = z.object({
  code: z.string(),
  name: z.string(),
  /** B5 (file v02) không có thang xếp loại: rỗng → chỉ tổng điểm thang 100 */
  grading: z.array(z.object({ label: z.string(), min: z.number(), award: z.boolean() })),
  fallback: z.string(),
  dkkcCap: z.record(z.string(), z.number()),
  dkkc: z.record(z.string(), z.object({ content: z.string(), effect: z.string() })),
  titles: z.array(titleSchema).min(1),
  /** B5: 7 cách tính mới (LOI, NT, TTP, KH, DTCP, TN, DAT), không có quy tắc thiếu diễn giải 50% và ĐKKC */
  formula: z.enum(["B4", "B5"]).optional(),
});
export type BchConfig = z.infer<typeof bchConfigSchema>;

export type BchValue = number | string | null; // số · "Đạt"/"Không đạt" · "N/A" · null = chưa nhập
export type BchInput = {
  /** Thực tế theo số thứ tự tiêu chí */
  values: Record<string, BchValue>;
  /** Diễn giải / mô tả (của người đánh giá cấp 1 — BKS dùng chung) */
  notes: Record<string, string>;
  /** Dòng phụ (vd 6a) theo số thứ tự tiêu chí cha */
  subs?: Record<string, number | null>;
  /** Số dự án điều hành / quản lý trong kỳ (mục 1.10) */
  projects?: number | null;
  /** B5 — kế hoạch / chỉ số giao của tiêu chí KH (theo số thứ tự tiêu chí) */
  plans?: Record<string, number | null>;
};
export type BchDkkc = { I?: boolean; II?: boolean; III?: boolean; IV?: boolean; /** Lỗi KPI công trình I.1, II.1, IV.3, IV.5 */ LT?: boolean };

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isNA = (v: unknown) => typeof v === "string" && v.trim().toUpperCase() === "N/A";

/** B5 — điểm 1 tiêu chí theo sheet 1.2 "Cách tính điểm" (không phụ thuộc diễn giải) */
export function scoreBchB5(c: BchCriterion, v: BchValue, sub?: number | null, projects?: number | null, plan?: number | null): number | "NA" {
  if (v === null || v === undefined || v === "") return 0;
  if (isNA(v)) return c.allowNa ? "NA" : 0;
  const F = c.weight;
  if (c.method === "DAT") return xround(String(v).trim() === "Đạt" ? F : 0, 2);
  if (!isNum(v) || v < 0) return 0;
  if (c.maxValue != null && v > c.maxValue) return 0;
  if (c.sub && (sub === null || sub === undefined || sub > 0)) return 0;
  const E = c.normPerProject !== undefined ? (isNum(projects) ? c.normPerProject * projects : null) : isNum(c.norm) ? c.norm : null;
  switch (c.method) {
    case "LOI": return !isNum(E) || E <= 0 ? 0 : xround(v <= E ? F * (1 - v / (E + 1)) : 0, 2);
    case "NT": return xround(v <= 0 ? F : 0, 2);
    case "TTP": return !isNum(E) || E <= 0 ? 0 : xround(v < 0.7 ? 0 : F * Math.min(1, v / E), 2);
    case "KH": return !isNum(plan) || plan <= 0 ? 0 : xround(v / plan < 0.7 ? 0 : F * Math.min(1, v / plan), 2);
    case "DTCP": case "TN": {
      if (!isNum(E) || c.zeroAt === undefined) return 0;
      return xround(v <= E ? F : Math.max(0, (F * (c.zeroAt - v)) / (c.zeroAt - E)), 2);
    }
  }
  return 0;
}

/** Điểm 1 tiêu chí (khớp công thức cột Điểm của phiếu) */
export function scoreBchItem(c: BchCriterion, v: BchValue, hasNote: boolean, sub?: number | null, projects?: number | null): number | "NA" {
  if (v === null || v === undefined || v === "") return 0;
  if (isNA(v)) return c.allowNa ? (hasNote ? "NA" : 0) : 0;
  const k = hasNote ? 1 : 0.5; // thiếu diễn giải: 50% điểm
  const F = c.weight;
  if (c.method === "PASS") return xround(k * (String(v).trim() === "Đạt" ? F : 0), 2);
  if (!isNum(v) || v < 0) return 0;
  if (c.sub && (sub === null || sub === undefined || sub > 0)) return 0;
  // Định mức theo số dự án: chưa nhập số dự án → không có định mức → 0 điểm
  const E = c.normPerProject !== undefined ? (isNum(projects) ? c.normPerProject * projects : null) : isNum(c.norm) ? c.norm : null;
  switch (c.method) {
    case "COUNT":
      if (!E) return 0;
      return xround(k * (v <= E ? F * (1 - (0.3 * v) / E) : Math.max(0, F * (0.7 - 0.3 * (v - E)))), 2);
    case "ZERO":
      return xround(k * (v === 0 ? F : 0), 2);
    case "RATIO":
      if (c.maxValue != null && v > c.maxValue) return 0;
      if (!E) return 0;
      return xround(k * Math.max(0, Math.min(F, (F * v) / E)), 2);
    case "DOWN": {
      if (c.maxValue != null && v > c.maxValue) return 0;
      if (E === null || c.zeroAt === undefined) return 0;
      return xround(k * (v <= E ? F : Math.max(0, (F * (c.zeroAt - v)) / (c.zeroAt - E))), 2);
    }
  }
  return 0;
}

export type BchResult = {
  items: Record<string, number | "NA">;
  groups: Record<string, number | "NA">;
  /** Tổng điểm (quy đổi N/A, chưa áp ĐKKC) */
  total: number;
  /** Giới hạn theo ĐKKC: 100, 74 hoặc 64 */
  cap: number;
  /** ĐIỂM A sau ĐKKC */
  a: number;
  classification: string;
  /** Tiêu chí chưa nhập · thiếu diễn giải (tính 50%) */
  missing: string[];
  noNote: string[];
};

export function classifyBch(cfg: Pick<BchConfig, "grading" | "fallback">, a: number) {
  for (const g of [...cfg.grading].sort((x, y) => y.min - x.min)) if (a >= g.min) return g.label;
  return cfg.fallback;
}

export function computeBch(cfg: Pick<BchConfig, "grading" | "fallback" | "dkkcCap"> & { formula?: "B4" | "B5" }, title: BchTitle, inp: BchInput, dk: BchDkkc = {}): BchResult {
  const items: Record<string, number | "NA"> = {};
  const missing: string[] = [], noNote: string[] = [];
  const b5 = cfg.formula === "B5";
  if (b5) dk = {}; // B5 không có ĐKKC
  for (const c of title.criteria) {
    const key = String(c.no);
    const v = inp.values[key] ?? null;
    const note = (inp.notes[key] ?? "").trim() !== "" || (isNA(v) && !!(inp as { bksNotes?: Record<string, string> }).bksNotes?.[key]?.trim());
    if (v === null || v === "") missing.push(key);
    if (b5 && c.method === "KH" && !isNum(inp.plans?.[key])) missing.push(`${key} (kế hoạch)`);
    items[key] = b5 ? scoreBchB5(c, v, inp.subs?.[key] ?? null, inp.projects ?? null, inp.plans?.[key] ?? null) : scoreBchItem(c, v, note, inp.subs?.[key] ?? null, inp.projects ?? null);
    // B4: thiếu diễn giải = 50% điểm · B5: chỉ nhắc ghi diễn giải khi mất điểm / Không áp dụng
    if (v !== null && v !== "" && !note && (!b5 || items[key] === "NA" || (items[key] as number) < c.weight - 1e-9)) noNote.push(key);
  }
  const groups: Record<string, number | "NA"> = {};
  const gWeight: Record<string, number> = {};
  for (const g of title.groups) {
    const cs = title.criteria.filter((c) => c.group === g.code);
    gWeight[g.code] = cs.reduce((a, c) => a + c.weight, 0);
    if (dk[g.code]) { groups[g.code] = 0; continue; }
    const live = cs.filter((c) => items[String(c.no)] !== "NA");
    const denom = live.reduce((a, c) => a + c.weight, 0);
    if (denom === 0) { groups[g.code] = "NA"; continue; }
    const sum = live.reduce((a, c) => a + (items[String(c.no)] as number), 0);
    groups[g.code] = xround((sum / denom) * gWeight[g.code], 2);
  }
  const nums = title.groups.filter((g) => isNum(groups[g.code]));
  const denom = title.groups.filter((g) => groups[g.code] !== "NA").reduce((a, g) => a + gWeight[g.code], 0);
  const total = nums.length === 0 || denom === 0 ? 0 : xround((nums.reduce((a, g) => a + (groups[g.code] as number), 0) / denom) * 100, 2);
  const cap = dk.I || dk.II ? Math.min(cfg.dkkcCap.I ?? 64, cfg.dkkcCap.II ?? 64) : dk.III || dk.IV ? Math.min(cfg.dkkcCap.III ?? 74, cfg.dkkcCap.IV ?? 74) : 100;
  const a = xround(Math.min(total, cap), 2);
  return { items, groups, total, cap, a, classification: classifyBch(cfg, a), missing, noNote };
}

/** Kết quả xét thi đua cá nhân (mục 3.8) */
export function awardBch(cfg: Pick<BchConfig, "grading" | "fallback"> & { formula?: "B4" | "B5" }, title: Pick<BchTitle, "clusterManager">, r: Pick<BchResult, "cap" | "classification">, dk: BchDkkc, clusterClass: string | null, noCluster = false) {
  if (cfg.formula === "B5") { // B5: không ĐKKC, không điều kiện cụm; file không có thang xếp loại → xét qua BTH đề xuất
    if (!cfg.grading.length) return { eligible: false, pending: true, text: "Xét qua BTH đề xuất khen thưởng (file B5 không xếp loại theo điểm)" };
    const g = cfg.grading.find((x) => x.label === r.classification);
    return g?.award ? { eligible: true, text: "ĐƯỢC XÉT THI ĐUA" } : { eligible: false, text: `KHÔNG XÉT – ${r.classification}` };
  }
  if (dk.LT) return { eligible: false, text: "KHÔNG XÉT – lỗi KPI công trình" };
  if (r.cap < 100) return { eligible: false, text: "KHÔNG XÉT – vi phạm ĐKKC" };
  // Cụm không chấm KPI tập thể (chỉ đánh giá cá nhân): bỏ điều kiện xếp loại cụm
  if (title.clusterManager && !noCluster && clusterClass === cfg.fallback) return { eligible: false, text: `KHÔNG XÉT – cụm ${cfg.fallback}` };
  if (title.clusterManager && !noCluster && !clusterClass) return { eligible: false, text: "CHƯA XÉT – chưa có xếp loại cụm", pending: true };
  const g = cfg.grading.find((x) => x.label === r.classification);
  return g?.award ? { eligible: true, text: "ĐƯỢC XÉT THI ĐUA" } : { eligible: false, text: `KHÔNG XÉT – xếp loại ${r.classification}` };
}

/** Số tiêu chí BKS điều chỉnh so với cấp 1 (mục 3.9) */
export function bchChanged(title: BchTitle, l1: BchInput, bks: BchInput) {
  const s = (v: BchValue | undefined) => (v === null || v === undefined ? "" : String(v));
  return title.criteria.filter((c) => s(l1.values[String(c.no)]) !== s(bks.values[String(c.no)])).map((c) => String(c.no));
}

/**
 * Gộp số liệu Cấp 1 của các người chấm kiêm nhiệm thành 1 phiếu cho BKS:
 *  số → bình quân theo trọng số (bỏ ô trống / N/A) · Đạt/Không đạt → theo trọng số lớn hơn (hoà → Không đạt) · chỉ N/A → N/A
 *  diễn giải → ghép theo người chấm · by = ghi chú rê chuột: ai chấm bao nhiêu.
 */
export function mergeBchInputs(title: BchTitle, parts: { name: string; weight: number; input: BchInput | null }[]) {
  const values: Record<string, BchValue> = {}, notes: Record<string, string> = {}, by: Record<string, string> = {};
  const subs: Record<string, number | null> = {};
  const show = (v: BchValue | undefined) => (v === null || v === undefined || v === "" ? "—" : String(v));
  for (const c of title.criteria) {
    const k = String(c.no);
    const vs = parts.map((p) => ({ w: p.weight, v: p.input?.values[k] ?? null }));
    const nums = vs.filter((x) => isNum(x.v));
    if (nums.length) {
      const sw = nums.reduce((s, x) => s + x.w, 0);
      values[k] = Math.round((sw > 0 ? nums.reduce((s, x) => s + x.w * (x.v as number), 0) / sw : nums.reduce((s, x) => s + (x.v as number), 0) / nums.length) * 100) / 100;
    } else {
      const dat = vs.filter((x) => x.v === "Đạt").reduce((s, x) => s + x.w, 0), khong = vs.filter((x) => x.v === "Không đạt").reduce((s, x) => s + x.w, 0);
      values[k] = dat || khong ? (dat > khong ? "Đạt" : "Không đạt") : vs.some((x) => isNA(x.v)) ? "N/A" : null;
    }
    const ns = parts.map((p) => ({ name: p.name, text: p.input?.notes[k] }));
    const ok = ns.filter((x) => x.text?.trim());
    if (ok.length) {
      const uniq = [...new Set(ok.map((x) => x.text!.trim()))];
      const s = uniq.length === 1 ? uniq[0] : ok.map((x) => `${x.name}: ${x.text!.trim()}`).join("\n");
      notes[k] = s.length > 1000 ? `${s.slice(0, 999)}…` : s;
    }
    if (c.sub) {
      const ss = parts.map((p) => ({ w: p.weight, v: p.input?.subs?.[k] ?? null })).filter((x) => isNum(x.v));
      const sw = ss.reduce((s, x) => s + x.w, 0);
      subs[k] = ss.length ? Math.round((ss.reduce((s, x) => s + x.w * (x.v as number), 0) / (sw || 1)) * 100) / 100 : null;
    }
    by[k] = parts.map((p) => `${p.name} (${p.weight}%): ${show(p.input?.values[k])}${c.sub && p.input?.subs?.[k] != null ? ` · dòng phụ ${p.input.subs[k]}` : ""}`).join("\n");
  }
  const plans: Record<string, number | null> = {};
  for (const c of title.criteria) if (c.method === "KH") { const k = String(c.no); plans[k] = parts.map((p) => p.input?.plans?.[k] ?? null).find(isNum) ?? null; }
  const pj = parts.map((p) => ({ w: p.weight, v: p.input?.projects ?? null })).filter((x) => isNum(x.v));
  const projects = pj.length ? Math.round(pj.reduce((s, x) => s + x.w * (x.v as number), 0) / (pj.reduce((s, x) => s + x.w, 0) || 1)) : null;
  if (title.projects) by.projects = parts.map((p) => `${p.name} (${p.weight}%): ${p.input?.projects ?? "—"}`).join("\n");
  return { input: { values, notes, subs, projects, ...(Object.keys(plans).length ? { plans } : {}) } as BchInput, by };
}

const vn = (x: number, d = 2) => x.toLocaleString("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: d });
const pct = (x: number) => `${vn(x * 100, 2)}%`;
const pts = (x: number | "NA") => (x === "NA" ? "N/A" : vn(x, 2));

/**
 * B5 — ghi chú tiêu chí với VÍ DỤ tính theo đúng tiêu chí đó (điểm tối đa, định mức, mốc 0 điểm của chính dòng này),
 * thay ví dụ chung của sheet 1.1 (luôn “điểm tối đa 15”). Số trong ví dụ lấy từ chính hàm tính điểm → luôn khớp.
 */
export function b5Hint(c: BchCriterion, projects?: number | null): string | undefined {
  if (!c.hint) return c.hint;
  const base = c.hint.replace(/\s*Ví dụ:[\s\S]*$/, "").trim();
  const F = c.weight;
  const s = (v: BchValue, plan?: number | null) => pts(scoreBchB5(c, v, 0, projects ?? 1, plan));
  const npp = c.normPerProject;
  const E = npp !== undefined ? npp * (isNum(projects) && projects > 0 ? projects : 1) : isNum(c.norm) ? c.norm : null;
  const perProj = npp !== undefined ? ` (${vn(npp)} lần/dự án × ${isNum(projects) && projects > 0 ? `${projects} dự án` : "1 dự án"})` : "";
  let ex = "";
  switch (c.method) {
    case "LOI": {
      if (!isNum(E) || E <= 0) break;
      const xs = [...new Set([0, 1, Math.max(1, Math.round(E))])].filter((x) => x <= E);
      ex = `Định mức ${vn(E)} lần${perProj}, điểm tối đa ${vn(F)}: ${xs.map((x) => `${vn(x)} lần → ${s(x)}`).join("; ")}; từ ${vn(Math.floor(E) + 1)} lần → 0 điểm.`;
      break;
    }
    case "NT": ex = `Điểm tối đa ${vn(F)}: 0 vụ → ${s(0)} điểm; 1 vụ → ${s(1)} điểm.`; break;
    case "TTP": {
      if (!isNum(E) || E <= 0) break;
      const mid = Math.max(0.7, Math.round(E * 0.9 * 100) / 100);
      ex = `Mục tiêu ${pct(E)}, điểm tối đa ${vn(F)}: thực tế ${pct(E)} → ${s(E)}; ${pct(mid)} → ${s(mid)}; 65% → ${s(0.65)} điểm.`;
      break;
    }
    case "KH": ex = `Kế hoạch 1.000 tỷ, điểm tối đa ${vn(F)}: thực hiện 850 tỷ (85%) → ${s(850, 1000)}; 650 tỷ (65%) → ${s(650, 1000)}; từ 1.000 tỷ → ${s(1000, 1000)} điểm.`; break;
    case "DTCP": {
      if (!isNum(E) || c.zeroAt === undefined) break;
      const a = E + 0.03, b = E + 0.05;
      ex = `Điểm tối đa ${vn(F)}: đến ${pct(E)} → ${s(E)}; ${pct(a)} → ${s(a)}; ${pct(b)} → ${s(b)}; từ ${pct(c.zeroAt)} → 0 điểm.`;
      break;
    }
    case "TN": {
      if (!isNum(E) || c.zeroAt === undefined) break;
      const m = (E + c.zeroAt) / 2;
      ex = `Mục tiêu ${pct(E)}, điểm tối đa ${vn(F)}: đến ${pct(E)} → ${s(E)}; ${pct(m)} → ${s(m)}; từ ${pct(c.zeroAt)} → 0 điểm.`;
      break;
    }
    case "DAT": ex = `Điểm tối đa ${vn(F)}: Đạt → ${s("Đạt")} điểm; Không đạt → 0 điểm.`; break;
  }
  return ex ? `${base} Ví dụ: ${ex}` : c.hint;
}
