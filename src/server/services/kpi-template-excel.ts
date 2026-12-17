/**
 * Quản trị tự sửa mẫu KPI cụm công trình / KPI Khối văn phòng bằng Excel:
 *   tải mẫu hiện hành → sửa (hạn mức, điểm chuẩn, câu chữ, thêm / bỏ tiêu chí) → tải lên → xem trước thay đổi → ghi thành PHIÊN BẢN MỚI.
 * Không sửa đè mẫu cũ: đợt / phiếu đã dùng mẫu cũ giữ nguyên bản đã chụp (điểm đã chấm không đổi).
 */
import ExcelJS from "exceljs";
import { PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { assertKpiEditor } from "./kpi-access";
import { SITE_KPI_METHODS, siteKpiConfigSchema, type SiteKpiConfig } from "@/server/kpi/site-kpi";
import { BLOCK_GROUPS, BLOCK_METHODS, blockKpiConfigSchema, type BlockKpiConfig } from "@/server/kpi/block-kpi";

export type KpiKind = "site" | "block";
type Row = (string | number | boolean | null)[];

const HEAD_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
const KEY_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEDED" } };
const yes = (b: boolean | undefined) => (b ? "Có" : "Không");

function sheet(wb: ExcelJS.Workbook, name: string, head: string[], widths: number[], rows: Row[], note?: string) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow(head);
  ws.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = HEAD_FILL; c.alignment = { wrapText: true, vertical: "middle" }; });
  ws.getRow(1).height = 32;
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  for (const r of rows) ws.addRow(r).eachCell((c) => (c.alignment = { wrapText: true, vertical: "top" }));
  if (note) ws.getCell(1, head.length + 2).value = note;
  return ws;
}
function guide(wb: ExcelJS.Workbook, lines: string[]) {
  const ws = wb.addWorksheet("Hướng dẫn");
  ws.getColumn(1).width = 130;
  lines.forEach((l, i) => { const c = ws.getCell(i + 1, 1); c.value = l; c.alignment = { wrapText: true }; if (i === 0) c.font = { bold: true, size: 13 }; });
}
const COMMON_GUIDE = [
  "• Sửa trực tiếp trên các sheet; KHÔNG đổi tên sheet và KHÔNG đổi dòng tiêu đề (dòng 1). Cột Khóa (nền xám) ở sheet Thông số giữ nguyên.",
  "• Thêm tiêu chí: chèn thêm dòng, ghi mã mới (không trùng). Bỏ tiêu chí: xóa cả dòng. Ô Có/Không: ghi Có hoặc Không.",
  "• Tỷ lệ % ghi dạng 90% (hoặc 0,9). Số thập phân dùng dấu phẩy hoặc chấm đều được.",
  "• Tải lên ở Quản trị → Hệ quy chiếu → Mẫu KPI cụm / Khối: hệ thống kiểm tra (tổng điểm, mã trùng, cách tính) và cho XEM TRƯỚC thay đổi trước khi ghi.",
  "• Ghi thành phiên bản mới; đợt đã lập phiếu giữ nguyên bản cũ. Đợt đang soạn thảo chọn mẫu ở Quản trị → Đợt xét.",
];

// ───────── Xuất mẫu ra Excel ─────────

export async function exportTemplate(admin: Actor, kind: KpiKind, id: string) {
  assertKpiEditor(admin);
  const tpl = kind === "site" ? await prisma.siteKpiTemplate.findUnique({ where: { id } }) : await prisma.blockKpiTemplate.findUnique({ where: { id } });
  if (!tpl) throw notFound("Mẫu KPI không tồn tại");
  const wb = new ExcelJS.Workbook();
  if (kind === "site") siteToBook(wb, siteKpiConfigSchema.parse(tpl.config));
  else blockToBook(wb, blockKpiConfigSchema.parse(tpl.config));
  const meta = wb.addWorksheet("_mau", { state: "veryHidden" });
  meta.getCell("A1").value = kind; meta.getCell("A2").value = tpl.code;
  await audit({ actorId: admin.id, action: "kpi_template.exported", entityType: kind === "site" ? "SiteKpiTemplate" : "BlockKpiTemplate", entityId: id });
  return { name: `mau-kpi-${kind === "site" ? "cum" : "khoi"}-${tpl.code}`, buf: Buffer.from(await wb.xlsx.writeBuffer()) };
}

