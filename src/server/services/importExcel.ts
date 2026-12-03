import ExcelJS from "exceljs";
import { Role, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { invalid, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { assertAdmin, type Actor } from "@/lib/auth";
import { EMAIL_RE, loginId, normalizeEmail } from "@/lib/email";
import { generateTempPassword, hashPassword } from "@/lib/password";

export const IMPORT_COLUMNS = [
  { key: "email", header: "Email (đăng nhập)", required: true, width: 30 },
  { key: "fullName", header: "Họ và tên", required: true, width: 28 },
  { key: "code", header: "Mã CBNV (không bắt buộc)", required: false, width: 16 },
  { key: "positionCode", header: "Mã chức danh", required: true, width: 14 },
  { key: "gradeCode", header: "Mã cấp bậc", required: true, width: 12 },
  { key: "departmentCode", header: "Mã phòng ban", required: true, width: 14 },
  { key: "locationCode", header: "Mã nơi bố trí (VP/Cụm)", required: true, width: 22 },
  { key: "siteCode", header: "Mã công trình", required: false, width: 14 },
  { key: "roles", header: "Vai trò bổ sung (QL, BDH, CHOT, XEMBC)", required: false, width: 34 },
] as const;

export const ROLE_CODES: Record<string, Role> = {
  QL: Role.MANAGER,
  BDH: Role.FUNCTIONAL_BOARD,
  CHOT: Role.FINALIZER,
  XEMBC: Role.REPORT_VIEWER,
};

type Key = (typeof IMPORT_COLUMNS)[number]["key"];
export type ImportRow = { row: number; data: Record<Key, string>; errors: string[] };

const cellText = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return String(v.result ?? "");
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
  }
  return String(v);
};

