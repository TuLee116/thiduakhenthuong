"use client";
import { useState } from "react";
import Link from "next/link";
import { api, ErrorBox, useHydrated } from "@/components/client";

export default function ForgotForm({ domain }: { domain: string }) {
  const ready = useHydrated();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<Error | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await api("/api/auth/forgot", { body: { code } }); setSent(true); } catch (er) { setErr(er as Error); } finally { setBusy(false); }
  }
  if (sent) return (
    <div className="space-y-3">
      <div className="ok text-sm">Nếu ID <b>{code.includes("@") ? code : `${code}@${domain}`}</b> có trong hệ thống, liên kết đặt lại mật khẩu đã được gửi tới email đó. Liên kết có hiệu lực 30 phút, dùng 1 lần.</div>
      <p className="auth-help !mt-0">Không thấy email? Kiểm tra mục Thư rác / Spam, hoặc liên hệ quản trị viên.</p>
      <Link href="/dang-nhap" className="btn btn-primary w-full no-underline">Về trang đăng nhập</Link>
    </div>
  );
  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBox error={err} />
      <div>
        <label className="label" htmlFor="code">ID đăng nhập</label>
        <div className="flex items-stretch">
          <input id="code" type="text" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="username" autoFocus required
            className={`input ${code.includes("@") ? "" : "rounded-r-none"}`} placeholder="vd: nguyenvana" value={code} onChange={(e) => setCode(e.target.value)} />
          {!code.includes("@") && <span className="auth-suffix">@{domain}</span>}
        </div>
      </div>
      <button className="btn btn-primary w-full" disabled={busy || !ready}>{busy ? "Đang gửi…" : "Gửi liên kết đặt lại"}</button>
      <Link href="/dang-nhap" className="block text-center text-sm font-medium">Quay lại đăng nhập</Link>
    </form>
  );
}