const SITE_PARAMS: [string, string][] = [
  ["tc1", "Tỷ trọng TC1 Sản lượng trong điểm A (%)"],
  ["tc2", "Tỷ trọng TC2 Phạt CĐT/PMU trong điểm A (%)"],
  ["tc3", "Tỷ trọng TC3 An toàn – Chất lượng – Tiến độ – Hiệu quả (%) (TC1 + TC2 + TC3 = 100)"],
  ["tc2.max41", "TC2: mức phạt tối đa (triệu đồng) – mục 4.1"],
  ["tc2.max42", "TC2: mức phạt chưa khắc phục tối đa (triệu đồng) – mục 4.2"],
  ["tc2.thresholdCoef", "TC2: hệ số ngưỡng phạt theo sản lượng"],
  ["hmFlagMultiplier", "Tiêu chí hạn mức: vượt quá (hệ số × hạn mức) thì gắn cờ lỗi"],
  ["fallback", "Xếp loại khi dưới mốc thấp nhất"],
  ["excellentGate", "Ngưỡng cổng cụm xuất sắc (bản cũ, để trống nếu không dùng)"],
];
function siteToBook(wb: ExcelJS.Workbook, c: SiteKpiConfig) {
  const val = (k: string): string | number | null => {
    if (k.startsWith("tc2.")) return c.tc2[k.slice(4) as keyof SiteKpiConfig["tc2"]];
    if (k === "tc1" || k === "tc2" || k === "tc3") return c.weights[k];
    const v = (c as Record<string, unknown>)[k];
    return typeof v === "number" || typeof v === "string" ? v : null;
  };
  const p = sheet(wb, "Thông số", ["Khóa", "Diễn giải", "Giá trị"], [22, 80, 18], SITE_PARAMS.map(([k, d]) => [k, d, val(k)]));
  p.getColumn(1).eachCell((x, i) => { if (i > 1) x.fill = KEY_FILL; });
  sheet(wb, "Nhóm TC3", ["Mã nhóm", "Tên nhóm", "Điểm tối đa"], [10, 40, 14], c.groups.map((g) => [g.code, g.name, g.max]), "Tổng điểm tối đa các nhóm = 100");
  const ws = sheet(wb, "Tiêu chí TC3",
    ["Mã", "Nhóm", "Nội dung tiêu chí", "Tên ngắn", "ĐVT", "Cách tính (TL/HM/CL/LZ)", "Mục tiêu / Hạn mức", "Điểm chuẩn", "Cho phép N/A", "Lỗi thì K về 1,00", "Điều kiện ghi N/A", "Hướng dẫn nhập", "Nguồn số liệu"],
    [8, 7, 60, 26, 8, 12, 12, 10, 10, 10, 30, 50, 30],
    c.criteria.map((x) => [x.code, x.group, x.name, x.short, x.unit, x.method, x.target, x.maxScore, yes(x.allowNa), yes(x.resetK), x.naWhen, x.hint, x.source]));
  c.criteria.forEach((x, i) => { if (x.method === "TL" || x.method === "LZ") ws.getCell(i + 2, 7).numFmt = "0%"; });
  sheet(wb, "Xếp loại", ["Xếp loại", "Điểm A từ"], [30, 12], c.grading.map((g) => [g.label, g.min]));
  sheet(wb, "Hệ số K", ["Quy mô", "Tổng giá trị HĐ từ (tỷ đồng)", "Hệ số K", "Phải vượt hẳn mốc"], [30, 18, 10, 14], c.kTiers.map((k) => [k.label, k.min, k.k, yes(k.exclusive)]));
  guide(wb, ["MẪU KPI CỤM CÔNG TRÌNH – hướng dẫn sửa", ...COMMON_GUIDE, "",
    "Cách tính tiêu chí TC3:", ...Object.entries(SITE_KPI_METHODS).map(([k, v]) => `  ${k}: ${v}`),
    "  TL, LZ: Mục tiêu ghi dạng % (90%). HM: hạn mức số lần (vd 3). CL: ghi 0.",
    "• Tổng điểm chuẩn các tiêu chí trong 1 nhóm phải bằng điểm tối đa của nhóm."]);
}

