import ExcelJS from "exceljs";
import { Role, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { invalid, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { assertAdmin, type Actor } from "@/lib/auth";
import { EMAIL_RE, normalizeEmail } from "@/lib/email";
import { fold, nameKey } from "@/lib/text";
import { formatConcurrent, parseConcurrent, projectShares } from "@/lib/work-parts";
import { syncBchParts } from "./bch-parts";
import { CREATABLE_ROLES, createUsers, parseRoles, POSITION_DEFAULT_ROLES, ROLE_EXCEL } from "./userCreate";
import { revokeUserSessions } from "@/lib/session";

/** Cột file Excel (theo thứ tự file mẫu). Các cột tên nhận cả MÃ hoặc TÊN trong danh mục. */
export const IMPORT_COLUMNS = [
  { key: "stt", header: "STT", required: false, width: 6, aliases: [] },
  { key: "fullName", header: "Họ và tên", required: true, width: 28, aliases: ["Họ tên"] },
  { key: "email", header: "ID đăng nhập (email)", required: false, width: 28, aliases: ["Email", "ID đăng nhập", "Email đăng nhập"] },
  { key: "position", header: "Chức vụ", required: true, width: 22, aliases: ["Mã chức danh", "Chức danh", "Mã chức vụ"] },
  { key: "grade", header: "Cấp bậc", required: false, width: 10, aliases: ["Mã cấp bậc"] },
  { key: "department", header: "Phòng ban", required: true, width: 26, aliases: ["Mã phòng ban"] },
  { key: "roles", header: "Vai trò", required: false, width: 26, aliases: ["Vai trò bổ sung"] },
  { key: "note", header: "Ghi chú", required: false, width: 30, aliases: [] },
  { key: "place", header: "Nơi làm việc (bỏ trống = Văn phòng)", required: false, width: 26, aliases: ["Nơi làm việc", "Mã nơi bố trí", "Nơi bố trí"] },
  { key: "concurrent", header: "Công trình kiêm nhiệm (Mã CT:% thời gian)", required: false, width: 34, aliases: ["Công trình kiêm nhiệm", "Kiêm nhiệm", "Mã CT kiêm nhiệm"] },
  // Chỉ để đọc file mẫu cũ — không có trong file mẫu mới
  { key: "site", header: "Mã công trình", required: false, width: 0, aliases: ["Công trình", "Cụm công trình"], legacy: true },
  { key: "code", header: "Mã CBNV", required: false, width: 0, aliases: [], legacy: true },
] as const;

type Key = (typeof IMPORT_COLUMNS)[number]["key"];
const sortKeys = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));
/** create = tạo mới; update = email đã có, có thay đổi; same = email đã có, không đổi gì */
export type ImportAction = "create" | "update" | "same";
export type ImportRow = { row: number; data: Record<Key, string>; errors: string[]; action?: ImportAction; changes?: string[] };

const cellText = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return String(v.result ?? "");
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
  }
  return String(v);
};

