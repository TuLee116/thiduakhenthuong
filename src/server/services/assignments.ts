/**
 * PHÂN CÔNG CHẤM CÁ NHÂN (người chấm Cấp 1 → CBNV được chấm)
 *  - Nguồn: file danh sách CBNV, cột "NGƯỜI ĐÁNH GIÁ" (kiêm nhiệm: 2–3 người, mỗi người 1 dòng trong ô).
 *  - Người chấm CHỈ thấy & chấm CBNV được phân công cho mình. KPI chức danh: kiêm nhiệm 2–3 người chấm → MỖI NGƯỜI 1 PHIẾU RIÊNG,
 *    điểm chung theo trọng số (bch-parts.ts). Phiếu tự luận cá nhân: cũng mỗi người chấm 1 phiếu riêng (essay-parts.ts).
 *  - Nhóm "Lãnh đạo" và "Không xét" → không đánh giá (không phân công).
 *  - Trọng số kiêm nhiệm: nếu file có sheet chứa cột "PHÂN BỔ TRỌNG SỐ" (mỗi dòng 1 cặp CBNV – người đánh giá, ví dụ sheet
 *    "THONG KE NGUOI DANH GIA"), đọc trọng số từng người đánh giá (khớp HỌ VÀ TÊN + NGÀY SINH + NGƯỜI ĐÁNH GIÁ); tổng mỗi CBNV phải = 100%.
 *    Ghi vào phân công → phiếu KPI chức danh / tự luận cá nhân dùng đúng trọng số này (bch-parts, essay-parts).
 *  - Sheet "CBNV chưa đủ 6 tháng" (vd "DS CHUA DU 6 THANG"): cũng phân công chấm; CBNV ở sheet này đánh dấu CHƯA ĐỦ 6 THÁNG
 *    (chỉ được đề xuất danh hiệu dành cho "Chưa đủ 6 tháng" / "Tất cả", không cần phiếu KPI), CBNV ở sheet chính = đủ 6 tháng.
 *  - Khớp người theo HỌ VÀ TÊN (không phân biệt hoa thường / khoảng trắng; tên có hậu tố "(GS)", "(QS)" khớp đúng hậu tố,
 *    nếu không có thì thử bỏ hậu tố khi chỉ có đúng 1 người trùng).
 */
import { EMAIL_RE, normalizeEmail } from "@/lib/email";
import ExcelJS from "exceljs";
import { fold } from "@/lib/text";
import { EvalStatus, PeriodStatus, Prisma } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertAdmin, type Actor } from "@/lib/auth";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { syncBchParts } from "./bch-parts";
import { syncEssayParts } from "./essay-parts";
import { noteWithNdg } from "@/lib/note";

/** Nhãn trong cột Người đánh giá nghĩa là KHÔNG đánh giá */
export const SKIP_LABELS = ["lãnh đạo", "lanh dao", "không xét", "khong xet"];

export const normName = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
const stripSuffix = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, "").trim();

/** Tách ô "Người đánh giá": xuống dòng, ; , hoặc dấu + */
export const splitEvaluators = (cell: string) => [...new Set(cell.split(/[\n;,+]+/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean))];

// ───────── Truy vấn dùng chung ─────────

/** CBNV được phân công cho người chấm */
export async function assignedUserIds(evaluatorId: string, db: Pick<Tx, "evalAssign"> = prisma) {
  return (await db.evalAssign.findMany({ where: { evaluatorId }, select: { userId: true } })).map((x) => x.userId);
}

export async function isAssigned(evaluatorId: string, userId: string, db: Pick<Tx, "evalAssign"> = prisma) {
  return !!(await db.evalAssign.findUnique({ where: { evaluatorId_userId: { evaluatorId, userId } } }));
}

/** Người chấm của từng CBNV (theo thứ tự nhập) */
export async function evaluatorsOf(userIds: string[], db: Pick<Tx, "evalAssign"> = prisma) {
  const rows = await db.evalAssign.findMany({ where: { userId: { in: userIds } }, orderBy: { createdAt: "asc" }, select: { userId: true, evaluatorId: true } });
  const m = new Map<string, string[]>();
  for (const r of rows) m.set(r.userId, [...(m.get(r.userId) ?? []), r.evaluatorId]);
  return m;
}

/** Danh sách người chấm Cấp 1 của 1 phiếu: người lập phiếu + mọi người được phân công cho CBNV đó */
export async function sheetAssessors(userId: string, firstId: string, db: Pick<Tx, "evalAssign"> = prisma) {
  return [...new Set([firstId, ...((await evaluatorsOf([userId], db)).get(userId) ?? [])])];
}

// ───────── Đọc file Excel ─────────