export const BLOCK_PARAMS: [string, string][] = [
  ["threshold", "Ngưỡng điểm được xét thi đua"],
  ["version", "Phiên bản công thức (4 = file v04 Final; để trống = v03)"],
  ["khSan", "Theo kế hoạch: dưới mức này 0 điểm (vd 75%)"],
  ["khBuoc", "Theo kế hoạch (v04): bước bậc (vd 5%)"],
  ["khDu", "Theo kế hoạch (v03): từ mức này đủ điểm"],
  ["gtHet", "Tỷ lệ ≤ mục tiêu (v04): vượt mục tiêu thêm mức này thì 0 điểm (vd 10%)"],
  ["gangSo", "Số mốc đường găng trễ được phép"],
  ["gangTru", "Vượt số mốc đường găng: trừ thêm (vd 20%)"],
  ["bcSan", "Bình chọn: tỷ lệ dưới mức này 0 điểm (vd 70%)"],
  ["bcTot", "Bình chọn (v04): 1 phiếu Tốt tính bằng (vd 0,8)"],
  ["tlMin", "V08: tỷ lệ dưới mức này 0 điểm (vd 70%)"],
  ["stepDeduct", "(v03) Mỗi 1% thiếu / vượt định mức trừ bao nhiêu % điểm"],
  ["bac1", "(v03) Bậc thang: vượt 1 lần còn"],
  ["bac2", "(v03) Bậc thang: vượt 2 lần còn"],
  ["label.self", "Tên cột tự đánh giá"],
  ["label.bks", "Tên cột BKS"],
  ["label.lead", "Tên cột Ban lãnh đạo"],
  ["label.pass", "Kết quả: đạt ngưỡng"],
  ["label.fail", "Kết quả: dưới ngưỡng"],
  ["label.dkkc", "Kết quả: vi phạm điều kiện khống chế"],
  ["label.pending", "Kết quả: chưa nhập đủ (v04)"],
];
export const PCT_PARAMS = new Set(["khSan", "khBuoc", "khDu", "gtHet", "gangTru", "bcSan", "tlMin"]);
export const BLOCK_METHOD_TEXT: Record<(typeof BLOCK_METHODS)[number], string> = {
  D2: "Không để xảy ra (0 lần): có 1 lần là 0 điểm",
  BT: "Tối đa N lần: điểm = chuẩn × (1 − số lần ÷ (N + 1)); vượt N: 0",
  TT: "Tỷ lệ ≥ mục tiêu: điểm = chuẩn × thực tế ÷ mục tiêu (tối đa chuẩn)",
  KT1: "Như TT, trừ thêm khi số mốc đường găng trễ vượt mức cho phép (dòng phụ a)",
  TN: "Tỷ lệ ≤ mục tiêu: đạt đủ; vượt thì giảm đều, vượt thêm gtHet thì 0",
  TMIN: "Tối thiểu N: điểm = chuẩn × thực tế ÷ N (tối đa chuẩn)",
  KH: "Theo kế hoạch năm (nhập ở Đợt xét): dưới khSan 0, theo bậc khBuoc",
  KHT: "Tỷ lệ tự tính = dòng phụ b ÷ dòng phụ a, tính như KH",
  CN1: "(v03) Cộng 1 điểm mỗi lần",
  BC: "Bình chọn của cán bộ điều hành (Tiêu chí 3)",
};
function blockToBook(wb: ExcelJS.Workbook, c: BlockKpiConfig) {
  const val = (k: string): string | number | null => {
    if (k.startsWith("label.")) return c.labels[k.slice(6) as keyof BlockKpiConfig["labels"]] ?? null;
    return (c.params as unknown as Record<string, number | undefined>)[k] ?? null;
  };
  const p = sheet(wb, "Thông số", ["Khóa", "Diễn giải", "Giá trị"], [16, 80, 28], BLOCK_PARAMS.map(([k, d]) => [k, d, val(k)]));
  BLOCK_PARAMS.forEach(([k], i) => { p.getCell(i + 2, 1).fill = KEY_FILL; if (PCT_PARAMS.has(k)) p.getCell(i + 2, 3).numFmt = "0%"; });
  sheet(wb, "Phần", ["Số", "Tên phần", "Trọng số"], [6, 50, 10], c.parts.map((x) => [x.no, x.name, x.weight]), "Tổng trọng số = 100");
  sheet(wb, "Khối", ["Mã sheet", "Mã Khối (Tổ chức → Khối/Ban)", "Tên Khối", "Nhãn kế hoạch TC1 (để trống nếu không theo KH)", "Ví dụ kế hoạch", "Bỏ qua cột BKS"],
    [10, 16, 40, 40, 14, 12], c.units.map((u) => [u.key, u.blockCode, u.name, u.plan?.label ?? null, u.plan?.example ?? null, yes(u.skipBks)]));
  const rows: Row[] = [];
  const fmt: { r: number; pct: boolean }[] = [];
  for (const u of c.units) for (const x of u.criteria) {
    const a = x.gang ?? x.kht?.a, b = x.kht?.b;
    rows.push([u.blockCode, x.code, x.part, x.group, x.name, x.unit, x.normText, x.norm, x.weight, x.method, yes(x.pct), x.rule, x.hint, a?.name ?? null, a?.unit ?? null, a?.hint ?? null, b?.name ?? null, b?.unit ?? null, b?.hint ?? null]);
    fmt.push({ r: rows.length + 1, pct: x.pct });
  }
  const ws = sheet(wb, "Tiêu chí",
    ["Mã Khối", "Mã", "Phần", `Nhóm (${Object.keys(BLOCK_GROUPS).join("/")})`, "Nội dung tiêu chí", "ĐVT", "Định mức hiển thị", "Định mức tính điểm", "Trọng số", `Cách tính (${BLOCK_METHODS.join("/")})`, "Nhập %",
      "Cách tính điểm (mô tả)", "Hướng dẫn nhập", "Dòng phụ a – nội dung", "Dòng phụ a – ĐVT", "Dòng phụ a – hướng dẫn", "Dòng phụ b – nội dung", "Dòng phụ b – ĐVT", "Dòng phụ b – hướng dẫn"],
    [10, 6, 6, 8, 60, 8, 16, 12, 9, 12, 8, 50, 50, 30, 10, 30, 30, 10, 30], rows);
  for (const f of fmt) if (f.pct) ws.getCell(f.r, 8).numFmt = "0%";
  sheet(wb, "Điều kiện khống chế", ["Mã Khối", "Mã", "Nội dung", "Hướng dẫn nhập"], [10, 8, 70, 40], c.units.flatMap((u) => u.dkkc.map((d) => [u.blockCode, d.code, d.text, d.hint])), "Để trống sheet nếu không áp dụng");
  guide(wb, ["MẪU KPI KHỐI / PHÒNG / BAN – hướng dẫn sửa", ...COMMON_GUIDE, "",
    "Cách tính tiêu chí:", ...BLOCK_METHODS.map((m) => `  ${m}: ${BLOCK_METHOD_TEXT[m]}`),
    "• Mỗi Khối: tổng trọng số các tiêu chí = 100, tổng trọng số tiêu chí trong từng phần = trọng số phần.",
    "• Định mức tính điểm: TT, KT1, TN ghi dạng % (95%); BT, TMIN ghi số lần; D2 ghi 0; KH, BC để trống; KHT ghi 100%.",
    "• KT1 cần Dòng phụ a (số mốc đường găng); KHT cần Dòng phụ a (số dự án có mốc) và b (số đúng hạn).",
    "• Khối có tiêu chí KH phải ghi Nhãn kế hoạch TC1 ở sheet Khối."]);
}

// ───────── Đọc Excel đã sửa ─────────

