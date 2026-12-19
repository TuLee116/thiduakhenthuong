/**
 * DỮ LIỆU THỬ KPI CỤM từ file "KPI_15_cum_CT_BCH_V…_du_lieu_gia_dinh.xlsx" (quản trị đợt):
 *  - Đọc sheet "4. Thông tin cụm công trình" (số liệu BKS) + từng sheet cụm "5.xx" (cột Cấp 1 G · BKS J · Lãnh đạo L, diễn giải cột I).
 *  - Khớp phiếu trong đợt theo MÃ CỤM, không khớp thì theo TÊN CỤM (mã trên hệ thống có thể khác file); phiếu đã chốt thì bỏ qua.
 *  - Ghi: Thông tin cụm (target) + số liệu 3 cột → phiếu CHỐT (điểm chính thức = cột Lãnh đạo), như đã chấm đủ 3 cấp.
 *  - Lưu trạng thái cũ của từng phiếu → "Xóa dữ liệu thử" khôi phục đúng như trước khi điền. Ghi nhật ký.
 */
import ExcelJS from "exceljs";
import { EvalStatus, PeriodStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { canAdmin, type Actor } from "@/lib/auth";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { computeStage, siteKpiConfigSchema, type SiteKpiConfig, type SiteKpiInput } from "@/server/kpi/site-kpi";

const TAG = "kpi-cum-thu:";
/** Dòng của sheet cụm (file V18 / V20 / V21) → mã mục */
const TC3_ROWS: Record<number, string> = { 36: "I.1", 37: "I.2", 38: "I.3", 39: "I.4", 40: "I.5", 42: "II.1", 43: "II.2", 44: "II.3", 45: "II.4", 46: "II.5", 48: "III.1", 49: "III.2", 50: "III.3", 51: "III.4", 53: "IV.1", 55: "IV.2", 56: "IV.3", 57: "IV.4" };
/** Ô diễn giải (cột I) Cấp 1 nhập */
const NOTE_ROWS: Record<number, string> = { 24: "2.1", 25: "2.2", 26: "2.3", 30: "2.6", ...TC3_ROWS, 54: "IV.1a", 58: "IV.5" };
const STAGE_COLS = ["G", "J", "L"] as const;

type Cell = ExcelJS.CellValue;
function val(v: Cell): string | number | boolean | Date | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && !(v instanceof Date)) {
    if ("result" in v) return val(v.result as Cell);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("error" in v) return null;
    return null;
  }
  return v as string | number | boolean | Date;
}
/**
 * Giá trị ô, kể cả ô công thức mà ExcelJS bỏ mất kết quả lưu sẵn khi kết quả = 0:
 * =IF(X="","",X) → giá trị X · ='Sheet'!$C$5 → ô đó · SUM(...) không có kết quả → 0.
 */
function cellOf(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, addr: string, depth = 0): Cell {
  const v = ws.getCell(addr).value;
  if (depth > 6 || !v || typeof v !== "object" || v instanceof Date || !("formula" in v || "sharedFormula" in v)) return v;
  if ("result" in v && v.result !== undefined) return v;
  let f = String(("formula" in v ? v.formula : "") ?? "").replace(/\$/g, "");
  if (!f && "sharedFormula" in v) {
    // Công thức dùng chung: lấy công thức ô gốc, dời tham chiếu theo số dòng chênh (dạng IF(X="","",X))
    const master = ws.getCell(String(v.sharedFormula)).value;
    const mf = master && typeof master === "object" && "formula" in master ? String(master.formula).replace(/\$/g, "") : "";
    const d = Number(/\d+$/.exec(addr)![0]) - Number(/\d+$/.exec(String(v.sharedFormula))![0]);
    f = mf.replace(/([A-Z]+)(\d+)/g, (_m, c: string, r: string) => `${c}${Number(r) + d}`);
  }
  const same = /^IF\(([A-Z]+\d+)="","",\1\)$/.exec(f);
  if (same) return cellOf(wb, ws, same[1], depth + 1);
  const other = /^'?([^'!]+)'?!([A-Z]+\d+)$/.exec(f);
  if (other) { const o = wb.getWorksheet(other[1]); return o ? cellOf(wb, o, other[2], depth + 1) : null; }
  const ref = /^([A-Z]+\d+)$/.exec(f);
  if (ref) return cellOf(wb, ws, ref[1], depth + 1);
  if (/^SUM\(/i.test(f)) return 0;
  return null;
}
const num = (v: Cell) => { const x = val(v); return typeof x === "number" && Number.isFinite(x) ? x : null; };
const str = (v: Cell) => { const x = val(v); return x === null ? "" : String(x).trim(); };