/** File mẫu; withUsers = điền sẵn danh sách CBNV đang hoạt động để sửa rồi nhập lại (cập nhật theo email) */
/** pick: chỉ xuất những người này + thêm cột phụ ở cuối (cột ngoài mẫu được bỏ qua khi nhập lại) */
export async function buildTemplate(withUsers = false, pick?: { heads: string[]; rows: Map<string, string[]> }): Promise<Buffer> {
  const [positions, grades, depts, locs, sites] = await Promise.all([
    prisma.position.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.grade.findMany({ where: { active: true }, orderBy: [{ level: "desc" }, { code: "asc" }] }),
    prisma.department.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { block: true } }),
    prisma.location.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.site.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { projects: { orderBy: { order: "asc" } } } }),
  ]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Tài khoản");
  const cols = IMPORT_COLUMNS.filter((c) => !("legacy" in c));
  ws.columns = cols.map((c) => ({ header: c.header + (c.required ? " *" : ""), key: c.key as string, width: c.width as number })).concat((pick?.heads ?? []).map((h, i) => ({ header: h, key: `x${i}`, width: 36 })));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE8F7" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  if (withUsers) {
    // Ghi TÊN; tên trùng trong danh mục → ghi MÃ để nhập lại không lỗi
    const label = <T extends { id: string; code: string; name: string }>(xs: T[]) => {
      const n = new Map<string, number>();
      xs.forEach((x) => n.set(fold(x.name), (n.get(fold(x.name)) ?? 0) + 1));
      return (id: string | null | undefined) => { const x = xs.find((y) => y.id === id); return !x ? "" : (n.get(fold(x.name)) ?? 0) > 1 ? x.code : x.name; };
    };
    const allPos = await prisma.position.findMany(), allDept = await prisma.department.findMany(), allLoc = await prisma.location.findMany(), allSite = await prisma.site.findMany();
    // Khu vực, cụm và công trình dùng chung một cột → kiểm tra trùng trên cả ba danh mục; công trình ghi Mã CT
    const placeLabel = label([...allLoc, ...allSite]);
    const P = label(allPos), D = label(allDept);
    const users = await prisma.user.findMany({ where: { active: true, isDemo: false }, include: { grade: true, roles: true, projects: { orderBy: { order: "asc" } } }, orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }] });
    const wOf = (u: (typeof users)[number], id: string) => { const v = (u.projectWeights as Record<string, unknown>)[id]; return typeof v === "number" ? v : null; };
    users.filter((u) => !pick || pick.rows.has(u.id)).forEach((u, i) => ws.addRow({
      ...Object.fromEntries((pick?.rows.get(u.id) ?? []).map((v, k) => [`x${k}`, v])),
      stt: i + 1, fullName: u.fullName, email: u.email ?? "", position: P(u.positionId), grade: u.grade.code, department: D(u.departmentId),
      roles: u.roles.map((r) => ROLE_EXCEL[r.role]).filter(Boolean).join(", "), note: u.note ?? "", // 1 công trình: Nơi làm việc = Mã CT; kiêm nhiệm: Nơi làm việc = Cụm chính, cột Kiêm nhiệm = Mã CT:% (có thể khác cụm)
      place: u.projects.length === 1 ? u.projects[0].code : placeLabel(u.siteId ?? u.locationId),
      concurrent: u.projects.length > 1 ? formatConcurrent(u.projects.map((x) => ({ code: x.code, weight: wOf(u, x.id) }))) : "",
    }));
  } else {
    const posName = (code: string, alt: string) => positions.find((x) => x.code === code)?.name ?? alt;
    const dp = depts[0]?.name ?? "Khối Kỹ thuật";
    ws.addRow({ stt: 1, fullName: "Nguyễn Văn A", email: "", position: posName("CV", "Chuyên viên"), grade: "", department: dp, roles: "", note: "Cấp bậc bỏ trống = theo chức vụ", place: "" });
    ws.addRow({ stt: 2, fullName: "Trần Thị B", email: "", position: posName("CHT", "Chỉ huy trưởng"), grade: "", department: dp, roles: "CBQL/BCH", note: "", place: sites[0]?.name ?? locs.find((l) => l.type === "CLUSTER")?.name ?? "" });
  }

  const help = wb.addWorksheet("Hướng dẫn");
  help.columns = [{ width: 34 }, { width: 90 }];
  [
    ["Cột", "Cách điền"],
    ["STT", "Số thứ tự — không bắt buộc, chỉ để dễ đối chiếu."],
    ["Họ và tên *", "Họ tên đầy đủ."],
    ["ID đăng nhập (email)", "KHÔNG BẮT BUỘC — người được đánh giá không đăng nhập, để trống. Không có email: nhận ra người đã có theo Mã CBNV, không có mã thì theo Họ và tên (trùng tên → ghi Mã CBNV). Chỉ tài khoản đánh giá mới đăng nhập (cấp ở Quản trị → Tài khoản)."],
    ["Chức vụ * / Phòng ban *", "Ghi TÊN hoặc MÃ đúng như danh mục (xem các trang Danh mục bên cạnh). Không phân biệt hoa/thường, có/không dấu."],
    ["Cấp bậc", "Mã cấp (HDQT, 1A, 1B, 2A, 2B, 2C, 2D, 3A, 3B, 4A, 5). Bỏ trống = cấp mặc định của chức vụ (xem trang DM Chức vụ)."],
    ["Vai trò", "Nhiều vai trò cách nhau dấu phẩy: HĐQT, CBQL/BCH, BĐH chức năng, Người chốt, Xem báo cáo. Bỏ trống: người mới = CBNV, người đã có = giữ nguyên vai trò. Ghi CBNV = gỡ hết vai trò. Vai trò mặc định của Chức vụ (DM Chức vụ) luôn được cộng thêm. Quyền quản trị không cấp qua Excel."],
    ["Cập nhật hàng loạt", "Quản trị → Nhập CBNV từ Excel → tải 'Danh sách hiện có', sửa các cột (lọc, kéo thả trong Excel) rồi nhập lại. Hệ thống xem trước từng thay đổi trước khi ghi. Người không có trong file không bị ảnh hưởng."],
    ["Ghi chú", "Tự do, hiển thị trong danh sách tài khoản. Bỏ trống khi cập nhật = giữ ghi chú cũ."],
    ["Nơi làm việc", "Bỏ trống = Văn phòng. CBNV công trình: ghi MÃ CT của Công trình (vd KV1.1-14 — cụm, khu vực tự theo công trình), hoặc tên/mã Cụm công trình, hoặc Khu vực nếu chưa có cụm."],
    ["Công trình kiêm nhiệm", "Người làm NHIỀU công trình (cùng hoặc khác cụm): ghi các Mã CT cách nhau dấu chấm phẩy, kèm % thời gian sau dấu hai chấm nếu có (vd KV1.1-14:60; KV2.3-05:40). Không ghi % = chia đều, bổ sung sau được. Mỗi cụm do đại diện cụm đó đánh giá phần của mình; điểm chung = Σ % × điểm từng phần. Cột Nơi làm việc = cụm chính. Bỏ trống khi cập nhật = bỏ kiêm nhiệm."],
  ].forEach((r) => help.addRow(r));
  help.getRow(1).font = { bold: true };
  const list = (name: string, head: string[], rows: string[][]) => {
    const w = wb.addWorksheet(name);
    w.columns = head.map((h) => ({ header: h, width: 34 }));
    w.getRow(1).font = { bold: true };
    rows.forEach((r) => w.addRow(r));
  };
  list("DM Chức vụ", ["Tên", "Mã", "Cấp mặc định", "Vai trò mặc định"], positions.map((x) => [x.name, x.code, grades.find((g) => g.id === x.defaultGradeId)?.code ?? "", x.defaultRoles.map((r) => ROLE_EXCEL[r]).join(", ")]));
  list("DM Cấp bậc", ["Mã", "Tên"], grades.map((x) => [x.code, x.name]));
  list("DM Phòng ban", ["Tên", "Mã", "Khối"], depts.map((x) => [x.name, x.code, x.block.name]));
  list("DM Nơi làm việc", ["Tên", "Mã", "Loại"], [
    ...locs.map((x) => [x.name, x.code, x.type === "OFFICE" ? "Văn phòng" : "Khu vực công trình"]),
    ...sites.map((x) => [x.name, x.code, "Cụm công trình"]),
    ...sites.flatMap((x) => x.projects.map((p) => [p.name, p.code, `Công trình – ${x.name}`])),
  ]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function parse(buf: Buffer): Promise<Record<Key, string>[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw invalid("Không đọc được file. Vui lòng dùng file .xlsx theo mẫu.");
  }
  const ws = wb.worksheets[0];
  if (!ws) throw invalid("File không có trang tính");
  // So khớp tiêu đề bỏ qua "*", phần trong ngoặc, hoa/thường, dấu; nhận cả tên cột của file mẫu cũ
  const norm = (h: string) => fold(h.replace(/\*/g, "").replace(/\([^)]*\)/g, ""));
  const header = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1).map((v) => norm(cellText(v)));
  const idx: Partial<Record<Key, number>> = {};
  for (const c of IMPORT_COLUMNS) {
    const names = [c.header, ...c.aliases].map(norm);
    const i = header.findIndex((h) => names.includes(h));
    if (i < 0 && c.required) throw invalid(`Thiếu cột bắt buộc: "${c.header}". Hãy dùng file mẫu mới.`);
    if (i >= 0) idx[c.key] = i + 1;
  }
  const out: Record<Key, string>[] = [];
  const max = Math.min(ws.rowCount, 5001);
  for (let r = 2; r <= max; r++) {
    const row = ws.getRow(r);
    const data = {} as Record<Key, string>;
    let any = false;
    for (const c of IMPORT_COLUMNS) {
      const v = idx[c.key] ? cellText(row.getCell(idx[c.key]!).value).trim() : "";
      data[c.key] = v;
      if (v) any = true;
    }
    if (any) out.push(Object.assign(data, { __row: String(r) }));
  }
  if (ws.rowCount > 5001) throw invalid("Tối đa 5.000 dòng mỗi lần nhập");
  return out;
}