type Issue = { severity: "error" | "warning"; message: string };
const txt = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("result" in v) return txt(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text).trim();
    if (v instanceof Date) return v.toISOString();
  }
  return String(v).trim();
};
const numOf = (v: ExcelJS.CellValue): number | null => {
  const s = txt(v);
  if (!s) return null;
  const pct = s.endsWith("%");
  const n = Number(s.replace("%", "").replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return NaN;
  return pct ? n / 100 : n;
};
const boolOf = (v: ExcelJS.CellValue) => /^(có|co|x|yes|true|1)$/i.test(txt(v));

function rowsOf(wb: ExcelJS.Workbook, name: string, need: boolean, issues: Issue[]) {
  const ws = wb.getWorksheet(name);
  if (!ws) { if (need) issues.push({ severity: "error", message: `Thiếu sheet "${name}"` }); return []; }
  const out: { r: number; cell: (i: number) => ExcelJS.CellValue }[] = [];
  ws.eachRow((row, r) => {
    if (r === 1) return;
    const vals = Array.from({ length: 20 }, (_, i) => txt(row.getCell(i + 1).value));
    if (vals.every((x) => !x)) return;
    out.push({ r, cell: (i: number) => row.getCell(i).value });
  });
  return out;
}

function readParams(wb: ExcelJS.Workbook, issues: Issue[]) {
  const m = new Map<string, ExcelJS.CellValue>();
  for (const x of rowsOf(wb, "Thông số", true, issues)) { const k = txt(x.cell(1)); if (k) m.set(k, x.cell(3)); }
  return m;
}
function num(m: Map<string, ExcelJS.CellValue>, k: string, issues: Issue[], opt = false) {
  const n = numOf(m.get(k) ?? null);
  if (n === null) { if (!opt) issues.push({ severity: "error", message: `Thông số "${k}": chưa nhập` }); return undefined; }
  if (Number.isNaN(n)) { issues.push({ severity: "error", message: `Thông số "${k}": không phải số` }); return undefined; }
  return n;
}
/** Tỷ lệ ghi nhầm 90 thay vì 90% → hiểu là 90% */
function pctFix(n: number | null, where: string, issues: Issue[]) {
  if (n !== null && !Number.isNaN(n) && n > 1.5) { issues.push({ severity: "warning", message: `${where}: ghi ${n} — hiểu là ${n}%` }); return n / 100; }
  return n;
}

function parseSite(wb: ExcelJS.Workbook, issues: Issue[]): unknown {
  const m = readParams(wb, issues);
  const groups = rowsOf(wb, "Nhóm TC3", true, issues).map((x) => ({ code: txt(x.cell(1)), name: txt(x.cell(2)), max: numOf(x.cell(3)) }));
  const criteria = rowsOf(wb, "Tiêu chí TC3", true, issues).map((x) => {
    const method = txt(x.cell(6)).toUpperCase();
    let target = numOf(x.cell(7));
    if (method === "TL" || method === "LZ") target = pctFix(target, `Tiêu chí ${txt(x.cell(1))} – mục tiêu`, issues);
    if (target === null || Number.isNaN(target)) issues.push({ severity: "error", message: `Dòng ${x.r} sheet Tiêu chí TC3: Mục tiêu / Hạn mức chưa nhập hoặc không phải số` });
    const max = numOf(x.cell(8));
    if (max === null || Number.isNaN(max)) issues.push({ severity: "error", message: `Dòng ${x.r} sheet Tiêu chí TC3: Điểm chuẩn chưa nhập hoặc không phải số` });
    return { code: txt(x.cell(1)), group: txt(x.cell(2)), name: txt(x.cell(3)), short: txt(x.cell(4)), unit: txt(x.cell(5)), method, target: target ?? 0, maxScore: max ?? 0,
      allowNa: boolOf(x.cell(9)), resetK: boolOf(x.cell(10)), naWhen: txt(x.cell(11)), hint: txt(x.cell(12)), source: txt(x.cell(13)) };
  });
  const grading = rowsOf(wb, "Xếp loại", true, issues).map((x) => ({ label: txt(x.cell(1)), min: numOf(x.cell(2)) }));
  const kTiers = rowsOf(wb, "Hệ số K", true, issues).map((x) => ({ label: txt(x.cell(1)), min: numOf(x.cell(2)), k: numOf(x.cell(3)), exclusive: boolOf(x.cell(4)) }));
  const gate = num(m, "excellentGate", issues, true);
  return {
    weights: { tc1: num(m, "tc1", issues), tc2: num(m, "tc2", issues), tc3: num(m, "tc3", issues) },
    groups, criteria, grading, fallback: txt(m.get("fallback") ?? null), ...(gate !== undefined ? { excellentGate: gate } : {}), kTiers,
    hmFlagMultiplier: num(m, "hmFlagMultiplier", issues),
    tc2: { max41: num(m, "tc2.max41", issues), max42: num(m, "tc2.max42", issues), thresholdCoef: num(m, "tc2.thresholdCoef", issues) },
  };
}

function parseBlock(wb: ExcelJS.Workbook, base: BlockKpiConfig, issues: Issue[]): unknown {
  const m = readParams(wb, issues);
  const params: Record<string, number> = {};
  for (const [k] of BLOCK_PARAMS) {
    if (k.startsWith("label.")) continue;
    const opt = ["version", "khBuoc", "gtHet", "bcTot", "tlMin"].includes(k);
    let n = num(m, k, issues, opt) ?? null;
    if (PCT_PARAMS.has(k)) n = pctFix(n, `Thông số ${k}`, issues);
    if (n !== null && !Number.isNaN(n)) params[k] = n;
  }
  const labels: Record<string, string> = {};
  for (const [k] of BLOCK_PARAMS) if (k.startsWith("label.")) { const s = txt(m.get(k) ?? null); if (s) labels[k.slice(6)] = s; }
  const parts = rowsOf(wb, "Phần", true, issues).map((x) => ({ no: numOf(x.cell(1)), name: txt(x.cell(2)), weight: numOf(x.cell(3)) }));
  const units = rowsOf(wb, "Khối", true, issues).map((x) => {
    const label = txt(x.cell(4));
    return { key: txt(x.cell(1)), blockCode: txt(x.cell(2)), name: txt(x.cell(3)), criteria: [] as unknown[], dkkc: [] as unknown[],
      ...(label ? { plan: { label, example: numOf(x.cell(5)) } } : {}), ...(boolOf(x.cell(6)) ? { skipBks: true } : {}) };
  });
  const unitOf = (code: string, r: number, sh: string) => {
    const u = units.find((y) => y.blockCode === code);
    if (!u) issues.push({ severity: "error", message: `Sheet ${sh} dòng ${r}: Mã Khối "${code}" không có ở sheet Khối` });
    return u;
  };
  for (const x of rowsOf(wb, "Tiêu chí", true, issues)) {
    const u = unitOf(txt(x.cell(1)), x.r, "Tiêu chí");
    const code = txt(x.cell(2)), method = txt(x.cell(10)).toUpperCase(), pct = boolOf(x.cell(11));
    let norm = numOf(x.cell(8));
    if (pct) norm = pctFix(norm, `Khối ${txt(x.cell(1))} tiêu chí ${code} – định mức`, issues);
    if (Number.isNaN(norm)) issues.push({ severity: "error", message: `Khối ${txt(x.cell(1))} tiêu chí ${code}: định mức tính điểm không phải số` });
    const weight = numOf(x.cell(9));
    const sub = (i: number) => (txt(x.cell(i)) ? { name: txt(x.cell(i)), unit: txt(x.cell(i + 1)), hint: txt(x.cell(i + 2)) || null } : null);
    const a = sub(14), b = sub(17);
    const c: Record<string, unknown> = { code, part: numOf(x.cell(3)), group: txt(x.cell(4)).toUpperCase(), name: txt(x.cell(5)), unit: txt(x.cell(6)), normText: txt(x.cell(7)) || null,
      norm: Number.isNaN(norm) ? null : norm, weight, method, pct, rule: txt(x.cell(12)), hint: txt(x.cell(13)) || null };
    if (method === "KT1") { if (a) c.gang = a; else issues.push({ severity: "error", message: `Khối ${u?.blockCode} tiêu chí ${code} (KT1): thiếu Dòng phụ a (số mốc đường găng)` }); }
    if (method === "KHT") { if (a && b) c.kht = { a, b }; else issues.push({ severity: "error", message: `Khối ${u?.blockCode} tiêu chí ${code} (KHT): thiếu Dòng phụ a hoặc b` }); }
    u?.criteria.push(c);
  }
  for (const x of rowsOf(wb, "Điều kiện khống chế", false, issues)) {
    const u = unitOf(txt(x.cell(1)), x.r, "Điều kiện khống chế");
    u?.dkkc.push({ code: txt(x.cell(2)), text: txt(x.cell(3)), hint: txt(x.cell(4)) || null });
  }
  // Thông số dạng bảng (bậc Tiêu chí 01, điểm theo xếp hạng, thang xét — V08) không có trong file: giữ theo bản gốc
  const keep = Object.fromEntries((["tc1Bands", "rankScores", "grades"] as const).filter((k) => base.params[k] !== undefined).map((k) => [k, base.params[k]]));
  return { code: base.code, name: base.name, params: { ...keep, ...params } as BlockKpiConfig["params"], labels: { ...base.labels, ...labels }, parts, units };
}

/** Kiểm tra thêm ngoài khuôn dữ liệu: tổng trọng số, mã trùng, định mức theo cách tính */
function checkBlock(c: BlockKpiConfig, issues: Issue[]) {
  const ps = c.parts.reduce((s, p) => s + p.weight, 0);
  if (Math.abs(ps - 100) > 1e-9) issues.push({ severity: "error", message: `Sheet Phần: tổng trọng số phải bằng 100 (đang ${ps})` });
  const v4 = (c.params.version ?? 3) >= 4;
  for (const u of c.units) {
    const w = u.criteria.reduce((s, x) => s + x.weight, 0);
    if (Math.abs(w - 100) > 1e-9) issues.push({ severity: "error", message: `${u.name}: tổng trọng số tiêu chí phải bằng 100 (đang ${w})` });
    for (const p of c.parts) {
      const pw = u.criteria.filter((x) => x.part === p.no).reduce((s, x) => s + x.weight, 0);
      if (Math.abs(pw - p.weight) > 1e-9) issues.push({ severity: "error", message: `${u.name}: tiêu chí phần ${p.no} cộng ${pw}, phải bằng trọng số phần (${p.weight})` });
    }
    const seen = new Set<string>();
    for (const x of u.criteria) {
      if (seen.has(x.code)) issues.push({ severity: "error", message: `${u.name}: trùng mã tiêu chí ${x.code}` });
      seen.add(x.code);
      if (!["KH", "BC", "CN1"].includes(x.method) && x.norm === null) issues.push({ severity: "error", message: `${u.name} tiêu chí ${x.code} (${x.method}): thiếu định mức tính điểm` });
      if (["TT", "KT1"].includes(x.method) && (x.norm ?? 0) <= 0) issues.push({ severity: "error", message: `${u.name} tiêu chí ${x.code}: định mức phải lớn hơn 0` });
      if (x.method === "TMIN" && (x.norm ?? 0) <= 0) issues.push({ severity: "error", message: `${u.name} tiêu chí ${x.code}: định mức tối thiểu phải lớn hơn 0` });
      if (x.method === "KH" && !u.plan) issues.push({ severity: "error", message: `${u.name} tiêu chí ${x.code} (KH): ghi Nhãn kế hoạch TC1 ở sheet Khối` });
      if (x.method === "KHT" && !v4) issues.push({ severity: "error", message: `${u.name} tiêu chí ${x.code}: cách tính KHT chỉ dùng với công thức v04 (Thông số version = 4)` });
      if (x.method === "CN1" && v4) issues.push({ severity: "warning", message: `${u.name} tiêu chí ${x.code}: CN1 là cách tính của v03` });
    }
    if (u.criteria.filter((x) => x.method === "BC").length > 1) issues.push({ severity: "error", message: `${u.name}: chỉ được 1 tiêu chí bình chọn (BC)` });
    const dk = new Set<string>();
    for (const d of u.dkkc) { if (!d.code || !d.text) issues.push({ severity: "error", message: `${u.name}: điều kiện khống chế thiếu mã hoặc nội dung` }); if (dk.has(d.code)) issues.push({ severity: "error", message: `${u.name}: trùng mã điều kiện ${d.code}` }); dk.add(d.code); }
  }
  const keys = new Set<string>();
  for (const u of c.units) { if (keys.has(u.blockCode)) issues.push({ severity: "error", message: `Sheet Khối: trùng Mã Khối ${u.blockCode}` }); keys.add(u.blockCode); }
  if (v4 && (c.params.khBuoc === undefined || c.params.gtHet === undefined || c.params.bcTot === undefined)) issues.push({ severity: "error", message: "Công thức v04 cần đủ thông số khBuoc, gtHet, bcTot" });
}

// ───────── So sánh với mẫu gốc ─────────

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "(trống)" : typeof v === "object" ? JSON.stringify(v) : String(v));
function diffObj(prefix: string, a: Record<string, unknown>, b: Record<string, unknown>, out: string[], label: Record<string, string> = {}) {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) out.push(`${prefix}${label[k] ?? k}: ${show(a[k])} → ${show(b[k])}`);
  }
}
const CRIT_LABEL: Record<string, string> = { name: "nội dung", short: "tên ngắn", unit: "ĐVT", method: "cách tính", target: "mục tiêu/hạn mức", maxScore: "điểm chuẩn", allowNa: "cho phép N/A", resetK: "K về 1,00", naWhen: "điều kiện N/A", hint: "hướng dẫn nhập", source: "nguồn số liệu", group: "nhóm", part: "phần", normText: "định mức hiển thị", norm: "định mức tính", weight: "trọng số", pct: "nhập %", rule: "cách tính điểm", gang: "dòng phụ a", kht: "dòng phụ a/b" };
function diffList<T extends { code: string }>(prefix: string, a: T[], b: T[], out: string[]) {
  for (const x of b) { const o = a.find((y) => y.code === x.code); if (!o) out.push(`${prefix}THÊM tiêu chí ${x.code}`); else diffObj(`${prefix}${x.code} – `, o as Record<string, unknown>, x as Record<string, unknown>, out, CRIT_LABEL); }
  for (const x of a) if (!b.some((y) => y.code === x.code)) out.push(`${prefix}BỎ tiêu chí ${x.code}`);
}
function diffSite(a: SiteKpiConfig, b: SiteKpiConfig) {
  const out: string[] = [];
  diffObj("Tỷ trọng ", a.weights, b.weights, out);
  diffObj("TC2 ", a.tc2, b.tc2, out);
  diffObj("", { hmFlagMultiplier: a.hmFlagMultiplier, fallback: a.fallback, excellentGate: a.excellentGate }, { hmFlagMultiplier: b.hmFlagMultiplier, fallback: b.fallback, excellentGate: b.excellentGate }, out);
  diffList("Nhóm ", a.groups.map((g) => ({ ...g })), b.groups.map((g) => ({ ...g })), out);
  diffList("", a.criteria, b.criteria, out);
  if (JSON.stringify(a.grading) !== JSON.stringify(b.grading)) out.push(`Xếp loại: ${a.grading.map((g) => `${g.label} ≥ ${g.min}`).join("; ")} → ${b.grading.map((g) => `${g.label} ≥ ${g.min}`).join("; ")}`);
  if (JSON.stringify(a.kTiers) !== JSON.stringify(b.kTiers)) out.push(`Hệ số K: ${a.kTiers.map((k) => `${k.label} ${k.k}`).join("; ")} → ${b.kTiers.map((k) => `${k.label} ${k.k}`).join("; ")}`);
  return out;
}
function diffBlock(a: BlockKpiConfig, b: BlockKpiConfig) {
  const out: string[] = [];
  diffObj("Thông số ", a.params, b.params, out);
  diffObj("Nhãn ", a.labels, b.labels, out);
  diffList("Phần ", a.parts.map((p) => ({ ...p, code: String(p.no) })), b.parts.map((p) => ({ ...p, code: String(p.no) })), out);
  for (const u of b.units) {
    const o = a.units.find((y) => y.blockCode === u.blockCode);
    if (!o) { out.push(`THÊM Khối ${u.blockCode} – ${u.name}`); continue; }
    diffObj(`${u.blockCode} – `, { name: o.name, key: o.key, plan: o.plan, skipBks: o.skipBks }, { name: u.name, key: u.key, plan: u.plan, skipBks: u.skipBks }, out, { name: "tên", key: "mã sheet", plan: "kế hoạch TC1", skipBks: "bỏ qua BKS" });
    diffList(`${u.blockCode} · `, o.criteria, u.criteria, out);
    diffList(`${u.blockCode} · khống chế `, o.dkkc, u.dkkc, out);
  }
  for (const u of a.units) if (!b.units.some((y) => y.blockCode === u.blockCode)) out.push(`BỎ Khối ${u.blockCode} – ${u.name}`);
  return out;
}

