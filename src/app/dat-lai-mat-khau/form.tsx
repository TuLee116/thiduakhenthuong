"use client";
import { useState } from "react";
import Link from "next/link";
import { api, ErrorBox, useHydrated } from "@/components/client";
import { PasswordInput } from "@/components/password-input";

export default function ResetForm({ token }: { token: string }) {
  const ready = useHydrated();
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<Error | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== again) return setErr(new Error("Mật khẩu nhập lại không khớp"));
    setBusy(true); setErr(null);
    try { await api("/api/auth/reset", { body: { token, password: pw } }); setDone(true); } catch (er) { setErr(er as Error); } finally { setBusy(false); }
  }
  if (done) return (
    <div className="space-y-3">
      <div className="ok text-sm">Đã đặt mật khẩu mới. Mọi phiên đăng nhập cũ đã được đăng xuất.</div>
      <Link href="/dang-nhap" className="btn btn-primary w-full no-underline">Đăng nhập</Link>
    </div>
  );
  return (
    <form onSubmit={submit} className="space-y-3.5">
      <ErrorBox error={err} />
      <div>
        <label className="label">Mật khẩu mới (tối thiểu 8 ký tự, gồm chữ thường, chữ hoa, số, ký tự đặc biệt)</label>
        <PasswordInput autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} autoFocus />
      </div>
      <div>
        <label className="label">Nhập lại mật khẩu mới</label>
        <PasswordInput autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
      </div>
      <button className="btn btn-primary w-full" disabled={busy || !ready}>{busy ? "Đang lưu…" : "Đặt mật khẩu mới"}</button>
    </form>
  );
}