/** weights: { tên người đánh giá (chuẩn hoá): trọng số % } — từ sheet "Phân bổ trọng số" (nếu có); weightSheet: tên sheet đó */
type Parsed = { row: number; name: string; evaluators: string[]; skip: string | null; userId?: string; dob?: string; /** email trong file (undefined = file không có cột EMAIL) */ emails?: string[]; weights?: Map<string, number> | null; weightSheet?: string; /** dòng ở sheet "CBNV chưa đủ 6 tháng" */ short?: boolean; sheet?: string };

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
}

/** Ngày sinh → "dd/mm/yyyy" (ô ngày của Excel hoặc chữ) — để khớp người trùng tên */
function dobText(v: ExcelJS.CellValue): string {
  if (v instanceof Date) return `${String(v.getUTCDate()).padStart(2, "0")}/${String(v.getUTCMonth() + 1).padStart(2, "0")}/${v.getUTCFullYear()}`;
  const t = cellText(v).trim();
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  return m ? `${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}/${m[3]}` : t;
}
function cellNum(v: ExcelJS.CellValue): number | null {
  if (v && typeof v === "object" && "result" in v) return cellNum(v.result as ExcelJS.CellValue);
  if (typeof v === "number") return v;
  const t = cellText(v).trim().replace("%", "").replace(",", ".");
  return t && !Number.isNaN(Number(t)) ? Number(t) : null;
}

type Header = { row: number; name: number; ev: number; dob: number; weight: number; email: number };
function headerOf(ws: ExcelJS.Worksheet): Header | null {
  for (let r = 1; r <= Math.min(40, ws.rowCount); r++) {
    const h: Header = { row: r, name: 0, ev: 0, dob: 0, weight: 0, email: 0 };
    ws.getRow(r).eachCell((c, col) => {
      const t = normName(cellText(c.value));
      if (!h.name && t === "họ và tên") h.name = col;
      if (!h.ev && t === "người đánh giá") h.ev = col;
      if (!h.dob && t === "ngày sinh") h.dob = col;
      if (!h.weight && t.includes("trọng số")) h.weight = col;
      if (!h.email && (t === "email" || t === "e-mail" || t.startsWith("id đăng nhập"))) h.email = col;
    });
    if (h.name && h.ev) return h;
  }
  return null;
}

/** Sheet trọng số: mỗi dòng 1 cặp CBNV – người đánh giá – trọng số (0–1 hoặc %) → "tên|ngày sinh" → { người đánh giá: % } */
function readWeights(ws: ExcelJS.Worksheet, h: Header) {
  const byKey = new Map<string, Map<string, number>>();
  const byName = new Map<string, Set<string>>(); // tên → các khoá (để khớp khi thiếu ngày sinh)
  for (let i = h.row + 1; i <= ws.rowCount; i++) {
    const x = ws.getRow(i);
    const name = cellText(x.getCell(h.name).value).replace(/\s+/g, " ").trim();
    const ev = cellText(x.getCell(h.ev).value).replace(/\s+/g, " ").trim();
    const w = cellNum(x.getCell(h.weight).value);
    if (!name || !ev || w === null) continue; // dòng tiêu đề nhóm / tổng
    const key = `${normName(name)}|${h.dob ? dobText(x.getCell(h.dob).value) : ""}`;
    const m = byKey.get(key) ?? new Map<string, number>();
    m.set(normName(ev), w <= 1.0001 ? w * 100 : w);
    byKey.set(key, m);
    byName.set(normName(name), (byName.get(normName(name)) ?? new Set()).add(key));
  }
  return (name: string, dob: string) => {
    const exact = byKey.get(`${normName(name)}|${dob}`);
    if (exact) return exact;
    const ks = [...(byName.get(normName(name)) ?? [])];
    return ks.length === 1 ? byKey.get(ks[0])! : null;
  };
}

/** Cột EMAIL của mọi sheet có HỌ VÀ TÊN (sheet thống kê, sheet chưa đủ 6 tháng…): khớp theo tên + ngày sinh; ô ghi chữ (vd “Chưa có email…”) = không có */
function readEmails(heads: { ws: ExcelJS.Worksheet; h: Header }[]) {
  const src = heads.filter((x) => x.h.email);
  if (!src.length) return null;
  const byKey = new Map<string, Set<string>>(), byName = new Map<string, Set<string>>();
  for (const { ws, h } of src) for (let i = h.row + 1; i <= ws.rowCount; i++) {
    const x = ws.getRow(i);
    const name = normName(cellText(x.getCell(h.name).value));
    const raw = cellText(x.getCell(h.email).value).trim();
    const mail = /\s/.test(raw) ? "" : normalizeEmail(raw);
    if (!name || !mail || !EMAIL_RE.test(mail)) continue;
    const k = `${name}|${h.dob ? dobText(x.getCell(h.dob).value) : ""}`;
    byKey.set(k, (byKey.get(k) ?? new Set()).add(mail));
    byName.set(name, (byName.get(name) ?? new Set()).add(mail));
  }
  return (name: string, dob: string): string[] => [...(byKey.get(`${normName(name)}|${dob}`) ?? byName.get(normName(name)) ?? [])];
}