// ───────── Xem trước / ghi ─────────

async function loadBase(kind: KpiKind, id: string) {
  const t = kind === "site" ? await prisma.siteKpiTemplate.findUnique({ where: { id } }) : await prisma.blockKpiTemplate.findUnique({ where: { id } });
  if (!t) throw notFound("Mẫu KPI gốc không tồn tại");
  return t;
}

type Base = Awaited<ReturnType<typeof loadBase>>;
/** Kiểm tra cấu hình (từ Excel hoặc sửa trực tiếp) + so với mẫu gốc */
async function check(kind: KpiKind, base: Base, raw: unknown, issues: Issue[]) {
  let config: SiteKpiConfig | BlockKpiConfig | null = null;
  let changes: string[] = [];
  const zerr = (e: { issues: { path: PropertyKey[]; message: string }[] }) => { for (const i of e.issues.slice(0, 30)) issues.push({ severity: "error", message: `${i.path.join(".") ? i.path.join(".") + ": " : ""}${i.message}` }); };
  if (kind === "site") {
    const r = siteKpiConfigSchema.safeParse(raw);
    if (!r.success) zerr(r.error);
    else { checkSite(r.data, issues); config = r.data; changes = diffSite(siteKpiConfigSchema.parse(base.config), r.data); }
  } else {
    const baseCfg = blockKpiConfigSchema.parse(base.config);
    const r = blockKpiConfigSchema.safeParse(raw);
    if (!r.success) zerr(r.error);
    else {
      const cfg = { ...r.data, code: baseCfg.code, name: baseCfg.name };
      checkBlock(cfg, issues);
      config = cfg; changes = diffBlock(baseCfg, cfg);
      const known = await prisma.block.findMany({ where: { code: { in: cfg.units.map((u) => u.blockCode) } }, select: { code: true } });
      const miss = cfg.units.filter((u) => !known.some((k) => k.code === u.blockCode)).map((u) => u.blockCode);
      if (miss.length) issues.push({ severity: "warning", message: `Mã Khối chưa có ở Tổ chức → Khối/Ban (sẽ không có phiếu): ${miss.join(", ")}` });
    }
  }
  const ok = !!config && !issues.some((i) => i.severity === "error");
  return { base, config, issues, changes, ok };
}