type Ref = { positionId: string; gradeId: string; departmentId: string; locationId: string; siteId: string | null; projectIds: string[]; projectWeights: Record<string, number>; roles: Role[]; userId?: string; hadEmail?: boolean };
const CREATABLE = CREATABLE_ROLES as readonly Role[];
const DEFAULTABLE = POSITION_DEFAULT_ROLES as readonly Role[];

/** Tra danh mục theo MÃ (chính xác) hoặc TÊN (không dấu, không phân biệt hoa/thường) */
function resolver<T extends { id: string; code: string; name: string }>(xs: T[], label: string) {
  const byCode = new Map(xs.map((x) => [x.code.toUpperCase(), x]));
  const byName = new Map<string, T[]>();
  xs.forEach((x) => byName.set(fold(x.name), [...(byName.get(fold(x.name)) ?? []), x]));
  return (v: string): { item?: T; error?: string } => {
    const c = byCode.get(v.trim().toUpperCase());
    if (c) return { item: c };
    let n = byName.get(fold(v)) ?? [];
    // Chức vụ cấp 5 ghi trơn trong file CBNV ("QS", "Shop Drawing", "QA/QC"…) → danh mục đã đổi thành "Nhân viên …"
    if (!n.length && label === "Chức vụ") n = byName.get(fold(`Nhân viên ${v}`)) ?? [];
    if (n.length === 1) return { item: n[0] };
    if (n.length > 1) return { error: `${label} "${v}" trùng tên trong danh mục (mã ${n.map((x) => x.code).join(", ")}) — ghi mã, hoặc xoá/đổi tên mục trùng ở Tổ chức` };
    return { error: `${label} "${v}" không có trong danh mục` };
  };
}

