"use client";
import { useState } from "react";
import { api, ErrorBox } from "@/components/client";

export default function MfaForm({ enabled, verified }: { enabled: boolean; verified: boolean }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [otp, setOtp] = useState("");
  const [err, setErr] = useState<Error | null>(null);
  if (verified) return <div className="ok">Phiên này đã xác thực MFA. <a href="/quan-tri">Vào trang quản trị</a></div>;
  return (
    <div className="space-y-3">
      <ErrorBox error={err} />
      {!enabled && !setup && (
        <button className="btn btn-primary" onClick={async () => { try { setSetup(await api("/api/auth/mfa/setup", { method: "POST" })); } catch (e) { setErr(e as Error); } }}>
          Thiết lập MFA
        </button>
      )}
      {setup && (
        <div className="space-y-2 text-sm">
          <p>1. Quét mã QR bằng ứng dụng xác thực:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt="Mã QR MFA" className="h-48 w-48" />
          <p>Hoặc nhập khóa: <code className="break-all rounded bg-slate-100 px-1">{setup.secret}</code></p>
          <p>2. Nhập mã 6 số để xác nhận:</p>
        </div>
      )}
      {(enabled || setup) && (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); try { await api("/api/auth/mfa/verify", { body: { otp } }); window.location.href = "/quan-tri"; } catch (e) { setErr(e as Error); } }}>
          <input className="input" inputMode="numeric" autoComplete="one-time-code" placeholder="Mã 6 số" value={otp} onChange={(e) => setOtp(e.target.value)} />
          <button className="btn btn-primary">Xác nhận</button>
        </form>
      )}
    </div>
  );
}