async function analyse(kind: KpiKind, baseId: string, buf: Buffer) {
  const base = await loadBase(kind, baseId);
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  const meta = wb.getWorksheet("_mau");
  const issues: Issue[] = [];
  const mk = meta ? txt(meta.getCell("A1").value) : "";
  if (mk && mk !== kind) throw invalid(`File này là mẫu KPI ${mk === "site" ? "cụm công trình" : "Khối"}, không phải mẫu đang chọn`);
  if (meta && txt(meta.getCell("A2").value) !== base.code) issues.push({ severity: "warning", message: `File tải từ mẫu ${txt(meta.getCell("A2").value)}, đang so với mẫu ${base.code}` });
  const raw = kind === "site" ? parseSite(wb, issues) : parseBlock(wb, blockKpiConfigSchema.parse(base.config), issues);
  return check(kind, base, raw, issues);
}

/** Kiểm tra mẫu cụm: tổng điểm nhóm, mã trùng, nhóm tồn tại */
function checkSite(c: SiteKpiConfig, issues: Issue[]) {
  const w = c.weights.tc1 + c.weights.tc2 + c.weights.tc3;
  if (Math.abs(w - 100) > 1e-9) issues.push({ severity: "error", message: `Tỷ trọng TC1 + TC2 + TC3 phải bằng 100 (đang ${w})` });
  const gs = c.groups.reduce((s, g) => s + g.max, 0);
  if (Math.abs(gs - 100) > 1e-9) issues.push({ severity: "error", message: `Tổng điểm tối đa các nhóm TC3 phải bằng 100 (đang ${gs})` });
  const seen = new Set<string>();
  for (const x of c.criteria) {
    if (seen.has(x.code)) issues.push({ severity: "error", message: `Trùng mã tiêu chí ${x.code}` });
    seen.add(x.code);
    if (!c.groups.some((g) => g.code === x.group)) issues.push({ severity: "error", message: `Tiêu chí ${x.code}: nhóm "${x.group}" không có` });
  }
  for (const g of c.groups) {
    const s = c.criteria.filter((x) => x.group === g.code).reduce((a, x) => a + x.maxScore, 0);
    if (Math.abs(s - g.max) > 1e-9) issues.push({ severity: "error", message: `Nhóm ${g.code}: tổng điểm chuẩn tiêu chí ${s}, phải bằng điểm tối đa nhóm (${g.max})` });
  }
}

