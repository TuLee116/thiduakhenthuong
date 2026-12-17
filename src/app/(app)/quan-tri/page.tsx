import { mailConfigured } from "@/lib/mailer";
import { archiveConfigured } from "@/lib/archive";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { PERIOD_STATUS, fmtDate } from "@/lib/labels";

export default async function Page() {
  const now = new Date();
  const [total, notIssued, tempValid, tempExpired, changed, inactive, periods] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, isTempPassword: true, passwordChangedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, passwordHash: { not: null }, isTempPassword: true, passwordChangedAt: { not: null }, tempPasswordExpires: { gte: now } } }),
    prisma.user.count({ where: { deletedAt: null, passwordHash: { not: null }, isTempPassword: true, passwordChangedAt: { not: null }, tempPasswordExpires: { lt: now } } }),
    prisma.user.count({ where: { deletedAt: null, isTempPassword: false } }),
    prisma.user.count({ where: { deletedAt: null, active: false } }),
    prisma.period.findMany({ orderBy: { startDate: "desc" }, take: 5 }),
  ]);
  const stat = (n: number, l: string, href: string) => (
    <Link href={href} className="card no-underline hover:border-brand-600"><div className="text-2xl font-semibold">{n}</div><div className="text-xs text-slate-500">{l}</div></Link>
  );
  return (
    <>
      <h1>Quản trị hệ thống</h1>
      {!archiveConfigured() && <div className="warn">Chưa cấu hình <b>kho GitHub lưu trữ</b>: khi quản trị xoá, bản sao dữ liệu đang ghi tạm vào Nhật ký. Tạo 1 kho GitHub <b>riêng tư (private)</b> rồi đặt biến môi trường <code>ARCHIVE_GITHUB_REPO</code> (vd <code>tanminhnhan/tdkt-luu-tru</code>) và <code>ARCHIVE_GITHUB_TOKEN</code> (token chỉ quyền Contents của kho đó).</div>}
      {!mailConfigured() && <div className="warn">Chưa bật gửi email: “Quên mật khẩu” gửi <b>yêu cầu cấp lại đăng nhập</b> cho BKS / quản trị duyệt (menu Cấp lại đăng nhập); bật email để có thêm cách tự đặt lại qua liên kết. Bật bằng biến môi trường trên Railway: <code>MAIL_FROM</code> + <code>RESEND_API_KEY</code> (khuyên dùng) hoặc <code>SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS</code>.</div>}
      {!env.adminMfaRequired && <div className="warn">MFA cho quản trị đang TẮT (staging). Bật ADMIN_MFA_REQUIRED=true khi vận hành thật. <Link href="/xac-thuc-mfa">Thiết lập MFA</Link></div>}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stat(total, "Tổng tài khoản", "/quan-tri/tai-khoan")}
        {stat(changed, "Đã đổi mật khẩu", "/quan-tri/tai-khoan?status=CHANGED")}
        {stat(tempValid, "Mã tạm (quên MK) còn hạn", "/quan-tri/tai-khoan?status=TEMP_VALID")}
        {stat(tempExpired, "Mã tạm hết hạn", "/quan-tri/tai-khoan?status=TEMP_EXPIRED")}
        {stat(notIssued, "Chưa kích hoạt (lần đầu chỉ cần ID)", "/quan-tri/tai-khoan?status=NOT_ISSUED")}
        {stat(inactive, "Đang khóa", "/quan-tri/tai-khoan?active=0")}
      </div>
      <section className="card space-y-2">
        <h2>Đợt xét gần đây</h2>
        <ul className="space-y-1 text-sm">
          {periods.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2">
              <span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span>
              <Link href={`/quan-tri/dot-xet/${p.id}`}>{p.name}</Link>
              <span className="text-xs text-slate-500">{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
