import { Credit } from "@/components/credit";
import { AuthTopbar } from "@/components/auth-topbar";
import { env } from "@/lib/env";
import { mailConfigured } from "@/lib/mailer";
import ForgotForm from "./form";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <main className="auth-bg">
      <AuthTopbar homeHref="/dang-nhap" homeLabel="Đăng nhập" />
      <div className="auth-card space-y-4">
        <div className="space-y-1">
          <h1>Quên mật khẩu</h1>
          <p className="auth-sub">Nhập ID đăng nhập — hệ thống gửi liên kết đặt mật khẩu mới về email công ty của bạn.</p>
        </div>
        {mailConfigured() ? <ForgotForm domain={env.companyDomain} /> : (
          <div className="warn text-sm">Hệ thống chưa bật gửi email. Vui lòng liên hệ quản trị viên (Ban Kiểm soát) để được cấp lại mật khẩu tạm.</div>
        )}
      </div>
      <p className="auth-credit"><Credit /></p>
    </main>
  );
}