export async function parseAssignmentFile(buf: Buffer): Promise<Parsed[]> {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  const heads = wb.worksheets.map((ws) => ({ ws, h: headerOf(ws) })).filter((x): x is { ws: ExcelJS.Worksheet; h: Header } => !!x.h);
  // Sheet danh sách: có HỌ VÀ TÊN + NGƯỜI ĐÁNH GIÁ, không có cột trọng số. Sheet trọng số: có thêm cột "... trọng số".
  // Sheet "CBNV chưa đủ 6 tháng" (tên / tiêu đề có "chưa đủ 6 tháng"): cũng phân công chấm, đánh dấu CBNV chưa đủ 6 tháng
  const isShort = (ws: ExcelJS.Worksheet) => /chua du 6/.test(fold(ws.name).replace(/[^a-z0-9]+/g, " ")) || /chua du 6/.test(fold(cellText(ws.getCell("A1").value)));
  const lists = heads.filter((x) => !x.h.weight);
  const main = lists.find((x) => !isShort(x.ws));
  if (!main) throw invalid("Không tìm thấy dòng tiêu đề có cột “HỌ VÀ TÊN” và “NGƯỜI ĐÁNH GIÁ”");
  const shortSheet = lists.find((x) => isShort(x.ws)) ?? null;
  const wsheet = heads.find((x) => x.h.weight);
  const weightOf = wsheet ? readWeights(wsheet.ws, wsheet.h) : null;
  const emailOf = readEmails(heads);
  const out: Parsed[] = [];
  for (const [{ ws, h }, short] of [[main, false], ...(shortSheet ? [[shortSheet, true]] : [])] as [{ ws: ExcelJS.Worksheet; h: Header }, boolean][]) {
    let n = 0;
    for (let i = h.row + 1; i <= ws.rowCount; i++) {
      const x = ws.getRow(i);
      const name = cellText(x.getCell(h.name).value).replace(/\s+/g, " ").trim();
      const ev = cellText(x.getCell(h.ev).value).trim();
      if (!name || !ev) continue; // dòng tiêu đề nhóm / tổng cộng
      const list = splitEvaluators(ev);
      const skip = list.find((e) => SKIP_LABELS.includes(normName(e))) ?? null;
      const dob = h.dob ? dobText(x.getCell(h.dob).value) : "";
      out.push({ row: i, name, evaluators: skip ? [] : list, skip, dob, ...(emailOf ? { emails: emailOf(name, dob) } : {}), weights: weightOf && !short ? weightOf(name, dob) : undefined, weightSheet: short ? undefined : wsheet?.ws.name, ...(shortSheet ? { short } : {}), sheet: ws.name });
      n++;
    }
    if (!n && !short) throw invalid(`Sheet “${ws.name}” không có dòng nào có Người đánh giá`);
  }
  return out;
}

// ───────── Xem trước / ghi ─────────

type U = { id: string; fullName: string; code: string; email: string | null; evaluator: boolean; active: boolean };

function matcher(users: U[]) {
  const exact = new Map<string, U[]>(), loose = new Map<string, U[]>();
  for (const u of users) {
    exact.set(normName(u.fullName), [...(exact.get(normName(u.fullName)) ?? []), u]);
    const k = normName(stripSuffix(u.fullName));
    loose.set(k, [...(loose.get(k) ?? []), u]);
  }
  return (name: string): { u: U | null; why?: string } => {
    const e = exact.get(normName(name)) ?? [];
    if (e.length === 1) return { u: e[0] };
    if (e.length > 1) return { u: null, why: `trùng tên ${e.length} người (${e.map((x) => x.email ?? x.code).join(", ")})` };
    const l = loose.get(normName(stripSuffix(name))) ?? [];
    if (l.length === 1) return { u: l[0] };
    if (l.length > 1) return { u: null, why: `trùng tên ${l.length} người (${l.map((x) => x.fullName).join(", ")})` };
    return { u: null, why: "không có trong danh sách tài khoản" };
  };
}

