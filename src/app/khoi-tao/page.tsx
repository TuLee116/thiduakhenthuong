import { Credit } from "@/components/credit";
import { AuthTopbar } from "@/components/auth-topbar";
import Link from "next/link";
import { MIN_TOKEN, setupStatus } from "@/server/services/setup";
import SetupForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await setupStatus();
  return (
    <main className="auth-bg">
      <AuthTopbar />
      <div className="auth-card space-y-4">
        <div className="space-y-1">
          <h1>Khởi tạo chủ quản trị</h1>
          <p className="auth-sub">Thiết lập tài khoản quản trị đầu tiên của hệ thống Thi đua – Khen thưởng.</p>
        </div>
        {!s.needed ? (
          <>
            <div className="ok">Hệ thống đã có chủ quản trị. Trang khởi tạo đã khóa vĩnh viễn.</div>
            <Link href="/dang-nhap" className="btn btn-primary w-full">Đến trang đăng nhập</Link>
          </>
        ) : !s.tokenConfigured ? (
          <div className="warn space-y-2">
            <p><b>Chưa bật khởi tạo.</b> Trên Railway: Service → <b>Variables</b> → thêm biến <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-xs">SETUP_TOKEN</code> là một chuỗi bí mật ngẫu nhiên tối thiểu {MIN_TOKEN} ký tự, rồi chờ deploy lại và mở lại trang này.</p>
            <p>Sau khi khởi tạo xong, nên xóa biến <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-xs">SETUP_TOKEN</code>.</p>
          </div>
        ) : (
          <SetupForm domain={s.domain} />
        )}
      </div>
      <p className="auth-credit"><Credit internal /></p>
    </main>
  );
}