export async function buildTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("CBNV");
  ws.columns = IMPORT_COLUMNS.map((c) => ({ header: c.header + (c.required ? " *" : ""), key: c.key, width: c.width }));
  ws.getRow(1).font = { bold: true };
  ws.addRow({ code: "", fullName: "Nguyễn Văn A", email: "nguyenvana", positionCode: "KS", gradeCode: "B2", departmentCode: "TC-KT", locationCode: "CUM-MT", siteCode: "CT-A", roles: "" });
  ws.addRow({ code: "", fullName: "Trần Thị B", email: "tranthib", positionCode: "TP", gradeCode: "A1", departmentCode: "TC-KT", locationCode: "VP", siteCode: "", roles: "QL" });
  const help = wb.addWorksheet("Hướng dẫn");
  help.columns = [{ width: 30 }, { width: 80 }];
  [
    ["Cột", "Ghi chú"],
    ["Email (đăng nhập) *", `Bắt buộc, không trùng. Email công ty chỉ cần nhập phần trước @ (vd "test" → test@${env.companyDomain}); email khác nhập đầy đủ.`],
    ["Mã CBNV", "Không bắt buộc. Bỏ trống → hệ thống tự sinh mã nội bộ (NV00001…)."],
    ["Mã chức danh / cấp bậc / phòng ban", "Phải có trong danh mục (Quản trị → Tổ chức)."],
    ["Mã nơi bố trí *", "Mã Văn phòng hoặc Cụm công trình."],
    ["Mã công trình", "Để trống nếu làm tại văn phòng. Công trình phải thuộc Cụm đã chọn."],
    ["Vai trò bổ sung", "Phân cách bằng dấu phẩy: QL = CBQL/BCH, BDH = BĐH chức năng, CHOT = Người chốt, XEMBC = Xem báo cáo. Quyền quản trị không cấp qua Excel."],
  ].forEach((r) => help.addRow(r));
  help.getRow(1).font = { bold: true };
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
  // So khớp tiêu đề bỏ qua "*", phần trong ngoặc và hoa/thường (nhận cả file mẫu cũ: "Mã CBNV", "Email")
  const norm = (h: string) => h.replace(/\*/g, "").replace(/\([^)]*\)/g, "").trim().toLowerCase();
  const header = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1).map((v) => norm(cellText(v)));
  const idx: Partial<Record<Key, number>> = {};
  for (const c of IMPORT_COLUMNS) {
    const i = header.findIndex((h) => h === norm(c.header));
    if (i < 0 && c.required) throw invalid(`Thiếu cột bắt buộc: "${c.header}"`);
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

async function validate(rows: Record<Key, string>[]): Promise<ImportRow[]> {
  const [positions, grades, depts, locs, sites, existing] = await Promise.all([
    prisma.position.findMany({ where: { active: true } }),
    prisma.grade.findMany({ where: { active: true } }),
    prisma.department.findMany({ where: { active: true } }),
    prisma.location.findMany({ where: { active: true } }),
    prisma.site.findMany({ where: { active: true } }),
    prisma.user.findMany({ select: { code: true, email: true } }),
  ]);
  const by = <T extends { code: string }>(xs: T[]) => new Map(xs.map((x) => [x.code.toUpperCase(), x]));
  const P = by(positions), G = by(grades), Dp = by(depts), L = by(locs), S = by(sites);
  const exists = new Set(existing.map((u) => u.code));
  const emails = new Set(existing.map((u) => u.email).filter(Boolean));
  const seen = new Map<string, number>();
  const seenEmail = new Map<string, number>();
  return rows.map((raw) => {
    const r = raw as Record<Key, string> & { __row: string };
    const data = { ...r } as Record<Key, string>;
    delete (data as Record<string, string>).__row;
    const errors: string[] = [];
    data.code = (data.code ?? "").trim().toUpperCase();
    data.email = normalizeEmail(data.email); // "test" → test@<đuôi công ty>
    for (const c of IMPORT_COLUMNS) if (c.required && !data[c.key]) errors.push(`Thiếu "${c.header}"`);
    if (data.code && !/^[A-Z0-9._-]{2,20}$/.test(data.code)) errors.push("Mã CBNV chỉ gồm chữ, số, . _ - (2–20 ký tự)");
    if (data.code && seen.has(data.code)) errors.push(`Mã CBNV trùng với dòng ${seen.get(data.code)}`);
    else if (data.code) seen.set(data.code, Number(r.__row));
    if (data.code && exists.has(data.code)) errors.push("Mã CBNV đã tồn tại trong hệ thống");
    if (data.email && !EMAIL_RE.test(data.email)) errors.push("Email không hợp lệ");
    else if (data.email && seenEmail.has(data.email)) errors.push(`Email trùng với dòng ${seenEmail.get(data.email)}`);
    else if (data.email) seenEmail.set(data.email, Number(r.__row));
    if (data.email && emails.has(data.email)) errors.push("Email đã tồn tại trong hệ thống");
    if (data.positionCode && !P.has(data.positionCode.toUpperCase())) errors.push(`Mã chức danh "${data.positionCode}" không tồn tại`);
    if (data.gradeCode && !G.has(data.gradeCode.toUpperCase())) errors.push(`Mã cấp bậc "${data.gradeCode}" không tồn tại`);
    if (data.departmentCode && !Dp.has(data.departmentCode.toUpperCase())) errors.push(`Mã phòng ban "${data.departmentCode}" không tồn tại`);
    const loc = data.locationCode ? L.get(data.locationCode.toUpperCase()) : undefined;
    if (data.locationCode && !loc) errors.push(`Mã nơi bố trí "${data.locationCode}" không tồn tại`);
    if (data.siteCode) {
      const site = S.get(data.siteCode.toUpperCase());
      if (!site) errors.push(`Mã công trình "${data.siteCode}" không tồn tại`);
      else if (loc && site.locationId !== loc.id) errors.push(`Công trình "${data.siteCode}" không thuộc "${data.locationCode}"`);
    }
    if (data.roles) {
      for (const rc of data.roles.split(/[,;]/).map((x) => x.trim().toUpperCase()).filter(Boolean))
        if (!ROLE_CODES[rc]) errors.push(`Vai trò "${rc}" không hợp lệ`);
    }
    return { row: Number(r.__row), data, errors };
  });
}

export async function previewImport(admin: Actor, fileName: string, buf: Buffer) {
  assertAdmin(admin);
  const rows = await validate(await parse(buf));
  if (!rows.length) throw invalid("File không có dòng dữ liệu nào");
  const errorCount = rows.filter((r) => r.errors.length).length;
  const batch = await prisma.importBatch.create({
    data: { createdById: admin.id, fileName, rows: rows as unknown as Prisma.InputJsonValue, errorCount },
  });
  await audit({ actorId: admin.id, action: "import.preview", entityType: "ImportBatch", entityId: batch.id, after: { fileName, rows: rows.length, errorCount } });
  return { batchId: batch.id, total: rows.length, errorCount, rows };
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

  const [positions, grades, depts, locs, sites] = await Promise.all([
    prisma.position.findMany(), prisma.grade.findMany(), prisma.department.findMany(), prisma.location.findMany(), prisma.site.findMany(),
  ]);
  const id = <T extends { code: string; id: string }>(xs: T[], code: string) => xs.find((x) => x.code.toUpperCase() === code.toUpperCase())!.id;

  // Không có Mã CBNV → tự sinh mã nội bộ NV00001, NV00002… (bỏ qua mã đã dùng)
  const used = new Set((await prisma.user.findMany({ select: { code: true } })).map((u) => u.code));
  rows.forEach((r) => r.data.code && used.add(r.data.code));
  let seq = 0;
  for (const r of rows) {
    if (r.data.code) continue;
    let c: string;
    do c = `NV${String(++seq).padStart(5, "0")}`; while (used.has(c));
    used.add(c);
    r.data.code = c;
  }

  // Băm mật khẩu song song có giới hạn (trước transaction để transaction ngắn)
  const creds: { email: string; code: string; fullName: string; tempPassword: string; hash: string }[] = [];
  const expires = new Date(Date.now() + env.tempPasswordHours * 3600_000);
  for (let i = 0; i < rows.length; i += 8) {
    const chunk = rows.slice(i, i + 8);
    const hashed = await Promise.all(
      chunk.map(async (r) => {
        const tempPassword = generateTempPassword();
        return { email: r.data.email, code: r.data.code, fullName: r.data.fullName, tempPassword, hash: await hashPassword(tempPassword) };
      }),
    );
    creds.push(...hashed);
  }

  await prisma.$transaction(
    async (tx) => {
      for (const [i, r] of rows.entries()) {
        const u = await tx.user.create({
          data: {
            code: r.data.code,
            fullName: r.data.fullName,
            email: r.data.email || null,
            positionId: id(positions, r.data.positionCode),
            gradeId: id(grades, r.data.gradeCode),
            departmentId: id(depts, r.data.departmentCode),
            locationId: id(locs, r.data.locationCode),
            siteId: r.data.siteCode ? id(sites, r.data.siteCode) : null,
            passwordHash: creds[i].hash,
            isTempPassword: true,
            tempPasswordExpires: expires,
            credentialIssuedAt: new Date(),
          },
        });
        const roles = (r.data.roles ?? "").split(/[,;]/).map((x) => x.trim().toUpperCase()).filter(Boolean).map((x) => ROLE_CODES[x]);
        if (roles.length) await tx.userRole.createMany({ data: [...new Set(roles)].map((role) => ({ userId: u.id, role })) });
      }
      await tx.importBatch.update({ where: { id: batchId }, data: { committedAt: new Date() } });
      await audit({ actorId: admin.id, action: "import.commit", entityType: "ImportBatch", entityId: batchId, after: { created: rows.length } }, tx);
    },
    { timeout: 120_000 },
  );
  return { created: rows.length, expires, credentials: creds.map(({ email, code, fullName, tempPassword }) => ({ email, loginId: loginId(email), code, fullName, tempPassword })) };
}