export type AssignPreview = {
  batchId: string; fileName: string; rows: number; pairs: number; subjects: number; multi: number; skipped: number;
  /** Sheet trọng số đọc được (null = file không có) · số CBNV kiêm nhiệm dùng trọng số của file */
  weightSheet: string | null; weighted: number;
  errors: { row: number; message: string }[]; warnings: { row: number; message: string }[];
  /** count = tổng · short = số người chưa đủ 6 tháng trong đó (đủ 6 tháng = count − short) */
  evaluators: { id: string; name: string; login: string; count: number; short: number; multi: number; canLogin: boolean }[];
  diff: { added: number; removed: number; unchanged: number; reweighted: number };
  /** File có sheet "CBNV chưa đủ 6 tháng": số CBNV đủ / chưa đủ 6 tháng và số người đổi so với hiện tại (null = file không có sheet này) */
  tenure: { full: number; short: number; changed: number } | null;
  /** File có cột EMAIL: fill = sẽ điền cho người chưa có · same = đã khớp · missing = CBNV vẫn chưa có email (file cũng không có) · conflicts = không điền, cần xem lại */
  email: { fill: number; same: number; missing: string[]; conflicts: string[] } | null;
  /** File đủ danh sách (có sheet chưa đủ 6 tháng): CBNV đang hoạt động trên hệ thống nhưng KHÔNG có trong file (có thể đã nghỉ việc) — null = không xét */
  absent: { id: string; name: string; position: string; unit: string }[] | null;
};

export async function previewAssignments(actor: Actor, fileName: string, buf: Buffer): Promise<AssignPreview> {
  assertAdmin(actor);
  return previewParsed(actor, fileName, await parseAssignmentFile(buf));
}

/** Đọc “NĐG: …” trong Ghi chú: phần sau “NĐG:” đến dấu ; hoặc xuống dòng */
export function evaluatorsFromNote(note: string | null | undefined): { evaluators: string[]; skip: string | null } | null {
  const m = (note ?? "").normalize("NFC").match(/N[ĐD]G\s*:\s*([^;\n]*)/i);
  if (!m) return null;
  const list = splitEvaluators(m[1]);
  const skip = list.find((e) => SKIP_LABELS.includes(normName(e))) ?? null;
  return { evaluators: skip ? [] : list, skip };
}

/**
 * Phân công từ GHI CHÚ của danh sách ① (“NĐG: Người A, Người B”) — không cần tải file.
 * Khớp CBNV theo đúng bản ghi (không theo tên) nên không lo trùng tên.
 */
export async function previewAssignmentsFromNotes(actor: Actor): Promise<AssignPreview> {
  assertAdmin(actor);
  const people = await prisma.user.findMany({ where: { isDemo: false, deletedAt: null, active: true, note: { contains: "G:" } }, select: { id: true, fullName: true, note: true }, orderBy: { fullName: "asc" } });
  const parsed: Parsed[] = [];
  for (const u of people) {
    const x = evaluatorsFromNote(u.note);
    if (x) parsed.push({ row: 0, name: u.fullName, userId: u.id, ...x });
  }
  if (!parsed.length) throw invalid("Danh sách ① chưa có ghi chú “NĐG: …” nào");
  return previewParsed(actor, "ghi chú NĐG (danh sách ①)", parsed);
}

/** Điền email cho CBNV CHƯA có; không đổi email đang có, không điền email trùng (1 email – nhiều người / đã thuộc người khác) */
async function planEmails(mails: Map<string, string[]>, users: U[]) {
  const fill: [string, string][] = [];
  if (!mails.size) return { out: null, fill };
  const byId = new Map(users.map((u) => [u.id, u]));
  const owners = new Map<string, string[]>();
  for (const [id, ms] of mails) for (const m of ms) owners.set(m, [...(owners.get(m) ?? []), id]);
  const taken = new Map((await prisma.user.findMany({ where: { email: { in: [...owners.keys()] } }, select: { id: true, email: true, fullName: true } })).map((u) => [u.email!, u]));
  const missing: string[] = [], conflicts: string[] = [];
  let same = 0;
  for (const [id, ms] of mails) {
    const u = byId.get(id);
    if (!u) continue;
    if (!ms.length) { if (!u.email) missing.push(u.fullName); continue; }
    if (u.email) { if (ms.includes(u.email.toLowerCase())) same++; else conflicts.push(`${u.fullName}: hệ thống đang dùng ${u.email}, file ghi ${ms.join(", ")} — giữ email hệ thống`); continue; }
    if (ms.length > 1) { conflicts.push(`${u.fullName}: file ghi ${ms.length} email khác nhau (${ms.join(", ")})`); continue; }
    const shared = owners.get(ms[0])!.filter((x) => x !== id);
    if (shared.length) { conflicts.push(`${u.fullName}: ${ms[0]} dùng chung với ${shared.map((x) => byId.get(x)?.fullName ?? "?").join(", ")}`); continue; }
    const t = taken.get(ms[0]);
    if (t) { conflicts.push(`${u.fullName}: ${ms[0]} đã thuộc tài khoản ${t.fullName}`); continue; }
    fill.push([id, ms[0]]);
  }
  return { out: { fill: fill.length, same, missing, conflicts }, fill };
}

