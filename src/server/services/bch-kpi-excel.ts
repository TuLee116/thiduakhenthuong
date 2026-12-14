/**
 * Xuất 1 phiếu KPI cá nhân theo chức danh ra Excel theo bố cục mẫu B4: cột Người đánh giá cấp 1 + cột BKS duyệt,
 * tổng điểm / ĐKKC / điểm A / xếp loại / xét thi đua, khối ký — để lưu hồ sơ, in ký.
 */
import ExcelJS from "exceljs";
import { assertExcel, type Actor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { BchCriterion } from "@/server/kpi/bch-kpi";
import { getBchView } from "./bch-kpi-sheets";

const GROUP_NAME: Record<string, string> = { I: "AN TOÀN", II: "CHẤT LƯỢNG", III: "TIẾN ĐỘ", IV: "HIỆU QUẢ" };
const isPct = (c: BchCriterion) => c.unit === "%";
const normText = (c: BchCriterion, projects: number | null | undefined) => {
  if (c.normPerProject !== undefined) return projects ? `${c.normPerProject * projects} (${c.normPerProject}/dự án)` : `${c.normPerProject}/dự án`;
  if (typeof c.norm === "number") return isPct(c) ? `${(c.norm * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%` : c.norm.toLocaleString("vi-VN");
  return c.norm ?? "";
};
/** Thực tế: % hiển thị dạng số phần trăm (0,95 → 95%) */
const valText = (c: BchCriterion, v: unknown) => (v === null || v === undefined ? "" : typeof v === "number" ? (isPct(c) ? `${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%` : v) : String(v));
const pts = (v: number | "NA" | undefined) => (v === undefined ? null : v === "NA" ? "N/A" : v);

export async function exportBchSheet(actor: Actor, id: string) {
  assertExcel(actor);
  const v = await getBchView(actor, id);
  const sheet = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id }, select: { finalizedAt: true } });
  const t = v.config.title, snap = v.snapshot;
  // Cột duyệt = số chính thức cuối cùng (Lãnh đạo nếu đã nhận, không thì BKS)
  const fin = v.stages[2]?.input ? 2 : 1;
  const s1 = v.stages[fin].input;
  // Căn cứ điều chỉnh: của BKS + Lãnh đạo (Lãnh đạo ghi đè cùng tiêu chí)
  const in1 = s1 ? { ...s1, bksNotes: { ...(v.stages[1].input?.bksNotes ?? {}), ...(fin === 2 ? s1.bksNotes ?? {} : {}) } } : s1;
  const in0 = v.stages[0].input;
  const [r0, r1] = [v.stages[0].result, v.stages[fin].result];
  const projects = in1?.projects ?? in0?.projects ?? null;
  const official = v.status === "FINALIZED";

  const wb = new ExcelJS.Workbook();
  wb.creator = "He thong thi dua khen thuong";
  const ws = wb.addWorksheet(`${String(t.no).padStart(2, "0")}. ${t.name}`.slice(0, 31).replace(/[\\/?*[\]:]/g, "-"), {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
  });
  ws.columns = [{ width: 6 }, { width: 46 }, { width: 9 }, { width: 14 }, { width: 9 }, { width: 11 }, { width: 9 }, { width: 30 }, { width: 11 }, { width: 9 }, { width: 30 }];
  const N = 11;
  const thin = { style: "thin" as const, color: { argb: "FF94A3B8" } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
  const line = (text: string, opts: { bold?: boolean; size?: number; center?: boolean; color?: string } = {}) => {
    const r = ws.addRow([text]);
    ws.mergeCells(r.number, 1, r.number, N);
    r.getCell(1).font = { bold: opts.bold, size: opts.size ?? 11, color: opts.color ? { argb: opts.color } : undefined };
    r.getCell(1).alignment = { horizontal: opts.center ? "center" : "left", vertical: "middle", wrapText: true };
    return r;
  };

  line("PHIẾU ĐÁNH GIÁ KPI CÁ NHÂN – BAN CHỈ HUY CÔNG TRƯỜNG", { bold: true, size: 14, center: true });
  line(`${v.period.name} · ${snap.template.name}`, { center: true });
  if (v.period.isDemo) line("DỮ LIỆU MINH HỌA – không dùng cho quyết định khen thưởng", { bold: true, center: true, color: "FFB91C1C" });
  ws.addRow([]);
  const info: [string, string][] = [
    ["Họ và tên", `${snap.fullName} (${snap.code})`],
    ["Chức danh KPI", `${t.no}. ${t.name} — cấp ${snap.title.grade}`],
    ["Chức vụ · Phòng ban", `${snap.position} · ${snap.department}`],
    ["Cụm công trình", snap.site ? `${snap.site.code} – ${snap.site.name}` : "Chưa gắn cụm"],
    ["Trạng thái", official ? `BKS đã duyệt (điểm chính thức)${sheet.finalizedAt ? ` – ${sheet.finalizedAt.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}` : ""}` : "Chưa duyệt – điểm tạm tính"],
  ];
  if (t.projects) info.push([`${t.projects.code} ${t.projects.label}`, projects === null ? "Chưa nhập" : String(projects)]);
  for (const [k, val] of info) {
    const r = ws.addRow([k, "", val]);
    ws.mergeCells(r.number, 1, r.number, 2);
    ws.mergeCells(r.number, 3, r.number, N);
    r.getCell(1).font = { bold: true };
  }
  ws.addRow([]);

  // Tiêu đề bảng (2 dòng)
  const h1 = ws.addRow(["STT", "Tiêu chí đánh giá", "ĐVT", "Định mức / Mục tiêu", "Trọng số (%)", "NGƯỜI ĐÁNH GIÁ CẤP 1", "", "", "BKS DUYỆT (chính thức)", "", ""]);
  const h2 = ws.addRow(["", "", "", "", "", "Thực tế", "Điểm", "Diễn giải / Mô tả", "Thực tế", "Điểm", "Căn cứ điều chỉnh"]);
  for (const c of [1, 2, 3, 4, 5]) ws.mergeCells(h1.number, c, h2.number, c);
  ws.mergeCells(h1.number, 6, h1.number, 8);
  ws.mergeCells(h1.number, 9, h1.number, 11);
  for (const r of [h1, h2]) r.eachCell({ includeEmpty: true }, (cell, col) => {
    cell.font = { bold: true }; cell.border = box; cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = fill(col >= 9 ? "FFD1FAE5" : "FFDCE8F7");
  });
  ws.views = [{ state: "frozen", ySplit: h2.number }];

  const changed = new Set(v.changed);
  const roman = ["I", "II", "III", "IV"];
  for (const g of t.groups) {
    const cs = t.criteria.filter((c) => c.group === g.code);
    const gw = cs.reduce((a, c) => a + c.weight, 0);
    const gr = ws.addRow([roman[roman.indexOf(g.code)] ?? g.code, g.name || GROUP_NAME[g.code], "", "", gw, "", pts(r0?.groups[g.code]), v.dkkc[g.code as "I"] ? "Vi phạm ĐKKC – nhóm 0 điểm" : "", "", pts(r1?.groups[g.code]), ""]);
    gr.eachCell({ includeEmpty: true }, (cell) => { cell.font = { bold: true }; cell.border = box; cell.fill = fill("FFF1F5F9"); });
    if (v.dkkc[g.code as "I"]) gr.getCell(8).font = { bold: true, color: { argb: "FFB91C1C" } };
    for (const c of cs) {
      const k = String(c.no);
      const row = ws.addRow([
        c.no, c.name, c.unit ?? "", normText(c, projects), c.weight,
        valText(c, in0?.values[k]), pts(r0?.items[k]), in0?.notes[k] ?? "",
        valText(c, in1?.values[k]), pts(r1?.items[k]), in1?.bksNotes?.[k] ?? "",
      ]);
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        cell.border = box;
        cell.alignment = { vertical: "top", wrapText: true, horizontal: col === 2 || col === 8 || col === 11 ? "left" : "center" };
      });
      if (changed.has(k)) for (const col of [9, 10]) row.getCell(col).font = { bold: true, color: { argb: "FFDC2626" } };
      if (c.sub) {
        const sr = ws.addRow([c.sub.code, `   ${c.sub.name}`, c.sub.unit ?? "", "", "", in0?.subs?.[k] ?? "", "", "", in1?.subs?.[k] ?? "", "", ""]);
        sr.eachCell({ includeEmpty: true }, (cell, col) => { cell.border = box; cell.font = { italic: true }; cell.alignment = { horizontal: col === 2 ? "left" : "center", wrapText: true }; });
      }
    }
  }
  const sum = (label: string, a: unknown, b: unknown, bold = false) => {
    const r = ws.addRow(["", label, "", "", "", "", a ?? "", "", "", b ?? "", ""]);
    ws.mergeCells(r.number, 2, r.number, 5);
    r.eachCell({ includeEmpty: true }, (cell) => { cell.border = box; cell.font = { bold: true, size: bold ? 12 : 11 }; cell.fill = fill(bold ? "FFFEF3C7" : "FFF8FAFC"); cell.alignment = { horizontal: "center", vertical: "middle" }; });
    r.getCell(2).alignment = { horizontal: "right" };
  };
  sum("TỔNG ĐIỂM (quy đổi N/A, chưa áp ĐKKC)", r0?.total, r1?.total);
  sum("Giới hạn điểm theo ĐKKC", r0 && r0.cap < 100 ? r0.cap : "—", r1 && r1.cap < 100 ? r1.cap : "—");
  sum("ĐIỂM A", r0?.a, r1?.a, true);
  sum("XẾP LOẠI", r0?.classification, r1?.classification, true);
  ws.addRow([]);

  line("KẾT LUẬN", { bold: true });
  const dk = (["I", "II", "III", "IV"] as const).filter((g) => v.dkkc[g]);
  const concl: [string, string][] = [
    ["Điểm chính thức", official && r1 ? `${r1.a.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} – ${r1.classification}` : "Chưa có (BKS chưa duyệt)"],
    ["Vi phạm ĐKKC", dk.length ? dk.map((g) => `${GROUP_NAME[g]}${t.dkkc[g] ? ` (${t.dkkc[g]}${v.config.dkkc[t.dkkc[g]!] ? `: ${v.config.dkkc[t.dkkc[g]!].content}` : ""})` : ""}`).join("; ") : "Không"],
    ["Lỗi KPI công trình (I.1, II.1, IV.3, IV.5)", v.dkkc.LT ? "Có" : "Không"],
    ["Xếp loại KPI cụm", v.cluster ? `${v.cluster.code} – ${v.cluster.official ? v.cluster.classification ?? "—" : "chưa chốt"}${v.cluster.a !== null ? ` (${v.cluster.a.toLocaleString("vi-VN", { maximumFractionDigits: 2 })})` : ""}` : "Chưa có phiếu KPI cụm"],
    ["Số tiêu chí BKS điều chỉnh", v.changed.length ? `${v.changed.length} (tiêu chí ${v.changed.join(", ")})` : "0"],
    ["Xét thi đua", v.award?.text ?? "—"],
  ];
  for (const [k, val] of concl) {
    const r = ws.addRow([k, "", "", "", val]);
    ws.mergeCells(r.number, 1, r.number, 4);
    ws.mergeCells(r.number, 5, r.number, N);
    r.getCell(1).font = { bold: true };
    r.getCell(5).alignment = { wrapText: true };
  }
  ws.addRow([]);
  const sig = ws.addRow(["NGƯỜI ĐƯỢC ĐÁNH GIÁ", "", "", "", "NGƯỜI ĐÁNH GIÁ CẤP 1", "", "", "", "BAN KIỂM SOÁT", "", ""]);
  const sigName = ws.addRow([snap.fullName, "", "", "", v.people.assessor.replace(/ \(.*\)$/, ""), "", "", "", v.people.reviewer.replace(/ \(.*\)$/, ""), "", ""]);
  for (const r of [sig, sigName]) {
    ws.mergeCells(r.number, 1, r.number, 4); ws.mergeCells(r.number, 5, r.number, 8); ws.mergeCells(r.number, 9, r.number, 11);
    for (const c of [1, 5, 9]) r.getCell(c).alignment = { horizontal: "center" };
  }
  sig.eachCell((c) => { c.font = { bold: true }; });
  sigName.height = 70;
  for (const c of [1, 5, 9]) sigName.getCell(c).alignment = { horizontal: "center", vertical: "bottom" };
  line(`Xuất từ hệ thống lúc ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} bởi ${actor.fullName}. Ô chữ đỏ ở cột BKS: tiêu chí BKS điều chỉnh so với cấp 1.`, { size: 9, color: "FF64748B" });

  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), fileName: `kpi-bch-${snap.code}-${v.period.code}.xlsx` };
}
