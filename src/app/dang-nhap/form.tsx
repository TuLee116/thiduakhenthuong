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
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 overflow-hidden pt-0">
        <div className="tmn-rule -mx-4" />
        <div className="text-center">
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="Tân Minh Nhân" className="mx-auto mb-2 h-16 w-auto" />
          )}
          <h1>Thi đua – Khen thưởng</h1>
          <p className="muted">Đăng nhập bằng ID email công ty</p>
        </div>
        <ErrorBox error={err} />
        <div>
          <label className="label" htmlFor="code">ID đăng nhập (email)</label>
          <div className="flex items-stretch">
            <input id="code" type="text" inputMode="email" autoCapitalize="none" spellCheck={false} className="input rounded-r-none" placeholder="vd: test" autoComplete="username" value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
            {!code.includes("@") && <span className="flex items-center whitespace-nowrap rounded-r-md border border-l-0 border-slate-300 bg-slate-50 px-2 text-sm text-slate-500">@{domain}</span>}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pw">Mật khẩu</label>
          <input id="pw" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
        <p className="text-xs text-slate-500">Quên mật khẩu? Liên hệ chủ quản trị để được cấp lại mã tạm.</p>
      </form>
    </main>
  );
}