async function previewParsed(actor: Actor, fileName: string, parsed: Parsed[]): Promise<AssignPreview> {
  const users = await prisma.user.findMany({ where: { isDemo: false, deletedAt: null }, select: { id: true, fullName: true, code: true, email: true, evaluator: true, active: true } });
  const find = matcher(users);
  // Người đánh giá: ưu tiên TÀI KHOẢN ĐÁNH GIÁ (đăng nhập được) — tránh khớp nhầm bản ghi CBNV cùng tên ở danh sách ①
  const findEval = (() => { const m = matcher(users.filter((u) => u.evaluator && u.active)); return (n: string) => { const x = m(n); return x.u ? x : find(n); }; })();
  const errors: AssignPreview["errors"] = [], warnings: AssignPreview["warnings"] = [];
  const pairs: [string, string, number | null][] = [];
  let weighted = 0;
  const seen = new Map<string, number>();
  const tenure = parsed.some((p) => p.short !== undefined) ? new Map<string, boolean>() : null; // userId → chưa đủ 6 tháng
  const evalCache = new Map<string, ReturnType<typeof find>>();
  let skipped = 0, multi = 0;
  const mails = new Map<string, string[]>(); // userId → email trong file
  const inFile = new Set<string>(); // mọi CBNV có tên trong file (kể cả Lãnh đạo / Không xét)
  for (const p of parsed) {
    if (p.skip) { skipped++; const x = p.userId ? p.userId : find(p.name).u?.id; if (x) { inFile.add(x); if (p.emails) mails.set(x, p.emails); } continue; }
    const s = p.userId ? { u: users.find((x) => x.id === p.userId) ?? null, why: "không có trong danh sách" } : find(p.name);
    if (!s.u) { warnings.push({ row: p.row, message: `CBNV “${p.name}”: ${s.why} — bỏ qua` }); continue; }
    inFile.add(s.u.id);
    if (p.emails) mails.set(s.u.id, p.emails);
    if (seen.has(s.u.id)) { errors.push({ row: p.row, message: `CBNV “${p.name}” lặp lại (đã có ở dòng ${seen.get(s.u.id)})${p.sheet ? ` — sheet ${p.sheet}` : ""}` }); continue; }
    seen.set(s.u.id, p.row);
    if (tenure) tenure.set(s.u.id, !!p.short);
    let n = 0;
    const mine: [string, string, number | null][] = [];
    for (const en of p.evaluators) {
      const k = normName(en);
      if (!evalCache.has(k)) evalCache.set(k, findEval(en));
      const e = evalCache.get(k)!;
      if (e.u) inFile.add(e.u.id); // người được ghi là người đánh giá → không coi là vắng mặt
      if (!e.u) { errors.push({ row: p.row, message: `${p.userId ? `${p.name} — ` : ""}Người đánh giá “${en}”: ${e.why}` }); continue; }
      if (e.u.id === s.u.id) warnings.push({ row: p.row, message: `“${p.name}” tự chấm chính mình (Hội đồng chấm) — vẫn phân công; BKS/Lãnh đạo duyệt như thường` });
      if (mine.some((x) => x[0] === e.u!.id)) continue; // cùng 1 người đánh giá ghi 2 lần
      mine.push([e.u.id, s.u.id, p.weights?.get(normName(en)) ?? null]); n++;
    }
    // Trọng số từ sheet trọng số: ≥ 2 người chấm → đủ cho từng người, tổng 100%; 1 người → 100% (bỏ trọng số)
    if (mine.length > 1 && p.weightSheet) {
      if (!p.weights) warnings.push({ row: p.row, message: `“${p.name}”: không thấy ở sheet “${p.weightSheet}” — trọng số chia tự động` });
      else {
        const miss = mine.filter((x) => x[2] === null).map((x) => users.find((u) => u.id === x[0])?.fullName ?? "?");
        const sum = mine.reduce((t, x) => t + (x[2] ?? 0), 0);
        if (miss.length) errors.push({ row: p.row, message: `“${p.name}”: sheet “${p.weightSheet}” thiếu trọng số của ${miss.join(", ")}` });
        else if (Math.abs(sum - 100) > 0.5) errors.push({ row: p.row, message: `“${p.name}”: tổng trọng số ${Math.round(sum * 100) / 100}% ≠ 100% (${mine.map((x) => `${users.find((u) => u.id === x[0])?.fullName}: ${Math.round(x[2]! * 100) / 100}%`).join(", ")})` });
        else weighted++;
      }
    }
    for (const x of mine) pairs.push([x[0], x[1], mine.length > 1 ? x[2] : null]);
    if (n > 1) multi++;
    if (!n && p.evaluators.length) warnings.push({ row: p.row, message: `“${p.name}” không còn người chấm hợp lệ — chưa được đánh giá` });
  }
  const byEval = new Map<string, { count: number; multi: number; short: number }>();
  const perSubject = new Map<string, number>();
  pairs.forEach(([, u]) => perSubject.set(u, (perSubject.get(u) ?? 0) + 1));
  pairs.forEach(([e, u]) => { const x = byEval.get(e) ?? { count: 0, multi: 0, short: 0 }; x.count++; if (tenure?.get(u)) x.short++; if ((perSubject.get(u) ?? 0) > 1) x.multi++; byEval.set(e, x); });
  const evaluators = [...byEval.entries()].map(([id, x]) => {
    const u = users.find((y) => y.id === id)!;
    if (!u.evaluator || !u.active) warnings.push({ row: 0, message: `Người đánh giá “${u.fullName}” chưa là tài khoản đánh giá đang hoạt động — cần bật “Tài khoản đánh giá” ở Quản trị → Tài khoản để đăng nhập chấm` });
    return { id, name: u.fullName, login: u.email ? u.email.split("@")[0] : "", count: x.count, short: x.short, multi: x.multi, canLogin: u.evaluator && u.active };
  }).sort((a, b) => b.count - a.count);

  const current = await prisma.evalAssign.findMany({ where: { user: { isDemo: false } }, select: { evaluatorId: true, userId: true, weight: true } });
  const key = (e: string, u: string) => `${e}|${u}`;
  const cur = new Set(current.map((c) => key(c.evaluatorId, c.userId))), next = new Set(pairs.map(([e, u]) => key(e, u)));
  const curW = new Map(current.map((c) => [key(c.evaluatorId, c.userId), c.weight === null ? null : Math.round(Number(c.weight) * 100) / 100]));
  const r2 = (w: number | null) => (w === null ? null : Math.round(w * 100) / 100);
  let tenureOut: AssignPreview["tenure"] = null;
  if (tenure) {
    const now = new Map((await prisma.user.findMany({ where: { id: { in: [...tenure.keys()] } }, select: { id: true, tenureShort: true } })).map((u) => [u.id, u.tenureShort]));
    const vals = [...tenure.entries()];
    tenureOut = { full: vals.filter(([, v]) => !v).length, short: vals.filter(([, v]) => v).length, changed: vals.filter(([id, v]) => now.get(id) !== v).length };
  }
  const { out: emailOut, fill } = await planEmails(mails, users);
  // File đủ danh sách (CBNV + chưa đủ 6 tháng): người đang hoạt động không có tên trong file → đề xuất khoá. Không đụng tài khoản đánh giá / có vai trò.
  const absent = tenure ? (await prisma.user.findMany({
    where: { isDemo: false, deletedAt: null, active: true, evaluator: false, roles: { none: {} }, id: { notIn: [...inFile] } },
    select: { id: true, fullName: true, titleText: true, position: { select: { name: true } }, site: { select: { name: true } }, department: { select: { name: true } } }, orderBy: { fullName: "asc" },
  })).map((u) => ({ id: u.id, name: u.fullName, position: u.titleText || u.position.name, unit: u.site?.name ?? u.department.name })) : null;
  const batch = await prisma.importBatch.create({ data: { createdById: actor.id, fileName: `phan-cong:${fileName}`, rows: { kind: "assign", pairs, ...(tenure ? { tenure: Object.fromEntries(tenure) } : {}), ...(absent ? { absent: absent.map((x) => x.id) } : {}), ...(fill.length ? { emails: fill } : {}) } as unknown as Prisma.InputJsonValue, errorCount: errors.length } });
  return {
    batchId: batch.id, fileName, rows: parsed.length, pairs: pairs.length, subjects: seen.size, multi, skipped, errors, warnings, evaluators,
    weightSheet: parsed.find((p) => p.weightSheet)?.weightSheet ?? null, weighted, tenure: tenureOut, absent, email: emailOut,
    diff: { added: [...next].filter((k) => !cur.has(k)).length, removed: [...cur].filter((k) => !next.has(k)).length, unchanged: [...next].filter((k) => cur.has(k)).length,
      reweighted: pairs.filter(([e, u, w]) => cur.has(key(e, u)) && curW.get(key(e, u)) !== r2(w)).length },
  };
}

