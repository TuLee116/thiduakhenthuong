/**
 * Khởi tạo CHỦ QUẢN TRỊ đầu tiên (production). Từ chối nếu đã có tài khoản ADMIN.
 *   BOOTSTRAP_EMAIL=ten@congty.vn BOOTSTRAP_NAME="Họ tên" npx tsx scripts/bootstrap-admin.ts
 * Nếu mã đã tồn tại (đã nhập Excel) → gán vai trò ADMIN cho tài khoản đó.
 * Nếu chưa → tạo kèm danh mục tối thiểu "Văn phòng / Phòng Quản trị hệ thống" (sửa lại sau trong Quản trị → Tổ chức).
 * Cách dễ hơn (không cần dòng lệnh): trang web /khoi-tao với biến SETUP_TOKEN.
 * Mật khẩu tạm in RA MÀN HÌNH MỘT LẦN — chạy từ máy người vận hành (railway run), không chạy trong job có lưu log.
 */
import { PrismaClient, Role } from "@prisma/client";
import { generateTempPassword, hashPassword } from "../src/lib/password";
import { ensureAdminUser } from "../src/server/services/setup";
import { normalizeEmail } from "../src/lib/email";

const prisma = new PrismaClient();

async function main() {
  const email = normalizeEmail(process.env.BOOTSTRAP_EMAIL) || null;
  const code = process.env.BOOTSTRAP_CODE?.trim().toUpperCase() || null;
  const name = process.env.BOOTSTRAP_NAME?.trim();
  if ((!email && !code) || !name) throw new Error("Cần BOOTSTRAP_EMAIL (hoặc BOOTSTRAP_CODE) và BOOTSTRAP_NAME");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("BOOTSTRAP_EMAIL không hợp lệ");
  if (await prisma.userRole.count({ where: { role: Role.ADMIN } })) throw new Error("Đã có chủ quản trị — dùng giao diện Quản trị để cấp quyền");
  const temp = generateTempPassword();
  const passwordHash = await hashPassword(temp);
  const user = await prisma.$transaction(async (tx) => {
    const { user } = await ensureAdminUser(tx, { email, code, fullName: name }, { passwordHash, isTempPassword: true, tempPasswordExpires: new Date(Date.now() + 24 * 3600_000) });
    await tx.auditLog.create({ data: { action: "account.bootstrap_admin", entityType: "User", entityId: user.id, after: { email, code: user.code, via: "cli" } } });
    return user;
  });
  process.stdout.write(`\nChủ quản trị: ${user.email ?? user.code}\nMật khẩu tạm (hiển thị 1 lần, hết hạn sau 24 giờ): ${temp}\nĐăng nhập và đổi mật khẩu ngay, sau đó thiết lập MFA.\n\n`);
}

main().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
