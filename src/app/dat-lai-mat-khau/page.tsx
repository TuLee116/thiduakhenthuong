import Link from "next/link";
import { Credit } from "@/components/credit";
import { AuthTopbar } from "@/components/auth-topbar";
import { checkResetToken } from "@/server/services/accounts";
import ResetForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = (await searchParams).token ?? "";
  const who = await checkResetToken(token);
  return (
    <main className="auth-bg">
      <AuthTopbar homeHref="/dang-nhap" homeLabel="Đăng nhập" />
      <div className="auth-card space-y-4">
        <div className="space-y-1">
          <h1>Đặt mật khẩu mới</h1>
          {who && <p className="auth-sub">{who.fullName} ({who.loginId})</p>}
        </div>
        {who ? <ResetForm token={token} /> : (
          <div className="space-y-3">
            <div className="err text-sm">Liên kết không hợp lệ, đã dùng hoặc đã hết hạn (30 phút).</div>
            <Link href="/quen-mat-khau" className="btn btn-primary w-full no-underline">Gửi yêu cầu mới</Link>
          </div>
        )}
      </div>
      <p className="auth-credit"><Credit internal /></p>
    </main>
  );
}
