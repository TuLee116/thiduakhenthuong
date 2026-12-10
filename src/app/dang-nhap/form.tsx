"use client";
import { useState } from "react";
import { api, ErrorBox, useHydrated } from "@/components/client";
import { AuthTopbar } from "@/components/auth-topbar";
import { PasswordInput } from "@/components/password-input";
import { loginDestination } from "@/lib/next-path";

type Texts = { heading: string; subtitle: string; idLabel: string; help: string };
export default function LoginForm({ domain, next, logo, texts, credit, canReset = false }: { domain: string; next: string; logo?: string | null; texts: Texts; credit: { line1: string; line2: string }; canReset?: boolean }) {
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
      window.location.href = r.mustChangePassword ? `/doi-mat-khau?next=${encodeURIComponent(dest)}` : dest;
    } catch (e) {
      setErr(e as Error);
      setBusy(false);
    }
  }
  return (
    <main className="auth-bg">
      <AuthTopbar />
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
              autoFocus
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
        {canReset && <p className="!mt-3 text-center text-sm"><a href="/quen-mat-khau" className="font-semibold">Quên mật khẩu? Đặt lại qua email</a></p>}
        {texts.help && <p className="auth-help">{canReset ? texts.help.replace(/^Quên mật khẩu\?\s*/i, "Không nhận được email? ") : texts.help}</p>}
      </form>
      {(credit.line1 || credit.line2) && (
        <p className="auth-credit">
          {credit.line1 && <span className="block">{credit.line1}</span>}
          {credit.line2 && <span className="block">{credit.line2}</span>}
        </p>
      )}
    </main>
  );
}
