"use client";
/** Quên mật khẩu → gửi yêu cầu cấp lại đăng nhập cho Ban Kiểm soát / quản trị */
import { useState } from "react";
import Link from "next/link";
import { api, ErrorBox, useHydrated } from "@/components/client";

export default function RequestForm({ domain, hours }: { domain: string; hours: number }) {
  const ready = useHydrated();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<Error | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await api("/api/auth/login-request", { body: { code, message: message || undefined } }); setSent(true); } catch (er) { setErr(er as Error); } finally { setBusy(false); }
  }
  if (sent) return (
    <div className="space-y-3">
      <div className="ok text-sm">Đã gửi yêu cầu cho Ban Kiểm soát / quản trị. Khi được đồng ý, bạn đăng nhập lại <b>như lần đầu</b>: chỉ nhập ID, <b>để trống mật khẩu</b>, rồi tự đặt mật khẩu mới (trong {hours} giờ kể từ lúc được đồng ý).</div>
      <Link href="/dang-nhap" className="btn btn-primary w-full no-underline">Về trang đăng nhập</Link>
    </div>
  );
  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBox error={err} />
      <div>
        <label className="label" htmlFor="rq-code">ID đăng nhập</label>
        <div className="flex items-stretch">
          <input id="rq-code" type="text" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="username" required
            className={`input ${code.includes("@") ? "" : "rounded-r-none"}`} placeholder="vd: nguyenvana" value={code} onChange={(e) => setCode(e.target.value)} />
          {!code.includes("@") && <span className="auth-suffix">@{domain}</span>}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="rq-msg">Lời nhắn (không bắt buộc)</label>
        <input id="rq-msg" className="input" maxLength={500} placeholder="vd: Họ tên, đơn vị, số điện thoại để BKS xác minh" value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <button className="btn btn-primary w-full" disabled={busy || !ready}>{busy ? "Đang gửi…" : "Gửi yêu cầu cấp lại đăng nhập"}</button>
      <Link href="/dang-nhap" className="block text-center text-sm font-medium">Quay lại đăng nhập</Link>
    </form>
  );
}
