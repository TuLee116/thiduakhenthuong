"use client";
import { SignatureIntro } from "@/components/signature-intro";
import { ScreenGuard } from "@/components/screen-guard";
import { useState } from "react";
import { api, ErrorBox, useHydrated } from "@/components/client";
import { AuthTopbar } from "@/components/auth-topbar";
import { PasswordInput } from "@/components/password-input";
import { NOTICE } from "@/config/notice";
import { loginDestination } from "@/lib/next-path";

type Texts = { heading: string; subtitle: string; idLabel: string; help: string };
/** Video YouTube hiện dưới khung đăng nhập (mã video trong link youtu.be/<mã>) */
const LOGIN_VIDEO = "hMzCe-VkeyU";

export default function LoginForm({ domain, next, logo, texts }: { domain: string; next: string; logo?: string | null; texts: Texts; canReset?: boolean }) {
  const ready = useHydrated();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ mustChangePassword: boolean; needMfa: boolean }>("/api/auth/login", { body: { code, password } });
      // Từ trang chủ → Tổng quan; liên kết cụ thể (vd hết phiên giữa chừng) → quay lại đúng trang
      const dest = loginDestination(next);
      // Quản trị: xác thực MFA ngay sau khi đăng nhập (mã 6 số hoặc mã dự phòng)
      window.location.href = r.mustChangePassword ? `/doi-mat-khau?next=${encodeURIComponent(dest)}` : r.needMfa ? `/xac-thuc-mfa?next=${encodeURIComponent(dest)}` : dest;
    } catch (e) {
      setErr(e as Error);
      setBusy(false);
    }
  }
  return (
    <main className="auth-bg auth-bg--login">
      <ScreenGuard />
      <SignatureIntro />
      <AuthTopbar homeHref={null} />
      <form onSubmit={submit} className="auth-card space-y-4">
        <div className="space-y-1">
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="Tân Minh Nhân" referrerPolicy="no-referrer" className="auth-logo mx-auto mb-2 h-20 w-auto object-contain" />
          )}
          <h1>{texts.heading}</h1>
          {texts.subtitle && <p className="auth-sub">{texts.subtitle}</p>}
        </div>
        <ErrorBox error={err} />
        <div>
          <label className="label" htmlFor="code">{texts.idLabel}</label>
          <div className="flex items-stretch">
            <input
              id="code"
              type="text"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              className={`input ${code.includes("@") ? "" : "rounded-r-none"}`}
              placeholder="vd: nguyenvana"
              autoComplete="username"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            {!code.includes("@") && <span className="auth-suffix">@{domain}</span>}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pw">Mật khẩu</label>
          <PasswordInput id="pw" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="mt-1 text-xs text-slate-500">Lần đầu đăng nhập: chỉ nhập ID, <b>để trống mật khẩu</b>, rồi tự đặt mật khẩu.</p>
        </div>
        <button className="btn btn-primary w-full" disabled={busy || !ready}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
        <p className="!mt-3 text-center"><a href="/quen-mat-khau" className="auth-forgot">Quên mật khẩu? <span>Gửi yêu cầu cấp lại</span></a></p>
        {texts.help && !/^Quên mật khẩu/i.test(texts.help.trim()) && <p className="auth-help">{texts.help}</p>}
        <div className="auth-video">
          <iframe src={`https://www.youtube-nocookie.com/embed/${LOGIN_VIDEO}?rel=0&modestbranding=1&playsinline=1`} title="Video giới thiệu hệ thống Thi đua – Khen thưởng"
            loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
        </div>
      </form>
      <p className="auth-credit">
        <span className="block">{NOTICE.builder}</span>
        <span className="block">{NOTICE.copyright}</span>
        <span className="block font-semibold">{NOTICE.internal}</span>
      </p>
    </main>
  );
}
