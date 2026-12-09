/**
 * KPI Cụm công trình — Excel:
 *  - Xuất bảng tổng hợp (theo sheet 2 của mẫu V8) + chi tiết điểm từng tiêu chí (cột BLĐ/cột mới nhất)
 *  - Nhập số liệu từ file mẫu V8 (cụm gửi file như trước) vào cột đang xử lý của phiếu
 */
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { forbidden, invalid } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { EVAL_STATUS } from "@/lib/labels";
import { emptySiteKpiInput, siteKpiInputSchema, type SiteKpiConfig, type SiteKpiInput } from "@/server/kpi/site-kpi";
import { getSheetView, periodSummary } from "@/server/services/site-kpi-sheets";

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export async function exportSiteKpiSummary(actor: Actor, periodId: string) {
  const s = await periodSummary(actor, periodId);
  if (!s) throw invalid("Đợt chưa có phiếu KPI cụm");
  const period = await prisma.period.findUniqueOrThrow({ where: { id: periodId } });
  const w = s.config.weights;
  const wb = new ExcelJS.Workbook();
  wb.creator = "He thong thi dua khen thuong";
  const head = (ws: ExcelJS.Worksheet, row = 1) => {
    ws.getRow(row).font = { bold: true };
    ws.getRow(row).alignment = { wrapText: true, vertical: "middle" };
    ws.views = [{ state: "frozen", ySplit: row }];
  };
  const ws = wb.addWorksheet("1. Tổng hợp");
  ws.columns = [
    { header: "STT", key: "stt", width: 5 }, { header: "Mã cụm", key: "code", width: 10 }, { header: "Tên cụm công trình", key: "name", width: 30 },
    { header: "Khu vực", key: "location", width: 20 }, { header: "Quy mô (K)", key: "k", width: 16 },
    { header: "KH SL (tỷ)", key: "plan", width: 11 }, { header: "TH SL (tỷ)", key: "actual", width: 11 },
    { header: `TC1 (/${w.tc1})`, key: "h", width: 10 }, { header: `TC2 (/${w.tc2})`, key: "i", width: 10 }, { header: `TC3 (/${w.tc3})`, key: "j", width: 10 },
    { header: "Điểm A (/100)", key: "a", width: 11 }, { header: "Xếp loại", key: "cls", width: 14 }, { header: "Cờ lỗi nghiêm trọng", key: "flag", width: 24 },
    { header: "Xét cụm xuất sắc", key: "gate", width: 24 }, { header: "Hạng xuất sắc", key: "rank", width: 10 }, { header: "Trạng thái phiếu", key: "status", width: 14 },
  ];
  head(ws);
  s.rows.forEach((r, k) => ws.addRow({
    stt: k + 1, code: r.snapshot.code, name: r.snapshot.name, location: r.snapshot.location,
    k: r.kLabel ? `${r.kLabel} · K ${(r.kApplied ?? 0).toFixed(2)}` : "", plan: n(r.plan), actual: n(r.actualSL),
    h: r.h, i: r.i, j: r.j, a: r.a, cls: r.classification, flag: r.flag, gate: r.gate, rank: r.excellentRank ?? "—", status: EVAL_STATUS[r.status].label,
  }));
  ws.addRow({});
  ws.addRow({ name: "BÌNH QUÂN CÁC CỤM", a: s.average });
  ws.addRow({ name: `Tốt trở lên: ${s.goodOrBetter} cụm · Có cờ: ${s.flagged} cụm · Đủ xét xuất sắc: ${s.eligible} cụm` });
  ws.addRow({ name: s.official ? "Điểm CHÍNH THỨC (mọi phiếu đã chốt)" : "Điểm TẠM TÍNH (còn phiếu chưa chốt; dùng cột mới nhất của từng phiếu)" });

  const ws2 = wb.addWorksheet("2. So sánh phạt (TC2)");
  ws2.columns = [
    { header: "STT", key: "stt", width: 5 }, { header: "Mã cụm", key: "code", width: 10 }, { header: "SL hoàn thành lũy kế (tỷ)", key: "sl", width: 14 },
    { header: "Tổng phạt (triệu)", key: "p", width: 12 }, { header: "Chưa khắc phục được (triệu)", key: "u", width: 14 },
    { header: "Tỷ lệ phạt / SL", key: "rate", width: 12 }, { header: "So với bình quân (lần)", key: "x", width: 12 },
    { header: `Điểm 4.1 (/${s.config.tc2.max41})`, key: "m41", width: 11 }, { header: "Tỷ lệ chưa khắc phục", key: "ur", width: 12 },
    { header: `Điểm 4.2 (/${s.config.tc2.max42})`, key: "m42", width: 11 }, { header: "Điểm TC2 (/100)", key: "tc2", width: 11 }, { header: "Hạng tỷ lệ phạt (thấp nhất = 1)", key: "pr", width: 14 },
  ];
  head(ws2);
  s.rows.forEach((r, k) => {
    const row = ws2.addRow({
      stt: k + 1, code: r.snapshot.code, sl: n(r.slCum), p: n(r.penalty), u: n(r.unresolved), rate: r.penaltyRate,
      x: r.penaltyRate !== null && s.avgPenaltyRate ? r.penaltyRate / s.avgPenaltyRate : null, m41: r.m41,
      ur: r.unresolvedRate === "NA" ? "N/A" : r.unresolvedRate, m42: r.m42 === "NA" ? "N/A" : r.m42, tc2: r.tc2, pr: r.penaltyRank,
    });
    row.getCell("rate").numFmt = "0.0000%"; row.getCell("ur").numFmt = "0.0%"; row.getCell("x").numFmt = "0.00";
  });
  ws2.addRow({});
  const avg = ws2.addRow({ code: "Bình quân tỷ lệ phạt / SL", rate: s.avgPenaltyRate }); avg.getCell("rate").numFmt = "0.0000%";
  ws2.addRow({ code: "Hệ số ngưỡng", rate: s.config.tc2.thresholdCoef });
  const th = ws2.addRow({ code: "Ngưỡng mục 4.1", rate: s.threshold }); th.getCell("rate").numFmt = "0.0000%";

  // Chi tiết điểm từng tiêu chí của mọi cụm (cột mới nhất)
  const ws3 = wb.addWorksheet("3. Chi tiết tiêu chí");
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId }, orderBy: { createdAt: "asc" }, select: { id: true } });
  const views = await Promise.all(sheets.map((x) => getSheetView(actor, x.id)));
  const cfg = s.config as SiteKpiConfig;
  ws3.columns = [{ header: "Mã", key: "code", width: 8 }, { header: "Tiêu chí", key: "name", width: 50 }, { header: "Điểm chuẩn", key: "max", width: 9 },
    ...views.flatMap((v) => [{ header: `${v.snapshot.code} – Thực tế`, key: `${v.id}_v`, width: 12 }, { header: `${v.snapshot.code} – Điểm`, key: `${v.id}_s`, width: 10 }])];
  head(ws3);
  const latest = (v: (typeof views)[number]) => [...v.stages].reverse().find((x) => x.input) ?? null;
  for (const c of cfg.criteria) {
    const row: Record<string, unknown> = { code: c.code, name: c.name, max: c.maxScore };
    for (const v of views) { const l = latest(v); const val = l?.input?.values[c.code]; row[`${v.id}_v`] = val === "NA" ? "N/A" : val ?? null; const sc = l?.result?.items[c.code]; row[`${v.id}_s`] = sc === "NA" ? "N/A" : sc ?? null; }
    ws3.addRow(row);
  }
  const info = wb.addWorksheet("Thông tin");
  info.addRows([
    ["Đợt xét", period.name], ["Mẫu KPI", (views[0]?.snapshot.template.name) ?? ""],
    ["Xuất lúc", new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })], ["Người xuất", actor.fullName],
    ["Ghi chú", s.official ? "Điểm chính thức — mọi phiếu đã được BLĐ chốt" : "Điểm tạm tính — còn phiếu chưa chốt"],
    ["", period.isDemo ? "DỮ LIỆU MINH HỌA – không dùng cho quyết định khen thưởng" : ""],
  ]);
  info.getColumn(1).width = 14; info.getColumn(2).width = 70;
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), fileName: `kpi-cum-${period.code}.xlsx`, rows: s.rows.length };
}