export type FileCluster = { sheet: string; code: string; name: string; stages: SiteKpiInput[] };

/** Đọc file dữ liệu giả định → mỗi cụm 3 cột số liệu (Cấp 1 / BKS / Lãnh đạo) */
export async function parseTestFile(buf: Buffer): Promise<FileCluster[]> {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  const info = wb.worksheets.find((w) => /thông tin cụm/i.test(w.name));
  if (!info) throw invalid("File không có sheet “4. Thông tin cụm công trình”");
  const infoRow = new Map<string, number>();
  for (let r = 1; r <= info.rowCount; r++) { const c = str(info.getCell(`C${r}`).value); if (c) infoRow.set(c.toUpperCase(), r); }
  const out: FileCluster[] = [];
  for (const ws of wb.worksheets.filter((w) => /^5\.\d+/.test(w.name))) {
    const code = str(cellOf(wb, ws, "D8"));
    const r = infoRow.get(code.toUpperCase());
    if (!code || !r) continue;
    const g = (col: string) => cellOf(wb, info, `${col}${r}`);
    const at = (a: string) => cellOf(wb, ws, a);
    const noCommit = str(at("G20")) === "Không áp dụng";
    const ex = str(at("G21"));
    const base = {
      contractCount: num(g("E")) === null ? null : Math.round(num(g("E"))!), contractValue: num(g("F")), plan: num(g("H")), actualSL: num(g("I")),
      docValue: num(g("J")), penalty: num(g("M")), unresolved: num(g("N")), slCum: null, noCommit: noCommit || undefined,
      explain: (ex === "Phù hợp" || ex === "Không phù hợp" || ex === "Chưa có" ? ex : null) as SiteKpiInput["explain"],
    };
    const stages = STAGE_COLS.map((col, k): SiteKpiInput => {
      const values: SiteKpiInput["values"] = {};
      for (const [row, c] of Object.entries(TC3_ROWS)) {
        const v = val(at(`${col}${row}`));
        values[c] = v === "Không áp dụng" ? "NA" : typeof v === "number" ? v : null;
      }
      const notes: Record<string, string> = {};
      if (k === 0) for (const [row, c] of Object.entries(NOTE_ROWS)) {
        const t = str(at(`I${row}`));
        if (t && t !== "—") notes[c] = t.slice(0, 500);
      }
      const on = str(at(`${col}30`));
      const iv1a = num(at(`${col}54`));
      return { ...base, iv1a: iv1a === null ? null : Math.round(iv1a), onTime: on === "Có" || on === "Không" ? on : null, values, ...(k === 0 && Object.keys(notes).length ? { notes } : {}) };
    });
    out.push({ sheet: ws.name, code, name: str(at("D9")) || code, stages });
  }
  if (!out.length) throw invalid("Không thấy sheet cụm “5.xx” nào khớp mã cụm ở sheet Thông tin cụm công trình");
  return out;
}

type Before = { id: string; target: Prisma.JsonValue; status: EvalStatus; stage: number; submittedAt: string | null; finalizedAt: string | null; returnReason: string | null; entries: { stage: number; input: Prisma.JsonValue; byUserId: string | null }[] };
export type TestFillPreview = {
  batchId: string | null; fileName: string;
  rows: { code: string; name: string; sheetId: string | null; status: "fill" | "finalized" | "missing"; total: number | null; result: string | null | undefined; missing: string[] }[];
};

const assertAdmin = (a: Actor) => { if (!canAdmin(a, "dot-xet")) throw forbidden("Chỉ quản trị đợt xét"); };

async function periodSheets(periodId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId }, select: { status: true, siteKpiTemplateId: true } });
  if (!p) throw notFound("Không tìm thấy đợt");
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố");
  return prisma.siteKpiSheet.findMany({ where: { periodId }, include: { entries: true } });
}

