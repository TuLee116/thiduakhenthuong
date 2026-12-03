import { createHash, timingSafeEqual } from "crypto";
import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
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
  code: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9._-]+$/, "Mã chỉ gồm chữ, số, dấu . _ -"),
  fullName: z.string().trim().min(2).max(200),
  password: z.string().min(1).max(200),
});

const setupToken = () => process.env.SETUP_TOKEN?.trim() ?? "";

export async function setupStatus() {
  const admins = await prisma.userRole.count({ where: { role: Role.ADMIN } });
  const t = setupToken();
  return { needed: admins === 0, tokenConfigured: t.length >= MIN_TOKEN };
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Tạo (hoặc gán quyền cho tài khoản sẵn có) chủ quản trị. Tạo danh mục tối thiểu nếu CSDL trống. */
export async function ensureAdminUser(tx: Tx, code: string, fullName: string, cred: { passwordHash: string; isTempPassword: boolean; tempPasswordExpires: Date | null }) {
  const now = new Date();
  const data = { ...cred, credentialIssuedAt: now, passwordChangedAt: cred.isTempPassword ? null : now, active: true };
  let user = await tx.user.findUnique({ where: { code } });
  const existed = !!user;
  if (user) user = await tx.user.update({ where: { id: user.id }, data });
  else {
    const block = await tx.block.upsert({ where: { code: "QTHT" }, update: {}, create: { code: "QTHT", name: "Khối Quản trị hệ thống" } });
    const dept = await tx.department.upsert({ where: { code: "QTHT" }, update: {}, create: { code: "QTHT", name: "Phòng Quản trị hệ thống", blockId: block.id } });
    const loc = await tx.location.upsert({ where: { code: "VP" }, update: {}, create: { code: "VP", name: "Văn phòng công ty", type: "OFFICE" } });
    const pos = await tx.position.upsert({ where: { code: "QTHT" }, update: {}, create: { code: "QTHT", name: "Quản trị hệ thống" } });
    const grade = await tx.grade.upsert({ where: { code: "QT" }, update: {}, create: { code: "QT", name: "Quản trị" } });
    user = await tx.user.create({ data: { code, fullName, positionId: pos.id, gradeId: grade.id, departmentId: dept.id, locationId: loc.id, ...data } });
  }
  await tx.userRole.upsert({ where: { userId_role: { userId: user.id, role: Role.ADMIN } }, create: { userId: user.id, role: Role.ADMIN }, update: {} });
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
  const code = input.code.toUpperCase();
  validateNewPassword(input.password, code);
  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    // Khóa tránh hai người khởi tạo cùng lúc
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(727001)`;
    if (await tx.userRole.count({ where: { role: Role.ADMIN } }))
      throw invalid("Hệ thống đã có chủ quản trị — trang khởi tạo đã khóa. Hãy đăng nhập.");
    const { user, existed } = await ensureAdminUser(tx, code, input.fullName, { passwordHash, isTempPassword: false, tempPasswordExpires: null });
    await audit({ actorId: user.id, action: "account.bootstrap_admin", entityType: "User", entityId: user.id, after: { code, via: "web", existedBefore: existed }, ip }, tx);
    return { userId: user.id };
  });
}