/** Ghi phân công (thay toàn bộ phân công cũ) + cập nhật người chấm của phiếu CHƯA CHỐT trong đợt đang chạy */
export async function commitAssignments(actor: Actor, batchId: string, opts: { lockAbsent?: boolean } = {}) {
  assertAdmin(actor);
  const b = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!b || !b.fileName.startsWith("phan-cong:")) throw notFound("Không tìm thấy bản xem trước — tải file lên lại");
  if (b.createdById !== actor.id) throw forbidden();
  if (b.committedAt) throw conflict("Bản này đã được ghi");
  if (b.errorCount) throw invalid("File còn lỗi — sửa file và tải lên lại");
  if (Date.now() - b.createdAt.getTime() > 60 * 60_000) throw invalid("Bản xem trước đã quá 1 giờ — tải file lên lại");
  const { pairs, tenure, absent, emails } = b.rows as { emails?: [string, string][]; pairs: [string, string, (number | null)?][]; tenure?: Record<string, boolean>; absent?: string[] };
  return prisma.$transaction(async (tx) => {
    const done = await tx.importBatch.updateMany({ where: { id: batchId, committedAt: null }, data: { committedAt: new Date() } });
    if (!done.count) throw conflict("Bản này đã được ghi");
    const removed = await tx.evalAssign.deleteMany({ where: { user: { isDemo: false } } });
    for (let i = 0; i < pairs.length; i += 1000) await tx.evalAssign.createMany({ data: pairs.slice(i, i + 1000).map(([evaluatorId, userId, w]) => ({ evaluatorId, userId, weight: w === null || w === undefined ? null : Math.round(w * 100) / 100 })), skipDuplicates: true });
    // Đủ / chưa đủ 6 tháng (file có sheet "CBNV chưa đủ 6 tháng") — CBNV không có trong file giữ nguyên
    if (tenure) for (const v of [true, false]) await tx.user.updateMany({ where: { id: { in: Object.entries(tenure).filter(([, x]) => x === v).map(([id]) => id) } }, data: { tenureShort: v } });
    // Khoá CBNV không còn trong danh sách (quản trị chọn) — mở lại được ở Tài khoản; không đụng tài khoản đánh giá / có vai trò
    let locked = 0;
    if (opts.lockAbsent && absent?.length) {
      locked = (await tx.user.updateMany({ where: { id: { in: absent }, active: true, evaluator: false, roles: { none: {} } }, data: { active: false } })).count;
      await audit({ actorId: actor.id, action: "assign.locked_absent", entityType: "User", entityId: null, reason: "Không có trong danh sách CBNV mới nhập", after: { locked, ids: absent.slice(0, 500) } });
    }
    // Điền email (ID đăng nhập) cho CBNV chưa có — kiểm lại lúc ghi: email chưa ai dùng, người đó vẫn chưa có email
    let emailed = 0;
    if (emails?.length) {
      const used = new Set((await tx.user.findMany({ where: { email: { in: emails.map((x) => x[1]) } }, select: { email: true } })).map((u) => u.email));
      for (const [id, email] of emails) if (!used.has(email)) emailed += (await tx.user.updateMany({ where: { id, email: null, deletedAt: null }, data: { email } })).count;
      if (emailed) await audit({ actorId: actor.id, action: "assign.emails_filled", entityType: "User", entityId: null, reason: b.fileName.slice("phan-cong:".length), after: { count: emailed } });
    }
    const synced = await syncOpenSheets(tx);
    await audit({ actorId: actor.id, action: "assign.imported", entityType: "EvalAssign", entityId: null, reason: b.fileName.slice("phan-cong:".length),
      before: { pairs: removed.count }, after: { pairs: pairs.length, tenureShort: tenure ? Object.values(tenure).filter(Boolean).length : null, weighted: new Set(pairs.filter((p) => p[2] !== null && p[2] !== undefined).map((p) => p[1])).size, subjects: new Set(pairs.map((p) => p[1])).size, evaluators: new Set(pairs.map((p) => p[0])).size, sheetsUpdated: synced } }, tx);
    return { pairs: pairs.length, sheetsUpdated: synced, ...(locked ? { locked } : {}), ...(emailed ? { emailed } : {}) };
  }, { timeout: 120_000 });
}

