import { Credit } from "@/components/credit";
import { AuthTopbar } from "@/components/auth-topbar";
import { env } from "@/lib/env";
import { mailConfigured } from "@/lib/mailer";
import ForgotForm from "./form";
import RequestForm from "./request-form";
import { RESET_HOURS } from "@/server/services/login-requests";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <main className="auth-bg">
      <AuthTopbar homeHref="/dang-nhap" homeLabel="Đăng nhập" />
      <div className="auth-card space-y-4">
        <div className="space-y-1">
          <h1>Quên mật khẩu</h1>
          <p className="auth-sub">Nhập ID đăng nhập để gửi yêu cầu cho Ban Kiểm soát / quản trị. Khi được đồng ý, bạn đăng nhập lại như lần đầu (chỉ nhập ID, tự đặt mật khẩu mới).</p>
        </div>
        <RequestForm domain={env.companyDomain} hours={RESET_HOURS} />
        {mailConfigured() && (
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">Hoặc nhận liên kết đặt lại qua email</summary>
            <div className="mt-3"><ForgotForm domain={env.companyDomain} /></div>
          </details>
        )}
      </div>
      <p className="auth-credit"><Credit internal /></p>
    </main>
  );
}