async function validate(rows: Record<Key, string>[]): Promise<(ImportRow & { ref?: Ref })[]> {
  const [positions, grades, depts, locs, sites, existing] = await Promise.all([
    prisma.position.findMany({ where: { active: true } }),
    prisma.grade.findMany({ where: { active: true } }),
    prisma.department.findMany({ where: { active: true } }),
    prisma.location.findMany({ where: { active: true } }),
    prisma.site.findMany({ where: { active: true } }),
    prisma.user.findMany({ select: { id: true, code: true, email: true, fullName: true, isDemo: true, deletedAt: true, positionId: true, gradeId: true, departmentId: true, locationId: true, siteId: true, projects: { select: { id: true } }, projectWeights: true, note: true, active: true, roles: { select: { role: true } } } }),
  ]);
  const P = resolver(positions, "Chức vụ"), G = resolver(grades, "Cấp bậc"), Dp = resolver(depts, "Phòng ban");
  const projects = await prisma.siteProject.findMany({ where: { site: { active: true } }, include: { site: true } });
  const L = resolver(locs, "Nơi làm việc"), S = resolver(sites, "Cụm công trình");
  const projByCode = new Map(projects.map((x) => [x.code.toUpperCase(), x]));
  const office = defaultOffice(locs);
  const codeOwner = new Map(existing.map((u) => [u.code, u.id]));
  const byEmail = new Map(existing.filter((u) => u.email).map((u) => [u.email!, u]));
  // Người được đánh giá không đăng nhập → không cần email: nhận ra theo Mã CBNV, không có thì theo HỌ TÊN
  const live = existing.filter((u) => !u.deletedAt && !u.isDemo);
  const byCode = new Map(live.map((u) => [u.code, u]));
  const byName = new Map<string, typeof live>();
  live.forEach((u) => byName.set(nameKey(u.fullName), [...(byName.get(nameKey(u.fullName)) ?? []), u]));
  const seen = new Map<string, number>();
  const seenEmail = new Map<string, number>();
  const seenName = new Map<string, number>();
  return rows.map((raw) => {
    const r = raw as Record<Key, string> & { __row: string };
    const data = { ...r } as Record<Key, string>;
    delete (data as Record<string, string>).__row;
    for (const c of IMPORT_COLUMNS) data[c.key] = (data[c.key] ?? "").trim();
    const errors: string[] = [];
    data.code = data.code.toUpperCase();
    data.email = normalizeEmail(data.email); // "test" → test@<đuôi công ty>
    for (const c of IMPORT_COLUMNS) if (c.required && !data[c.key]) errors.push(`Thiếu "${c.header}"`);
    if (data.code && !/^[A-Z0-9._-]{2,20}$/.test(data.code)) errors.push("Mã CBNV chỉ gồm chữ, số, . _ - (2–20 ký tự)");
    if (data.code && seen.has(data.code)) errors.push(`Mã CBNV trùng với dòng ${seen.get(data.code)}`);
    else if (data.code) seen.set(data.code, Number(r.__row));
    let cur = data.email ? byEmail.get(data.email) : undefined;
    // Có email nhưng chưa ai mang email đó: tìm người đã có (chưa có email) theo Mã CBNV / họ tên để ĐIỀN email, không tạo người trùng
    if (data.email && !cur && data.fullName) {
      const k = nameKey(data.fullName);
      const noMail = (u: { email: string | null }) => !u.email;
      if (data.code) cur = [byCode.get(data.code)].find((u) => u && noMail(u));
      else {
        const m = (byName.get(k) ?? []).filter(noMail);
        if (m.length > 1) errors.push(`Có ${m.length} người cùng tên “${data.fullName}” chưa có email (mã ${m.map((x) => x.code).join(", ")}) — ghi Mã CBNV để chỉ đúng người`);
        else cur = m[0];
      }
    }
    if (!data.email && data.fullName) {
      const k = nameKey(data.fullName); // giữ dấu: Vĩnh ≠ Vinh
      if (seenName.has(k)) errors.push(`Họ tên trùng với dòng ${seenName.get(k)} — ghi Mã CBNV hoặc email để phân biệt`);
      else seenName.set(k, Number(r.__row));
      if (data.code) cur = byCode.get(data.code);
      else {
        const m = byName.get(k) ?? [];
        if (m.length > 1) errors.push(`Có ${m.length} người cùng tên “${data.fullName}” trong hệ thống (mã ${m.map((x) => x.code).join(", ")}) — ghi Mã CBNV để chỉ đúng người`);
        else cur = m[0];
      }
    }
    if (data.code && cur && data.code !== cur.code) errors.push(`Mã CBNV khác mã hiện có của người này (${cur.code}) — không đổi mã qua Excel`);
    else if (data.code && !cur && codeOwner.has(data.code)) errors.push("Mã CBNV đã tồn tại trong hệ thống");
    if (data.email && !EMAIL_RE.test(data.email)) errors.push("ID đăng nhập / email không hợp lệ");
    else if (data.email && seenEmail.has(data.email)) errors.push(`Email trùng với dòng ${seenEmail.get(data.email)}`);
    else if (data.email) seenEmail.set(data.email, Number(r.__row));

    const pick = <T,>(v: string, f: (v: string) => { item?: T; error?: string }) => { if (!v) return undefined; const x = f(v); if (x.error) errors.push(x.error); return x.item; };
    const pos = pick(data.position, P), dept = pick(data.department, Dp);
    // Bỏ trống Cấp bậc → lấy cấp mặc định của chức vụ
    let grade = pick(data.grade, G);
    if (!data.grade && pos) {
      grade = grades.find((g) => g.id === pos.defaultGradeId);
      if (grade) data.grade = grade.code;
      else errors.push(`Thiếu "Cấp bậc" (chức vụ "${pos.name}" chưa gắn cấp mặc định)`);
    }

    // Nơi làm việc: Công trình (→ Cụm của nó) hoặc Văn phòng/Cụm; bỏ trống = Văn phòng mặc định
    let locationId: string | undefined;
    let siteId: string | null = null;
    // Công trình: Mã CT ở cột Nơi làm việc và/hoặc cột Kiêm nhiệm (có thể khác cụm — mỗi cụm do đại diện cụm đó đánh giá).
    // Trọng số % thời gian ghi sau dấu ":" (vd KV1.2-51:60; KV2.1-03:40); bỏ trống = chia đều, cung cấp sau được.
    const placeItem = data.place ? parseConcurrent(data.place)[0] : undefined;
    const pj = placeItem ? projByCode.get(placeItem.code.toUpperCase()) : undefined;
    const weights: Record<string, number> = {};
    const conc: typeof projects = [];
    if (pj && placeItem?.weight !== null && placeItem?.weight !== undefined) weights[pj.id] = placeItem.weight;
    for (const c of parseConcurrent(data.concurrent)) {
      const x = projByCode.get(c.code.toUpperCase());
      if (!x) { errors.push(`Công trình kiêm nhiệm "${c.code}" không có trong danh mục (ghi Mã CT)`); continue; }
      conc.push(x);
      if (c.weight !== null) weights[x.id] = c.weight;
    }
    const plist = [...new Map([...(pj ? [pj] : []), ...conc].map((x) => [x.id, x])).values()];
    const projectIds = plist.map((x) => x.id);
    const shareErr = projectShares(plist, weights).error;
    if (shareErr) errors.push(shareErr);
    if (plist.length < 2 && Object.keys(weights).length) errors.push("Trọng số chỉ dùng khi kiêm nhiệm từ 2 công trình");
    if (plist[0]) { siteId = plist[0].siteId; locationId = plist[0].site.locationId; }
    const place = pj ? "" : data.place; // Mã CT đã nhận ra → không tra tiếp ở Cụm/Khu vực
    if (data.site) {
      const st = pick(data.site, S);
      if (st) { siteId = st.id; locationId = st.locationId; }
    }
    if (place) {
      const st = S(place).item;
      if (st && !data.site) {
        if (plist.length && !plist.some((x) => x.siteId === st.id)) errors.push(`Không có công trình nào thuộc cụm "${place}" (cụm chính)`);
        siteId = st.id; locationId = st.locationId;
      }
      else {
        const lc = pick(place, L);
        if (lc) {
          if (siteId && locationId !== lc.id) errors.push(`Cụm "${data.site}" không thuộc "${data.place}"`);
          locationId = lc.id;
        }
      }
    } else if (!locationId && !projectIds.length) {
      if (office) locationId = office.id;
      else errors.push("Chưa có Văn phòng trong danh mục — ghi Nơi làm việc hoặc tạo Văn phòng ở mục Tổ chức");
    }
    const pr = parseRoles(data.roles);
    errors.push(...pr.errors);
    // Vai trò: cột Vai trò (bỏ trống khi cập nhật = giữ nguyên) + vai trò mặc định của chức vụ
    const curRoles = (cur?.roles ?? []).map((x) => x.role).filter((x) => CREATABLE.includes(x));
    const base = cur && !data.roles ? curRoles : pr.roles;
    const roles = [...new Set([...base, ...(pos?.defaultRoles ?? []).filter((x) => DEFAULTABLE.includes(x))])].filter((x) => CREATABLE.includes(x));
    const ref = pos && grade && dept && locationId ? { positionId: pos.id, gradeId: grade.id, departmentId: dept.id, locationId, siteId, projectIds, projectWeights: weights, roles, userId: cur?.id, hadEmail: !!cur?.email } : undefined;
    let action: ImportAction = "create";
    const changes: string[] = [];
    if (cur) {
      if (ref) {
        if (cur.fullName !== data.fullName) changes.push("Họ tên");
        if (data.email && !cur.email) changes.push("Thêm email");
        if (cur.positionId !== ref.positionId) changes.push("Chức vụ");
        if (cur.gradeId !== ref.gradeId) changes.push("Cấp bậc");
        if (cur.departmentId !== ref.departmentId) changes.push("Phòng ban");
        if (cur.locationId !== ref.locationId || cur.siteId !== ref.siteId || cur.projects.map((x) => x.id).sort().join() !== [...ref.projectIds].sort().join()) changes.push("Nơi làm việc");
        else if (JSON.stringify(sortKeys(cur.projectWeights)) !== JSON.stringify(sortKeys(ref.projectWeights))) changes.push("Trọng số kiêm nhiệm");
        if ([...curRoles].sort().join() !== [...roles].sort().join()) changes.push("Vai trò");
        if (data.note && data.note !== (cur.note ?? "")) changes.push("Ghi chú");
      }
      action = changes.length ? "update" : "same";
      if (!cur.active) changes.push("(tài khoản đang khóa — vẫn khóa)");
    } else if (pos?.defaultRoles.length && !data.roles) changes.push("Vai trò theo chức vụ");
    return { row: Number(r.__row), data, errors, ref, action, changes };
  });
}

