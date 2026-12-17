/**
 * PHÂN CÔNG CHẤM CÁ NHÂN (người chấm Cấp 1 → CBNV được chấm)
 *  - Nguồn: file danh sách CBNV, cột "NGƯỜI ĐÁNH GIÁ" (kiêm nhiệm: 2–3 người, mỗi người 1 dòng trong ô).
 *  - Người chấm CHỈ thấy & chấm CBNV được phân công cho mình. KPI chức danh: kiêm nhiệm 2–3 người chấm → MỖI NGƯỜI 1 PHIẾU RIÊNG,
 *    điểm chung theo trọng số (bch-parts.ts). Phiếu tự luận cá nhân: cũng mỗi người chấm 1 phiếu riêng (essay-parts.ts).
 *  - Nhóm "Lãnh đạo" và "Không xét" → không đánh giá (không phân công).
 *  - Khớp người theo HỌ VÀ TÊN (không phân biệt hoa thường / khoảng trắng; tên có hậu tố "(GS)", "(QS)" khớp đúng hậu tố,
 *    nếu không có thì thử bỏ hậu tố khi chỉ có đúng 1 người trùng).
 */
import ExcelJS from "exceljs";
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

type Parsed = { row: number; name: string; evaluators: string[]; skip: string | null; userId?: string };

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