export async function previewTemplate(admin: Actor, kind: KpiKind, baseId: string, buf: Buffer) {
  assertKpiEditor(admin);
  const a = await analyse(kind, baseId, buf);
  return { ok: a.ok, issues: a.issues, changes: a.changes, base: { code: a.base.code, name: a.base.name } };
}

export async function commitTemplate(admin: Actor, kind: KpiKind, baseId: string, buf: Buffer, opts: { name: string; replace: boolean }) {
  assertKpiEditor(admin);
  return createVersion(admin, kind, baseId, await analyse(kind, baseId, buf), opts, "kpi_template.created_from_excel");
}

/** Cấu hình hiện hành của mẫu (để sửa trực tiếp trên web) */
export async function getTemplateConfig(admin: Actor, kind: KpiKind, id: string) {
  assertKpiEditor(admin);
  const t = await loadBase(kind, id);
  return { id: t.id, code: t.code, name: t.name, config: kind === "site" ? siteKpiConfigSchema.parse(t.config) : blockKpiConfigSchema.parse(t.config) };
}

/** Sửa trực tiếp: kiểm tra (dryRun) hoặc ghi thành phiên bản mới */
export async function saveTemplateDirect(admin: Actor, kind: KpiKind, baseId: string, raw: unknown, opts: { name: string; replace: boolean; dryRun: boolean }) {
  assertKpiEditor(admin);
  const a = await check(kind, await loadBase(kind, baseId), raw, []);
  if (opts.dryRun) return { ok: a.ok, issues: a.issues, changes: a.changes };
  return createVersion(admin, kind, baseId, a, opts, "kpi_template.edited");
}