/** Văn phòng mặc định: mã "VP" nếu có, không thì Văn phòng đầu tiên theo tên */
export function defaultOffice<T extends { code: string; name: string; type: string; active?: boolean }>(locs: T[]) {
  const offices = locs.filter((l) => l.type === "OFFICE" && l.active !== false).sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return offices.find((l) => l.code.toUpperCase() === "VP") ?? offices[0] ?? null;
}

export async function previewImport(admin: Actor, fileName: string, buf: Buffer) {
  assertAdmin(admin);
  const rows = (await validate(await parse(buf))).map(({ ref: _ref, ...x }) => x); // eslint-disable-line @typescript-eslint/no-unused-vars
  if (!rows.length) throw invalid("File không có dòng dữ liệu nào");
  const errorCount = rows.filter((r) => r.errors.length).length;
  const count = (a: ImportAction) => rows.filter((r) => !r.errors.length && r.action === a).length;
  const summary = { create: count("create"), update: count("update"), same: count("same") };
  const batch = await prisma.importBatch.create({
    data: { createdById: admin.id, fileName, rows: rows as unknown as Prisma.InputJsonValue, errorCount },
  });
  await audit({ actorId: admin.id, action: "import.preview", entityType: "ImportBatch", entityId: batch.id, after: { fileName, rows: rows.length, errorCount, ...summary } });
  return { batchId: batch.id, total: rows.length, errorCount, summary, rows };
}