export async function parseAssignmentFile(buf: Buffer): Promise<Parsed[]> {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  for (const ws of wb.worksheets) {
    for (let r = 1; r <= Math.min(40, ws.rowCount); r++) {
      const row = ws.getRow(r);
      let nameCol = 0, evalCol = 0;
      row.eachCell((c, col) => {
        const t = normName(cellText(c.value));
        if (!nameCol && t === "họ và tên") nameCol = col;
        if (!evalCol && t === "người đánh giá") evalCol = col;
      });
      if (!nameCol || !evalCol) continue;
      const out: Parsed[] = [];
      for (let i = r + 1; i <= ws.rowCount; i++) {
        const x = ws.getRow(i);
        const name = cellText(x.getCell(nameCol).value).replace(/\s+/g, " ").trim();
        const ev = cellText(x.getCell(evalCol).value).trim();
        if (!name || !ev) continue; // dòng tiêu đề nhóm / tổng cộng
        const list = splitEvaluators(ev);
        const skip = list.find((e) => SKIP_LABELS.includes(normName(e))) ?? null;
        out.push({ row: i, name, evaluators: skip ? [] : list, skip });
      }
      if (!out.length) throw invalid(`Sheet “${ws.name}” không có dòng nào có Người đánh giá`);
      return out;
    }
  }
  throw invalid("Không tìm thấy dòng tiêu đề có cột “HỌ VÀ TÊN” và “NGƯỜI ĐÁNH GIÁ”");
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
  errors: { row: number; message: string }[]; warnings: { row: number; message: string }[];
  evaluators: { id: string; name: string; login: string; count: number; multi: number; canLogin: boolean }[];
  diff: { added: number; removed: number; unchanged: number };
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

async function previewParsed(actor: Actor, fileName: string, parsed: Parsed[]): Promise<AssignPreview> {
  const users = await prisma.user.findMany({ where: { isDemo: false, deletedAt: null }, select: { id: true, fullName: true, code: true, email: true, evaluator: true, active: true } });
  const find = matcher(users);
  // Người đánh giá: ưu tiên TÀI KHOẢN ĐÁNH GIÁ (đăng nhập được) — tránh khớp nhầm bản ghi CBNV cùng tên ở danh sách ①
  const findEval = (() => { const m = matcher(users.filter((u) => u.evaluator && u.active)); return (n: string) => { const x = m(n); return x.u ? x : find(n); }; })();
  const errors: AssignPreview["errors"] = [], warnings: AssignPreview["warnings"] = [];
  const pairs: [string, string][] = [];
  const seen = new Map<string, number>();
  const evalCache = new Map<string, ReturnType<typeof find>>();
  let skipped = 0, multi = 0;
  for (const p of parsed) {
    if (p.skip) { skipped++; continue; }
    const s = p.userId ? { u: users.find((x) => x.id === p.userId) ?? null, why: "không có trong danh sách" } : find(p.name);
    if (!s.u) { warnings.push({ row: p.row, message: `CBNV “${p.name}”: ${s.why} — bỏ qua` }); continue; }
    if (seen.has(s.u.id)) { errors.push({ row: p.row, message: `CBNV “${p.name}” lặp lại (đã có ở dòng ${seen.get(s.u.id)})` }); continue; }
    seen.set(s.u.id, p.row);
    let n = 0;
    for (const en of p.evaluators) {
      const k = normName(en);
      if (!evalCache.has(k)) evalCache.set(k, findEval(en));
      const e = evalCache.get(k)!;
      if (!e.u) { errors.push({ row: p.row, message: `${p.userId ? `${p.name} — ` : ""}Người đánh giá “${en}”: ${e.why}` }); continue; }
      if (e.u.id === s.u.id) warnings.push({ row: p.row, message: `“${p.name}” tự chấm chính mình (Hội đồng chấm) — vẫn phân công; BKS/Lãnh đạo duyệt như thường` });
      pairs.push([e.u.id, s.u.id]); n++;
    }
    if (n > 1) multi++;
    if (!n && p.evaluators.length) warnings.push({ row: p.row, message: `“${p.name}” không còn người chấm hợp lệ — chưa được đánh giá` });
  }
  const byEval = new Map<string, { count: number; multi: number }>();
  const perSubject = new Map<string, number>();
  pairs.forEach(([, u]) => perSubject.set(u, (perSubject.get(u) ?? 0) + 1));
  pairs.forEach(([e, u]) => { const x = byEval.get(e) ?? { count: 0, multi: 0 }; x.count++; if ((perSubject.get(u) ?? 0) > 1) x.multi++; byEval.set(e, x); });
  const evaluators = [...byEval.entries()].map(([id, x]) => {
    const u = users.find((y) => y.id === id)!;
    if (!u.evaluator || !u.active) warnings.push({ row: 0, message: `Người đánh giá “${u.fullName}” chưa là tài khoản đánh giá đang hoạt động — cần bật “Tài khoản đánh giá” ở Quản trị → Tài khoản để đăng nhập chấm` });
    return { id, name: u.fullName, login: u.email ? u.email.split("@")[0] : "", count: x.count, multi: x.multi, canLogin: u.evaluator && u.active };
  }).sort((a, b) => b.count - a.count);

  const current = await prisma.evalAssign.findMany({ where: { user: { isDemo: false } }, select: { evaluatorId: true, userId: true } });
  const key = (e: string, u: string) => `${e}|${u}`;
  const cur = new Set(current.map((c) => key(c.evaluatorId, c.userId))), next = new Set(pairs.map(([e, u]) => key(e, u)));
  const batch = await prisma.importBatch.create({ data: { createdById: actor.id, fileName: `phan-cong:${fileName}`, rows: { kind: "assign", pairs } as unknown as Prisma.InputJsonValue, errorCount: errors.length } });
  return {
    batchId: batch.id, fileName, rows: parsed.length, pairs: pairs.length, subjects: seen.size, multi, skipped, errors, warnings, evaluators,
    diff: { added: [...next].filter((k) => !cur.has(k)).length, removed: [...cur].filter((k) => !next.has(k)).length, unchanged: [...next].filter((k) => cur.has(k)).length },
  };
}

/** Ghi phân công (thay toàn bộ phân công cũ) + cập nhật người chấm của phiếu CHƯA CHỐT trong đợt đang chạy */
export async function commitAssignments(actor: Actor, batchId: string) {
  assertAdmin(actor);
  const b = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!b || !b.fileName.startsWith("phan-cong:")) throw notFound("Không tìm thấy bản xem trước — tải file lên lại");
  if (b.createdById !== actor.id) throw forbidden();
  if (b.committedAt) throw conflict("Bản này đã được ghi");
  if (b.errorCount) throw invalid("File còn lỗi — sửa file và tải lên lại");
  if (Date.now() - b.createdAt.getTime() > 60 * 60_000) throw invalid("Bản xem trước đã quá 1 giờ — tải file lên lại");
  const pairs = (b.rows as { pairs: [string, string][] }).pairs;
  return prisma.$transaction(async (tx) => {
    const done = await tx.importBatch.updateMany({ where: { id: batchId, committedAt: null }, data: { committedAt: new Date() } });
    if (!done.count) throw conflict("Bản này đã được ghi");
    const removed = await tx.evalAssign.deleteMany({ where: { user: { isDemo: false } } });
    for (let i = 0; i < pairs.length; i += 1000) await tx.evalAssign.createMany({ data: pairs.slice(i, i + 1000).map(([evaluatorId, userId]) => ({ evaluatorId, userId })), skipDuplicates: true });
    const synced = await syncOpenSheets(tx);
    await audit({ actorId: actor.id, action: "assign.imported", entityType: "EvalAssign", entityId: null, reason: b.fileName.slice("phan-cong:".length),
      before: { pairs: removed.count }, after: { pairs: pairs.length, subjects: new Set(pairs.map((p) => p[1])).size, evaluators: new Set(pairs.map((p) => p[0])).size, sheetsUpdated: synced } }, tx);
    return { pairs: pairs.length, sheetsUpdated: synced };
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
    select: { evaluatorId: true, userId: true, evaluator: { select: { fullName: true, email: true, code: true, evaluator: true, active: true } }, user: { select: { fullName: true, titleText: true, position: { select: { name: true } }, site: { select: { name: true } }, department: { select: { name: true } } } } },
    orderBy: [{ evaluator: { fullName: "asc" } }, { user: { fullName: "asc" } }],
  });
  const per = new Map<string, number>();
  rows.forEach((r) => per.set(r.userId, (per.get(r.userId) ?? 0) + 1));
  const groups = new Map<string, { id: string; name: string; login: string; canLogin: boolean; people: { id: string; name: string; position: string; place: string; multi: boolean }[] }>();
  for (const r of rows) {
    const g = groups.get(r.evaluatorId) ?? { id: r.evaluatorId, name: r.evaluator.fullName, login: r.evaluator.email ? r.evaluator.email.split("@")[0] : "", canLogin: r.evaluator.evaluator && r.evaluator.active, people: [] };
    g.people.push({ id: r.userId, name: r.user.fullName, position: r.user.titleText || r.user.position.name, place: r.user.site?.name ?? r.user.department.name, multi: (per.get(r.userId) ?? 0) > 1 });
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
  const ids = [...new Set(evaluatorIds)].filter((x) => x !== userId);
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
