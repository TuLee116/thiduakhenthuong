/**
 * Excel "THÔNG TIN CỤM CÔNG TRÌNH" (BKS thiết lập) — như sheet 4 của file KPI cụm:
 * xuất bảng hiện có (ô vàng = ô nhập) · đọc lại file đã điền → trả số liệu để xem trước trên màn hình (bấm Lưu mới ghi).
 * Khớp dòng theo MÃ CỤM. Đơn vị tiền: tỷ đồng. Đọc được cả sheet "4. Thông tin cụm công trình" của file KPI cụm (chỉ dòng cụm).
 */
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { forbidden, invalid } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { canSetSiteTargets, siteTargetBoard } from "@/server/services/site-kpi-sheets";

const COLS = [
  { key: "code", h: "MÃ CỤM", w: 12 }, { key: "name", h: "CỤM CÔNG TRÌNH", w: 34 },
  { key: "contractCount", h: "SỐ CÔNG TRÌNH\n(A.4)", w: 12, num: true },
  { key: "contractValue", h: "GIÁ TRỊ HĐ ĐÃ KÝ\n(A.5 · tỷ đồng)", w: 16, num: true },
  { key: "plan", h: "KẾ HOẠCH SL CAM KẾT\n(1.1 · tỷ đồng)", w: 18, num: true },
  { key: "noCommit", h: "KHÔNG KÝ CAM KẾT\n(1.1 · Có / để trống)", w: 16 },
  { key: "actualSL", h: "SL HOÀN THÀNH\n(1.2 = 2.1 · tỷ đồng)", w: 17, num: true },
  { key: "docValue", h: "DT THEO SL HỒ SƠ\n(IV.5 · tỷ đồng)", w: 16, num: true },
  { key: "penalty", h: "TỔNG PHẠT CĐT\n(2.2 · tỷ đồng)", w: 15, num: true },
  { key: "unresolved", h: "PHẠT CHƯA KHẮC PHỤC\n(2.3 · tỷ đồng)", w: 18, num: true },
  { key: "explain", h: "BKS ĐÁNH GIÁ GIẢI TRÌNH\n(1.4)", w: 20 },
  { key: "note", h: "NHẬN XÉT CỦA BKS", w: 34 },
] as const;
const YELLOW = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2B3" } } as const;
const NAVY = { type: "pattern", pattern: "solid", fgColor: { argb: "FF293F75" } } as const;
const EXPLAIN = ["Phù hợp", "Không phù hợp", "Chưa có"];
/** Cột sheet 4 của file KPI cụm (V21 / V22): E số CT · F giá trị HĐ · H SL cam kết · I SL hoàn thành · J SL hồ sơ · K tỷ lệ ("Không áp dụng" = không ký cam kết) · M tổng phạt · N phạt chưa khắc phục · Q giải trình · R nhận xét */
const KPI_COLS: Record<string, number> = { code: 3, contractCount: 5, contractValue: 6, plan: 8, noCommit: 11, actualSL: 9, docValue: 10, penalty: 13, unresolved: 14, explain: 17, note: 18 };
/** "Giải trình phù hợp" / "Chưa có giải trình" (file KPI) → Phù hợp / Chưa có */
const explainOf = (s: string) => { const t = s.replace(/^giải trình\s+/i, "").replace(/\s+giải trình$/i, "").trim(); return t ? t[0].toUpperCase() + t.slice(1) : ""; };

export async function exportSiteTargets(actor: Actor, periodId: string) {
  if (!canSetSiteTargets(actor)) throw forbidden("Chỉ Ban Kiểm soát / quản trị đợt xuất bảng Thông tin cụm");
  const p = await prisma.period.findUnique({ where: { id: periodId }, select: { name: true, code: true } });
  if (!p) throw invalid("Đợt xét không tồn tại");
  const rows = (await siteTargetBoard(actor, periodId)) ?? [];
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Thông tin cụm công trình", { views: [{ state: "frozen", xSplit: 2, ySplit: 5 }] });
  ws.columns = COLS.map((c) => ({ key: c.key, width: c.w }));
  ws.mergeCells(1, 1, 1, COLS.length);
  ws.getCell(1, 1).value = "THÔNG TIN CỤM CÔNG TRÌNH (BAN KIỂM SOÁT THIẾT LẬP)";
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF1E3A8A" } };
  ws.mergeCells(2, 1, 2, COLS.length);
  ws.getCell(2, 1).value = `Đợt: ${p.name} · Đơn vị tiền: tỷ đồng (VNĐ), vd 343,12 = 343,12 tỷ · Ô vàng = ô nhập; để trống = chưa có số liệu · Khớp dòng theo MÃ CỤM, không đổi mã`;
  ws.getCell(2, 1).font = { italic: true, size: 10, color: { argb: "FF475569" } };
  const head = ws.getRow(4);
  COLS.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.value = c.h; cell.fill = NAVY; cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
  });
  head.height = 42;
  const keys = ws.getRow(5); // dòng khoá kỹ thuật (ẩn) để đọc lại chắc chắn
  COLS.forEach((c, i) => { keys.getCell(i + 1).value = c.key; });
  keys.hidden = true;
  rows.forEach((r, i) => {
    const t = r.target;
    const row = ws.getRow(6 + i);
    row.values = [r.code, r.name, t?.contractCount ?? null, t?.contractValue ?? null, t?.noCommit ? null : t?.plan ?? null, t?.noCommit ? "Có" : null,
      t?.actualSL ?? null, t?.docValue ?? null, t?.penalty ?? null, t?.unresolved ?? null, t?.explain ?? null, t?.note ?? null];
    COLS.forEach((c, k) => {
      const cell = row.getCell(k + 1);
      cell.border = { top: { style: "hair" }, bottom: { style: "hair" }, left: { style: "thin" }, right: { style: "thin" } };
      if (k >= 2 && !r.locked) cell.fill = YELLOW;
      if ("num" in c && c.num) cell.numFmt = c.key === "contractCount" ? "0" : "#,##0.00##";
      if (c.key === "noCommit") cell.dataValidation = { type: "list", allowBlank: true, formulae: ['"Có"'] };
      if (c.key === "explain") cell.dataValidation = { type: "list", allowBlank: true, formulae: [`"${EXPLAIN.join(",")}"`] };
    });
    if (r.locked) row.getCell(2).value = `${r.name} (đã chốt — không nhận thay đổi)`;
  });
  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return { buffer, fileName: `Thong_tin_cum_${p.code}.xlsx`, rows: rows.length };
}