/** Ghi dữ liệu. Chỉ khi không còn lỗi; kiểm tra lại vì danh mục có thể đã thay đổi. Trả mật khẩu tạm một lần. */
export async function commitImport(admin: Actor, batchId: string) {
  assertAdmin(admin);
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch || batch.createdById !== admin.id) throw notFound("Không tìm thấy lần nhập");
  if (batch.committedAt) throw invalid("Lần nhập này đã được ghi");
  const prev = batch.rows as unknown as ImportRow[];
  const rows = await validate(prev.map((r) => ({ ...r.data, __row: String(r.row) }) as Record<Key, string>));
  const bad = rows.filter((r) => r.errors.length);
  if (bad.length) throw invalid(`Còn ${bad.length} dòng lỗi. Vui lòng sửa file và nhập lại.`, bad);

  const creates = rows.filter((r) => r.action === "create");
  const updates = rows.filter((r) => r.action === "update");
  const revoke: string[] = [];
  const res = await createUsers(
    admin.id,
    creates.map((r) => ({ fullName: r.data.fullName, email: r.data.email || null, code: r.data.code || null, note: r.data.note || null, ...r.ref! })),
    { action: "import.commit", entityType: "ImportBatch", entityId: batchId },
    async (tx) => {
      // Cập nhật người đã có (khóa = email; không có email → Mã CBNV / họ tên). Vai trò quản trị và phạm vi của vai trò còn giữ không bị động tới.
      for (const r of updates) {
        const ref = r.ref!, userId = ref.userId!;
        await tx.user.update({
          where: { id: userId },
          data: { fullName: r.data.fullName, ...(r.data.email && !ref.hadEmail ? { email: r.data.email } : {}), positionId: ref.positionId, gradeId: ref.gradeId, departmentId: ref.departmentId, locationId: ref.locationId, siteId: ref.siteId, projects: { set: ref.projectIds.map((id) => ({ id })) }, projectWeights: ref.projectWeights, ...(r.data.note ? { note: r.data.note } : {}) },
        });
        const have = (await tx.userRole.findMany({ where: { userId }, select: { role: true } })).map((x) => x.role).filter((x) => CREATABLE.includes(x));
        const removed = have.filter((x) => !ref.roles.includes(x));
        const added = ref.roles.filter((x) => !have.includes(x));
        if (removed.length) {
          await tx.userRole.deleteMany({ where: { userId, role: { in: removed } } });
          revoke.push(userId);
        }
        if (added.length) await tx.userRole.createMany({ data: added.map((role) => ({ userId, role })), skipDuplicates: true });
      }
      // Trọng số kiêm nhiệm cung cấp / sửa sau → cập nhật phiếu KPI chức danh của đợt chưa công bố
      if (updates.length) await syncBchParts(tx, updates.map((r) => r.ref!.userId!));
      if (updates.length) await audit({ actorId: admin.id, action: "import.update", entityType: "ImportBatch", entityId: batchId, after: { updated: updates.length, rows: updates.slice(0, 200).map((r) => ({ email: r.data.email || null, name: r.data.fullName, changes: r.changes })) } }, tx);
      await tx.importBatch.update({ where: { id: batchId }, data: { committedAt: new Date() } });
    },
  );
  // Bị gỡ vai trò → buộc đăng nhập lại để áp quyền mới
  for (const id of revoke) await revokeUserSessions(id);
  return { ...res, updated: updates.length, unchanged: rows.filter((r) => r.action === "same").length };
}