async function createVersion(admin: Actor, kind: KpiKind, baseId: string, a: Awaited<ReturnType<typeof check>>, opts: { name: string; replace: boolean }, action: string) {
  const name = opts.name.trim();
  if (!name || name.length > 120) throw invalid("Tên phiên bản mới: 1–120 ký tự");
  if (!a.ok || !a.config) throw invalid(`Còn lỗi: ${a.issues.filter((i) => i.severity === "error").slice(0, 3).map((i) => i.message).join("; ")}`);
  if (!a.changes.length) throw invalid("Không có thay đổi nào so với mẫu gốc");
  const root = a.base.code.replace(/-R\d+$/, "");
  const existing = kind === "site"
    ? await prisma.siteKpiTemplate.findMany({ where: { code: { startsWith: root } }, select: { code: true } })
    : await prisma.blockKpiTemplate.findMany({ where: { code: { startsWith: root } }, select: { code: true } });
  const n = Math.max(1, ...existing.map((e) => Number(/-R(\d+)$/.exec(e.code)?.[1] ?? 1))) + 1;
  const code = `${root}-R${n}`;
  const created = await prisma.$transaction(async (tx) => {
    const cfg = kind === "block" ? { ...(a.config as BlockKpiConfig), code, name } : a.config!;
    const t = kind === "site"
      ? await tx.siteKpiTemplate.create({ data: { code, name, config: cfg as object } })
      : await tx.blockKpiTemplate.create({ data: { code, name, config: cfg as object } });
    let moved = 0;
    if (opts.replace) {
      // Ẩn bản gốc; đợt còn soạn thảo đang dùng bản gốc chuyển sang bản mới (đợt đã mở giữ nguyên)
      if (kind === "site") {
        const was = await tx.siteKpiTemplate.findUniqueOrThrow({ where: { id: baseId }, select: { isDefault: true } });
        await tx.siteKpiTemplate.update({ where: { id: baseId }, data: { active: false, isDefault: false } });
        if (was.isDefault) await tx.siteKpiTemplate.update({ where: { id: t.id }, data: { isDefault: true } }); // bản mới thay bản gốc làm mặc định
        moved = (await tx.period.updateMany({ where: { siteKpiTemplateId: baseId, status: PeriodStatus.DRAFT }, data: { siteKpiTemplateId: t.id, version: { increment: 1 } } })).count;
      } else {
        const was = await tx.blockKpiTemplate.findUniqueOrThrow({ where: { id: baseId }, select: { isDefault: true } });
        await tx.blockKpiTemplate.update({ where: { id: baseId }, data: { active: false, isDefault: false } });
        if (was.isDefault) await tx.blockKpiTemplate.update({ where: { id: t.id }, data: { isDefault: true } });
        moved = (await tx.period.updateMany({ where: { blockKpiTemplateId: baseId, status: PeriodStatus.DRAFT, blockKpiSheets: { none: {} } }, data: { blockKpiTemplateId: t.id, version: { increment: 1 } } })).count;
      }
    }
    return { id: t.id, code, moved };
  });
  await audit({ actorId: admin.id, action, entityType: kind === "site" ? "SiteKpiTemplate" : "BlockKpiTemplate", entityId: created.id,
    after: { from: a.base.code, code, name, replace: opts.replace, changes: a.changes.slice(0, 200) } });
  return { ...created, changes: a.changes.length };
}

/** Hiện / ẩn mẫu trong danh sách chọn ở Đợt xét */
export async function setTemplateActive(admin: Actor, kind: KpiKind, id: string, active: boolean) {
  assertKpiEditor(admin);
  await loadBase(kind, id);
  if (kind === "site") await prisma.siteKpiTemplate.update({ where: { id }, data: { active } });
  else await prisma.blockKpiTemplate.update({ where: { id }, data: { active } });
  await audit({ actorId: admin.id, action: active ? "kpi_template.shown" : "kpi_template.hidden", entityType: kind === "site" ? "SiteKpiTemplate" : "BlockKpiTemplate", entityId: id });
}
