import { createHash, timingSafeEqual } from "crypto";
import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma, type Tx } from "@/lib/db";
import { normalizeEmail } from "@/lib/email";
import { audit } from "@/lib/audit";
import { env } from "@/lib/env";
import { AppError, invalid } from "@/lib/errors";
import { hashPassword, validateNewPassword } from "@/lib/password";
import { checkThrottle, hitThrottle } from "@/lib/throttle";

/**
 * Khởi tạo CHỦ QUẢN TRỊ đầu tiên qua web (/khoi-tao).
 *  - Chỉ chạy khi hệ thống CHƯA có tài khoản ADMIN nào → dùng xong tự khóa vĩnh viễn.
 *  - Bắt buộc mã khởi tạo SETUP_TOKEN (≥ 24 ký tự) đặt trong biến môi trường Railway.
 *  - Người khởi tạo tự đặt mật khẩu (không in mật khẩu ra log/màn hình).
 */
export const MIN_TOKEN = 24;

export const setupSchema = z.object({
  token: z.string().min(1).max(500),
  email: z.preprocess((v) => normalizeEmail(typeof v === "string" ? v : ""), z.string().email("Email không hợp lệ").max(254)),
  fullName: z.string().trim().min(2).max(200),
  password: z.string().min(1).max(200),
});

const setupToken = () => process.env.SETUP_TOKEN?.trim() ?? "";

export async function setupStatus() {
  const admins = await prisma.userRole.count({ where: { role: Role.ADMIN } });
  const t = setupToken();
  return { needed: admins === 0, tokenConfigured: t.length >= MIN_TOKEN, domain: env.companyDomain };
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Mã nội bộ tự sinh cho chủ quản trị: QT0001, QT0002… (mã trống đầu tiên) */
export async function nextAdminCode(tx: Tx) {
  const used = new Set((await tx.user.findMany({ where: { code: { startsWith: "QT" } }, select: { code: true } })).map((u) => u.code));
  for (let i = 1; ; i++) {
    const c = `QT${String(i).padStart(4, "0")}`;
    if (!used.has(c)) return c;
  }
}

/**
 * Tạo (hoặc gán quyền cho tài khoản sẵn có) chủ quản trị. Tạo danh mục tối thiểu nếu CSDL trống.
 * Tìm tài khoản sẵn có theo email (nếu có), sau đó theo mã.
 */
export async function ensureAdminUser(
  tx: Tx,
  who: { email?: string | null; code?: string | null; fullName: string },
  cred: { passwordHash: string; isTempPassword: boolean; tempPasswordExpires: Date | null },
) {
  const now = new Date();
  const data = { ...cred, credentialIssuedAt: now, passwordChangedAt: cred.isTempPassword ? null : now, active: true, evaluator: true };
  const email = normalizeEmail(who.email) || null;
  const fullName = who.fullName;
  let user = email ? await tx.user.findUnique({ where: { email } }) : null;
  if (!user && who.code) user = await tx.user.findUnique({ where: { code: who.code.toUpperCase() } });
  const code = user?.code ?? (who.code?.toUpperCase() || (await nextAdminCode(tx)));
  const existed = !!user;
  if (user) user = await tx.user.update({ where: { id: user.id }, data });
  else {
    // Ưu tiên Ban Kiểm soát (cơ cấu chuẩn); không có thì tạo danh mục tạm "Quản trị hệ thống"
    const dept =
      (await tx.department.findFirst({ where: { code: "BKS", active: true } })) ??
      (await tx.department.upsert({
        where: { code: "QTHT" },
        update: {},
        create: { code: "QTHT", name: "Phòng Quản trị hệ thống", block: { connectOrCreate: { where: { code: "QTHT" }, create: { code: "QTHT", name: "Khối Quản trị hệ thống" } } } },
      }));
    const loc = await tx.location.upsert({ where: { code: "VP" }, update: {}, create: { code: "VP", name: "Văn phòng", type: "OFFICE" } });
    const pos = await tx.position.upsert({ where: { code: "QTHT" }, update: {}, create: { code: "QTHT", name: "Quản trị hệ thống" } });
    const grade = await tx.grade.upsert({ where: { code: "QT" }, update: {}, create: { code: "QT", name: "Quản trị" } });
    user = await tx.user.create({ data: { code, fullName, email, positionId: pos.id, gradeId: grade.id, departmentId: dept.id, locationId: loc.id, ...data } });
  }
  await tx.userRole.upsert({ where: { userId_role: { userId: user.id, role: Role.ADMIN } }, create: { userId: user.id, role: Role.ADMIN }, update: {} });
  // Chủ quản trị đầu tiên = chủ hệ thống (mở mọi mục, cấp quyền cho người khác)
  if (!(await tx.user.count({ where: { isOwner: true } }))) user = await tx.user.update({ where: { id: user.id }, data: { isOwner: true } });
  return { user, existed };
}

export async function bootstrapAdminWeb(input: z.infer<typeof setupSchema>, ip: string | null) {
  const ipKey = `setup:${ip ?? "unknown"}`;
  await checkThrottle(ipKey, 5);
  const expected = setupToken();
  if (expected.length < MIN_TOKEN) throw new AppError("FORBIDDEN", "Chưa bật khởi tạo: cần đặt biến SETUP_TOKEN (≥ 24 ký tự) trên Railway");
  if (!timingSafeEqual(digest(input.token.trim()), digest(expected))) {
    await hitThrottle(ipKey, 15);
    await audit({ action: "setup.bad_token", entityType: "System", ip });
    throw new AppError("FORBIDDEN", "Mã khởi tạo không đúng");
  }
  validateNewPassword(input.password, input.email.split("@")[0]);
  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    // Khóa tránh hai người khởi tạo cùng lúc
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(727001)`;
    if (await tx.userRole.count({ where: { role: Role.ADMIN } }))
      throw invalid("Hệ thống đã có chủ quản trị — trang khởi tạo đã khóa. Hãy đăng nhập.");
    const { user, existed } = await ensureAdminUser(tx, { email: input.email, fullName: input.fullName }, { passwordHash, isTempPassword: false, tempPasswordExpires: null });
    await audit({ actorId: user.id, action: "account.bootstrap_admin", entityType: "User", entityId: user.id, after: { email: input.email, code: user.code, via: "web", existedBefore: existed }, ip }, tx);
    return { userId: user.id };
  });
}