/**
 * Phiếu cá nhân CHƯA CHỐT của đợt đang chạy (thật): người chấm Cấp 1 = theo phân công mới.
 * CBNV không còn ai được phân công → giữ nguyên người chấm cũ (quản trị xử lý tay).
 */
async function syncOpenSheets(tx: Tx) {
  const periodWhere = { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, isDemo: false };
  const bch = await tx.bchKpiSheet.findMany({ where: { status: { not: EvalStatus.FINALIZED }, period: periodWhere }, select: { id: true, userId: true, siteId: true, assessorId: true, assessorIds: true } });
  const essay = await tx.essaySheet.findMany({ where: { subjectType: "USER", status: { not: EvalStatus.FINALIZED }, period: periodWhere }, select: { id: true, subjectId: true, assessorId: true, assessorIds: true } });
  const ev = await evaluatorsOf([...bch.map((s) => s.userId), ...essay.map((s) => s.subjectId)], tx);
  let n = 0;
  // KPI chức danh: mỗi người chấm được phân công 1 phiếu riêng (kiêm nhiệm) — tách phiếu chấm chung, cập nhật trọng số
  n += await syncBchParts(tx, [...new Set(bch.filter((s) => ev.get(s.userId)?.length).map((s) => s.userId))], { assessors: true });
  // Tự luận cá nhân: tương tự — mỗi người chấm 1 phiếu riêng
  n += await syncEssayParts(tx, [...new Set(essay.filter((s) => ev.get(s.subjectId)?.length).map((s) => s.subjectId))], { assessors: true });
  return n;
}

