/**
 * Khởi tạo CHỦ QUẢN TRỊ đầu tiên (production). Từ chối nếu đã có tài khoản ADMIN.
 *   BOOTSTRAP_CODE=QT0001 BOOTSTRAP_NAME="Họ tên" npx tsx scripts/bootstrap-admin.ts
 * Nếu mã đã tồn tại (đã nhập Excel) → gán vai trò ADMIN cho tài khoản đó.
 * Nếu chưa → tạo kèm danh mục tối thiểu "Văn phòng / Phòng Quản trị hệ thống" (sửa lại sau trong Quản trị → Tổ chức).
 * Mật khẩu tạm in RA MÀN HÌNH MỘT LẦN — chạy từ máy người vận hành (railway run), không chạy trong job có lưu log.
 */
import { PrismaClient, Role } from "@prisma/client";
import { generateTempPassword, hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

async function main() {
  const code = process.env.BOOTSTRAP_CODE?.trim().toUpperCase();
  const name = process.env.BOOTSTRAP_NAME?.trim();
  if (!code || !name) throw new Error("Cần BOOTSTRAP_CODE và BOOTSTRAP_NAME");
  if (await prisma.userRole.count({ where: { role: Role.ADMIN } })) throw new Error("Đã có chủ quản trị — dùng giao diện Quản trị để cấp quyền");
  const temp = generateTempPassword();
  const data = { passwordHash: await hashPassword(temp), isTempPassword: true, tempPasswordExpires: new Date(Date.now() + 24 * 3600_000), credentialIssuedAt: new Date() };
  let user = await prisma.user.findUnique({ where: { code } });
  if (user) user = await prisma.user.update({ where: { id: user.id }, data });
  else {
    const block = await prisma.block.upsert({ where: { code: "QTHT" }, update: {}, create: { code: "QTHT", name: "Khối Quản trị hệ thống" } });
    const dept = await prisma.department.upsert({ where: { code: "QTHT" }, update: {}, create: { code: "QTHT", name: "Phòng Quản trị hệ thống", blockId: block.id } });
    const loc = await prisma.location.upsert({ where: { code: "VP" }, update: {}, create: { code: "VP", name: "Văn phòng công ty", type: "OFFICE" } });
    const pos = await prisma.position.upsert({ where: { code: "QTHT" }, update: {}, create: { code: "QTHT", name: "Quản trị hệ thống" } });
    const grade = await prisma.grade.upsert({ where: { code: "QT" }, update: {}, create: { code: "QT", name: "Quản trị" } });
    user = await prisma.user.create({ data: { code, fullName: name, positionId: pos.id, gradeId: grade.id, departmentId: dept.id, locationId: loc.id, ...data } });
  }
  await prisma.userRole.create({ data: { userId: user.id, role: Role.ADMIN } });
  await prisma.auditLog.create({ data: { action: "account.bootstrap_admin", entityType: "User", entityId: user.id, after: { code } } });
  process.stdout.write(`\nChủ quản trị: ${code}\nMật khẩu tạm (hiển thị 1 lần, hết hạn sau 24 giờ): ${temp}\nĐăng nhập và đổi mật khẩu ngay, sau đó thiết lập MFA.\n\n`);
}

main().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