/** Đọc 1 phiếu từ file mẫu V8 (sheet "3. Bảng chấm chi tiết"); ưu tiên phiếu có mã cụm trùng, không có thì lấy phiếu đầu tiên có dữ liệu */
export async function parseV8Workbook(buffer: Buffer, cfg: SiteKpiConfig, siteCode: string, column: "G" | "I" | "K" = "G") {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  const ws = wb.worksheets.find((x) => x.name.toLowerCase().includes("bảng chấm chi tiết")) ?? wb.worksheets.find((x) => x.name.startsWith("3"));
  if (!ws) throw invalid('Không tìm thấy sheet "3. Bảng chấm chi tiết" của mẫu V8');
  const isFormula = (cell: ExcelJS.Cell) => { const v = cell.value as unknown; return !!v && typeof v === "object" && ("formula" in (v as object) || "sharedFormula" in (v as object)); };
  const val = (cell: ExcelJS.Cell): unknown => {
    const v = cell.value as unknown;
    if (v && typeof v === "object" && ("formula" in (v as object) || "sharedFormula" in (v as object) || "result" in (v as object))) {
      const res = (v as { result?: unknown }).result;
      if (res !== undefined && !(res && typeof res === "object" && "error" in (res as object))) return res;
      // Công thức chưa có kết quả lưu sẵn (file chưa mở/tính lại trong Excel): mẫu V8 cột I/K
      // là công thức chép từ cột trước (=IF(G="","",G)) → lấy giá trị cột liền trước.
      const prev = { I: "G", K: "I" }[cell.address.replace(/\d+$/, "")];
      return prev ? val(ws.getCell(`${prev}${cell.row}`)) : null;
    }
    if (v && typeof v === "object" && "richText" in (v as object)) return (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
    return v;
  };
  // Tìm các phiếu: dòng có mã "1.1" ở cột B (bỏ dòng 1.1 của checklist bước 6 — ô G là công thức)
  const blocks: { start: number; code: string }[] = [];
  ws.eachRow((row, r) => { if (String(val(row.getCell("B")) ?? "").trim() === "1.1" && !isFormula(row.getCell("G"))) blocks.push({ start: r, code: String(val(row.getCell("G")) ?? "").trim() }); });
  if (!blocks.length) throw invalid("File không đúng mẫu V8: không thấy phiếu nào (mục 1.1 Mã cụm)");
  const pick = blocks.find((b) => b.code.toUpperCase() === siteCode.toUpperCase()) ?? blocks.find((b) => b.code) ?? blocks[0];
  const idx = blocks.indexOf(pick);
  const end = blocks[idx + 1]?.start ?? ws.rowCount + 1;
  const rowOf = new Map<string, number>();
  for (let r = pick.start; r < end; r++) {
    const code = String(val(ws.getRow(r).getCell("B")) ?? "").trim();
    if (code && !rowOf.has(code)) rowOf.set(code, r);
  }
  const get = (code: string, col: string): unknown => { const r = rowOf.get(code); return r ? val(ws.getRow(r).getCell(col)) : null; };
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null);
  const input: SiteKpiInput = emptySiteKpiInput();
  input.contractCount = num(get("1.4", "G")); input.contractValue = num(get("1.5", "G")); input.plan = num(get("2.1", "E"));
  input.actualSL = num(get("2.2", column)); input.slCum = num(get("3.1", column)); input.penalty = num(get("3.2", column)); input.unresolved = num(get("3.3", column));
  input.iv1a = num(get("IV.1a", column));
  if (input.contractCount !== null) input.contractCount = Math.round(input.contractCount);
  if (input.iv1a !== null) input.iv1a = Math.round(input.iv1a);
  const warnings: string[] = [];
  for (const c of cfg.criteria) {
    if (!rowOf.has(c.code)) { warnings.push(`Không thấy tiêu chí ${c.code} trong file`); continue; }
    const raw = get(c.code, column);
    if (typeof raw === "string" && raw.trim().toUpperCase() === "N/A") { if (c.allowNa) input.values[c.code] = "NA"; else warnings.push(`${c.code}: file ghi N/A nhưng tiêu chí không được N/A — bỏ qua`); continue; }
    input.values[c.code] = num(raw);
  }
  return { input: siteKpiInputSchema.parse(input), foundCode: pick.code || null, matched: pick.code.toUpperCase() === siteCode.toUpperCase(), sheets: blocks.length, warnings };
}

/** Nhập file V8 vào cột đang xử lý (chỉ người đang tới lượt) — trả về số liệu để xem lại rồi mới Lưu */
export async function importV8ForSheet(actor: Actor, sheetId: string, buffer: Buffer) {
  const v = await getSheetView(actor, sheetId);
  if (!v.access.edit || v.access.editStage === null) throw forbidden("Phiếu không ở bước của bạn");
  const column = (["G", "I", "K"] as const)[v.access.editStage];
  return parseV8Workbook(buffer, v.config, v.snapshot.code, column);
}