/** Bảng phân công hiện tại (trang quản trị) */
export async function assignmentOverview(actor: Actor) {
  assertAdmin(actor);
  const rows = await prisma.evalAssign.findMany({
    where: { user: { isDemo: false } },
    select: { evaluatorId: true, userId: true, evaluator: { select: { fullName: true, email: true, code: true, evaluator: true, active: true } }, user: { select: { fullName: true, titleText: true, tenureShort: true, position: { select: { name: true } }, site: { select: { name: true } }, department: { select: { name: true } } } } },
    orderBy: [{ evaluator: { fullName: "asc" } }, { user: { fullName: "asc" } }],
  });
  const per = new Map<string, number>();
  rows.forEach((r) => per.set(r.userId, (per.get(r.userId) ?? 0) + 1));
  const groups = new Map<string, { id: string; name: string; login: string; canLogin: boolean; people: { id: string; name: string; position: string; place: string; multi: boolean; short: boolean }[] }>();
  for (const r of rows) {
    const g = groups.get(r.evaluatorId) ?? { id: r.evaluatorId, name: r.evaluator.fullName, login: r.evaluator.email ? r.evaluator.email.split("@")[0] : "", canLogin: r.evaluator.evaluator && r.evaluator.active, people: [] };
    g.people.push({ id: r.userId, name: r.user.fullName, position: r.user.titleText || r.user.position.name, place: r.user.site?.name ?? r.user.department.name, multi: (per.get(r.userId) ?? 0) > 1, short: r.user.tenureShort });
    groups.set(r.evaluatorId, g);
  }
  return { evaluators: [...groups.values()].sort((a, b) => b.people.length - a.people.length), subjects: per.size, multi: [...per.values()].filter((n) => n > 1).length };
}

/**
 * Người đánh giá (Cấp 1) của 1 CBNV — tick chọn ở Quản trị → Tài khoản → Sửa (1–3 người; kiêm nhiệm mỗi người 1 phiếu).
 * Bỏ hết = không còn người chấm (phiếu đang có giữ nguyên người chấm cũ). Cập nhật phiếu chưa chốt của đợt chưa công bố.
 */
export async function setUserEvaluators(actor: Actor, userId: string, evaluatorIds: string[]) {
  assertAdmin(actor);
  const self = (await isAssigned(userId, userId)) ? userId : null; // tự chấm (Hội đồng) chỉ đặt qua file phân công — sửa hồ sơ không làm mất
  const ids = [...new Set(evaluatorIds)].filter((x) => x !== userId || x === self);
  if (ids.length > 3) throw invalid("Tối đa 3 người đánh giá (kiêm nhiệm)");
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
  if (!u) throw notFound();
  const ok = await prisma.user.count({ where: { id: { in: ids }, active: true, deletedAt: null, evaluator: true, isDemo: u.isDemo } });
  if (ok !== ids.length) throw invalid("Người đánh giá phải là tài khoản đánh giá đang hoạt động");
  const before = (await evaluatorsOf([userId])).get(userId) ?? [];
  // Ghi chú: đoạn “NĐG: …” luôn khớp phân công (nguồn cho “Lấy phân công từ ghi chú NĐG”)
  const names = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
  const cur = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { note: true } });
  const note = noteWithNdg(cur.note, ids.map((id) => names.get(id)!));
  if (note !== cur.note) await prisma.user.update({ where: { id: userId }, data: { note } });
  if (before.length === ids.length && before.every((x, i) => x === ids[i])) return { changed: false };
  await prisma.$transaction(async (tx) => {
    await tx.evalAssign.deleteMany({ where: { userId } });
    // giữ thứ tự chọn (createdAt tăng dần)
    for (const [i, evaluatorId] of ids.entries()) await tx.evalAssign.create({ data: { evaluatorId, userId, createdAt: new Date(Date.now() + i) } });
    if (ids.length) { await syncBchParts(tx, [userId], { assessors: true }); await syncEssayParts(tx, [userId], { assessors: true }); }
    await audit({ actorId: actor.id, action: "assign.user_set", entityType: "User", entityId: userId, before: { evaluators: before }, after: { evaluators: ids } }, tx);
  });
  return { changed: true };
}