/** Xem trước: khớp mã cụm, điểm sẽ ra (cột Lãnh đạo) — chưa ghi gì; trả batchId để ghi */
export async function previewTestFill(actor: Actor, periodId: string, fileName: string, buf: Buffer): Promise<TestFillPreview> {
  assertAdmin(actor);
  const file = await parseTestFile(buf);
  const sheets = await periodSheets(periodId);
  const byCode = new Map(sheets.map((s) => [String((s.snapshot as { code?: string }).code ?? "").toUpperCase(), s]));
  // Mã cụm trên hệ thống có thể khác file (vd CT01 ↔ KV1-BN) → khớp tiếp theo tên cụm (bỏ chữ "Cụm", không phân biệt hoa thường)
  const nm = (x: string) => x.normalize("NFC").replace(/^cụm\s+/i, "").replace(/\s+/g, " ").trim().toLowerCase();
  const byName = new Map<string, (typeof sheets)[number] | null>();
  for (const s of sheets) { const k = nm(String((s.snapshot as { name?: string }).name ?? "")); byName.set(k, byName.has(k) ? null : s); }
  const rows: TestFillPreview["rows"] = [];
  const plan: { sheetId: string; stages: SiteKpiInput[] }[] = [];
  for (const c of file) {
    const s = byCode.get(c.code.toUpperCase()) ?? byName.get(nm(c.name)) ?? undefined;
    if (!s) { rows.push({ code: c.code, name: c.name, sheetId: null, status: "missing", total: null, result: null, missing: [] }); continue; }
    const cfg = siteKpiConfigSchema.parse(s.config) as SiteKpiConfig;
    const r = computeStage(cfg, c.stages[2]);
    const missing = [...new Set(c.stages.flatMap((x) => computeStage(cfg, x).missing))];
    if (s.status === EvalStatus.FINALIZED) { rows.push({ code: c.code, name: c.name, sheetId: s.id, status: "finalized", total: r.aTemp, result: r.result, missing }); continue; }
    rows.push({ code: c.code, name: c.name, sheetId: s.id, status: "fill", total: r.aTemp, result: r.result, missing });
    plan.push({ sheetId: s.id, stages: c.stages });
  }
  const batch = plan.length ? await prisma.importBatch.create({ data: { createdById: actor.id, fileName: `${TAG}${periodId}:${fileName}`, rows: { kind: "sitekpi-test", periodId, plan } as unknown as Prisma.InputJsonValue, errorCount: 0 } }) : null;
  return { batchId: batch?.id ?? null, fileName, rows };
}

/** Ghi dữ liệu thử: Thông tin cụm + 3 cột → phiếu chốt; lưu trạng thái cũ để xóa */
export async function commitTestFill(actor: Actor, batchId: string) {
  assertAdmin(actor);
  const b = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!b || !b.fileName.startsWith(TAG)) throw notFound("Không tìm thấy bản xem trước — tải file lên lại");
  if (b.committedAt) throw conflict("Bản này đã được ghi");
  if (Date.now() - b.createdAt.getTime() > 60 * 60_000) throw invalid("Bản xem trước đã quá 1 giờ — tải file lên lại");
  const { periodId, plan } = b.rows as { periodId: string; plan: { sheetId: string; stages: SiteKpiInput[] }[] };
  return prisma.$transaction(async (tx) => {
    const done = await tx.importBatch.updateMany({ where: { id: batchId, committedAt: null }, data: { committedAt: new Date() } });
    if (!done.count) throw conflict("Bản này đã được ghi");
    const before: Before[] = [];
    const now = new Date();
    for (const p of plan) {
      const s = await tx.siteKpiSheet.findUnique({ where: { id: p.sheetId }, include: { entries: true } });
      if (!s || s.periodId !== periodId || s.status === EvalStatus.FINALIZED) continue;
      before.push({ id: s.id, target: s.target, status: s.status, stage: s.stage, submittedAt: s.submittedAt?.toISOString() ?? null, finalizedAt: s.finalizedAt?.toISOString() ?? null, returnReason: s.returnReason, entries: s.entries.map((e) => ({ stage: e.stage, input: e.input, byUserId: e.byUserId })) });
      const i = p.stages[0];
      const target = { contractCount: i.contractCount, contractValue: i.contractValue, plan: i.plan, actualSL: i.actualSL, docValue: i.docValue ?? null, penalty: i.penalty, unresolved: i.unresolved, noCommit: !!i.noCommit, explain: i.explain ?? null, note: "Dữ liệu thử (file giả định)" };
      const by = [s.preparerId, s.checkerId, s.finalizerId];
      for (const [k, input] of p.stages.entries())
        await tx.siteKpiEntry.upsert({ where: { sheetId_stage: { sheetId: s.id, stage: k } }, create: { sheetId: s.id, stage: k, input: input as unknown as Prisma.InputJsonValue, byUserId: by[k] }, update: { input: input as unknown as Prisma.InputJsonValue, byUserId: by[k] } });
      await tx.siteKpiSheet.update({ where: { id: s.id }, data: { target, status: EvalStatus.FINALIZED, stage: 2, submittedAt: s.submittedAt ?? now, finalizedAt: now, returnReason: null, version: { increment: 1 } } });
    }
    await tx.importBatch.update({ where: { id: batchId }, data: { rows: { ...(b.rows as object), before } as unknown as Prisma.InputJsonValue } });
    await audit({ actorId: actor.id, action: "sitekpi.test_filled", entityType: "Period", entityId: periodId, reason: b.fileName.split(":").slice(2).join(":"), after: { sheets: before.length, batchId } }, tx);
    return { filled: before.length };
  }, { timeout: 120_000 });
}

