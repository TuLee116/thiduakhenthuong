"use client";
import { useState } from "react";
import { api, ErrorBox } from "@/components/client";

type Verify = { backupCodes?: string[]; backupLeft: number; usedBackup: boolean };

/** MFA: mã 6 số từ ứng dụng xác thực hoặc mã dự phòng (dùng 1 lần); lần đầu kích hoạt hiện 10 mã dự phòng để lưu */
export default function MfaForm({ enabled, verified, next, backupLeft }: { enabled: boolean; verified: boolean; next: string; backupLeft: number }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [otp, setOtp] = useState("");
  const [mode, setMode] = useState<"app" | "backup">("app");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const go = () => { window.location.href = next; };

  if (codes) return (
    <div className="space-y-3">
      <div className="warn text-sm"><b>Lưu 10 mã dự phòng này</b> (in ra hoặc cất nơi an toàn). Mỗi mã dùng <b>1 lần</b> thay cho mã 6 số khi không có điện thoại. Mã chỉ hiện <b>một lần</b>.</div>
      <div className="mfa-codes">{codes.map((c) => <code key={c}>{c}</code>)}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(codes.join("\n"))}>Sao chép</button>
        <button type="button" className="btn btn-primary ml-auto" onClick={go}>Tôi đã lưu — tiếp tục</button>
      </div>
    </div>
  );
  if (verified) return (
    <div className="space-y-3">
      <div className="ok">Phiên này đã xác thực MFA.{left !== null || backupLeft >= 0 ? ` Còn ${left ?? backupLeft} mã dự phòng.` : ""}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={busy} onClick={async () => { setBusy(true); try { setCodes((await api<{ backupCodes: string[] }>("/api/auth/mfa/backup", { method: "POST" })).backupCodes); } catch (e) { setErr(e as Error); } finally { setBusy(false); } }}>Tạo lại 10 mã dự phòng</button>
        <button type="button" className="btn btn-primary ml-auto" onClick={go}>Tiếp tục</button>
      </div>
      <ErrorBox error={err} />
    </div>
  );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await api<Verify>("/api/auth/mfa/verify", { body: { otp } });
      if (r.backupCodes) { setCodes(r.backupCodes); return; }
      setLeft(r.backupLeft);
      if (r.usedBackup && r.backupLeft <= 3) { alert(`Đã dùng mã dự phòng. Còn ${r.backupLeft} mã — vào lại trang này để tạo mã mới.`); }
      go();
    } catch (e) { setErr(e as Error); } finally { setBusy(false); }
  };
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
        <form className="space-y-2" onSubmit={submit}>
          {enabled && (
            <div className="rv-seg" role="tablist">
              <button type="button" className={mode === "app" ? "on" : ""} onClick={() => { setMode("app"); setOtp(""); }}>Mã 6 số (ứng dụng)</button>
              <button type="button" className={mode === "backup" ? "on" : ""} onClick={() => { setMode("backup"); setOtp(""); }}>Mã dự phòng</button>
            </div>
          )}
          <div className="flex gap-2">
            {mode === "app"
              ? <input className="input" inputMode="numeric" autoComplete="one-time-code" placeholder="Mã 6 số" value={otp} onChange={(e) => setOtp(e.target.value)} autoFocus />
              : <input className="input font-mono uppercase" autoComplete="off" placeholder="XXXX-XXXX" value={otp} onChange={(e) => setOtp(e.target.value)} autoFocus />}
            <button className="btn btn-primary" disabled={busy || !otp.trim()}>Xác nhận</button>
          </div>
          {mode === "backup" && <p className="text-xs text-[var(--shell-muted)]">Mỗi mã dự phòng chỉ dùng được 1 lần.</p>}
        </form>
      )}
      <p className="text-sm"><a href={next.startsWith("/quan-tri") ? "/tong-quan" : next}>Để sau</a> <span className="text-[var(--shell-muted)]">— vẫn dùng được các chức năng không phải quản trị</span></p>
    </div>
  );
}
