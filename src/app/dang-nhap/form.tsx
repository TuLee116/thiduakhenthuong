"use client";
import { useState } from "react";
import { api, ErrorBox } from "@/components/client";

export default function LoginForm({ domain, next, logo }: { domain: string; next: string; logo?: string | null }) {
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
      window.location.href = r.mustChangePassword ? `/doi-mat-khau?next=${encodeURIComponent(next)}` : next;
    } catch (e) {
      setErr(e as Error);
      setBusy(false);
    }
  }
  return (
    <main className="auth-bg">
      <form onSubmit={submit} className="auth-card space-y-4">
        <div>
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="Tân Minh Nhân" className="mx-auto h-24 w-auto" />
          )}
          <h1>Thi đua – Khen thưởng</h1>
          <p className="auth-sub">Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân</p>
        </div>
        <ErrorBox error={err} />
        <div>
          <label className="label" htmlFor="code">ID đăng nhập</label>
          <div className="flex items-stretch">
            <input id="code" type="text" inputMode="email" autoCapitalize="none" spellCheck={false} className={`input ${code.includes("@") ? "" : "rounded-r-none"}`} placeholder="vd: nguyenvana" autoComplete="username" value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
            {!code.includes("@") && <span className="flex items-center whitespace-nowrap rounded-r-[.6rem] border border-l-0 border-[#e3e8f1] bg-[#eef2f8] px-2.5 text-sm text-slate-500">@{domain}</span>}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pw">Mật khẩu</label>
          <input id="pw" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
        <p className="auth-help">Quên mật khẩu? Liên hệ quản trị viên để được cấp lại.</p>
      </form>
      <p className="auth-credit"><span className="block">Hệ thống xây dựng bởi Ban Kiểm soát</span><span className="block">Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân</span></p>
    </main>
  );
}