const numOf = (v: unknown): number | null | "bad" => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "object" && v && "result" in (v as object)) v = (v as { result: unknown }).result;
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : "bad";
  let t = String(v).trim().replace(/\s/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : "bad";
};
const txt = (v: unknown): string => {
  if (v && typeof v === "object" && "result" in (v as object)) return txt((v as { result: unknown }).result); // ô công thức → kết quả lưu sẵn
  return (v === null || v === undefined ? "" : typeof v === "object" && "richText" in (v as object) ? (v as { richText: { text: string }[] }).richText.map((x) => x.text).join("") : String(v)).trim();
};

/** Đọc file đã điền → số liệu theo từng phiếu cụm (chưa ghi) + cảnh báo */
export async function readSiteTargets(actor: Actor, periodId: string, buf: Buffer) {
  if (!canSetSiteTargets(actor)) throw forbidden("Chỉ Ban Kiểm soát / quản trị đợt nhập bảng Thông tin cụm");
  const board = (await siteTargetBoard(actor, periodId)) ?? [];
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  const ws = wb.worksheets.find((w) => w.name.toLowerCase().includes("thông tin")) ?? wb.worksheets[0];
  if (!ws) throw invalid("File không có sheet nào");
  // Tìm dòng khoá kỹ thuật (do hệ thống xuất); file KPI cụm (sheet 4 của KPI_xx_cum_CT_BCH_V…: B = STT, C = MÃ CỤM); không thì theo thứ tự cột mẫu
  let keyRow = 0, kpiRow = 0;
  for (let r = 1; r <= Math.min(ws.rowCount, 15); r++) {
    if (txt(ws.getRow(r).getCell(1).value) === "code" && txt(ws.getRow(r).getCell(3).value) === "contractCount") { keyRow = r; break; }
    if (txt(ws.getRow(r).getCell(2).value).toUpperCase() === "STT" && txt(ws.getRow(r).getCell(3).value).toUpperCase() === "MÃ CỤM") { kpiRow = r; break; }
  }
  const colOf: Record<string, number> = {};
  if (keyRow) ws.getRow(keyRow).eachCell((c, i) => { colOf[txt(c.value)] = i; });
  else if (kpiRow) Object.assign(colOf, KPI_COLS);
  else COLS.forEach((c, i) => { colOf[c.key] = i + 1; });
  const start = keyRow ? keyRow + 1 : kpiRow ? kpiRow + 2 : 6;
  const out: Record<string, Record<string, unknown>> = {};
  const warnings: string[] = [];
  let read = 0;
  for (let r = start; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const code = txt(row.getCell(colOf.code ?? 1).value);
    if (!code) continue;
    if (kpiRow && !/^\d+$/.test(txt(row.getCell(2).value))) continue; // file KPI: chỉ dòng cụm (STT số), bỏ dòng khu vực / công trình
    const b = board.find((x) => x.code.toUpperCase() === code.toUpperCase());
    if (!b) { warnings.push(`Dòng ${r}: mã cụm “${code}” không có phiếu trong đợt`); continue; }
    if (b.locked) { warnings.push(`${code}: phiếu đã chốt — bỏ qua`); continue; }
    const rec: Record<string, unknown> = {};
    for (const c of COLS.filter((x) => "num" in x && x.num)) {
      const n = numOf(row.getCell(colOf[c.key]).value);
      if (n === "bad") { warnings.push(`${code}: ô “${c.h.split("\n")[0]}” không phải số — bỏ trống`); rec[c.key] = null; } else rec[c.key] = c.key === "contractCount" && n !== null ? Math.round(n) : n;
    }
    const nc = txt(row.getCell(colOf.noCommit).value).toLowerCase();
    rec.noCommit = ["có", "co", "x", "1", "true", "không ký"].includes(nc) || (!!kpiRow && nc === "không áp dụng");
    const ex = explainOf(txt(row.getCell(colOf.explain).value));
    rec.explain = EXPLAIN.find((x) => x.toLowerCase() === ex.toLowerCase()) ?? null;
    if (ex && !rec.explain) warnings.push(`${code}: giải trình “${ex}” không hợp lệ (Phù hợp / Không phù hợp / Chưa có) — bỏ trống`);
    rec.note = txt(row.getCell(colOf.note).value).slice(0, 500) || null;
    out[b.sheetId] = rec; read++;
  }
  if (!read) throw invalid(`Không đọc được dòng cụm nào — kiểm tra cột MÃ CỤM${warnings.length ? ` (${warnings.slice(0, 3).join("; ")})` : ""}`);
  return { rows: out, read, warnings };
}