/** Lần điền thử gần nhất chưa xóa của đợt */
export async function lastTestFill(periodId: string) {
  const list = await prisma.importBatch.findMany({ where: { fileName: { startsWith: `${TAG}${periodId}:` }, committedAt: { not: null } }, orderBy: { createdAt: "desc" }, take: 10 });
  const b = list.find((x) => !(x.rows as { revertedAt?: string }).revertedAt);
  return b ? { batchId: b.id, at: b.committedAt!, fileName: b.fileName.split(":").slice(2).join(":"), sheets: ((b.rows as { before?: Before[] }).before ?? []).length } : null;
}

/** Xóa dữ liệu thử: đưa từng phiếu về đúng trạng thái trước khi điền (Thông tin cụm, số liệu, trạng thái) */
export async function revertTestFill(actor: Actor, batchId: string) {
  assertAdmin(actor);
  const b = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!b || !b.fileName.startsWith(TAG) || !b.committedAt) throw notFound("Không tìm thấy lần điền thử");
  const rows = b.rows as { periodId: string; before?: Before[]; revertedAt?: string };
  if (rows.revertedAt) throw conflict("Đã xóa dữ liệu thử này");
  const p = await prisma.period.findUnique({ where: { id: rows.periodId }, select: { status: true } });
  if (p?.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố — không xóa được");
  return prisma.$transaction(async (tx) => {
    let n = 0;
    for (const x of rows.before ?? []) {
      if (!(await tx.siteKpiSheet.findUnique({ where: { id: x.id }, select: { id: true } }))) continue;
      await tx.siteKpiEntry.deleteMany({ where: { sheetId: x.id } });
      for (const e of x.entries) await tx.siteKpiEntry.create({ data: { sheetId: x.id, stage: e.stage, input: e.input as Prisma.InputJsonValue, byUserId: e.byUserId } });
      await tx.siteKpiSheet.update({ where: { id: x.id }, data: { target: x.target === null ? Prisma.DbNull : (x.target as Prisma.InputJsonValue), status: x.status, stage: x.stage, submittedAt: x.submittedAt ? new Date(x.submittedAt) : null, finalizedAt: x.finalizedAt ? new Date(x.finalizedAt) : null, returnReason: x.returnReason, version: { increment: 1 } } });
      n++;
    }
    await tx.importBatch.update({ where: { id: batchId }, data: { rows: { ...rows, revertedAt: new Date().toISOString() } as unknown as Prisma.InputJsonValue } });
    await audit({ actorId: actor.id, action: "sitekpi.test_reverted", entityType: "Period", entityId: rows.periodId, after: { sheets: n, batchId } }, tx);
    return { reverted: n };
  }, { timeout: 120_000 });
}
