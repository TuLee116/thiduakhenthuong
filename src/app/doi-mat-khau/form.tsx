"use client";
import { useState } from "react";
import Link from "next/link";
import { api, ErrorBox } from "@/components/client";

export default function ChangePasswordForm({ forced, nextUrl = "/" }: { forced: boolean; nextUrl?: string }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [err, setErr] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== again) return setErr(new Error("Mật khẩu nhập lại không khớp"));
    setBusy(true);
    setErr(null);
    try {
      await api("/api/auth/change-password", { body: { current: cur, next } });
      window.location.href = nextUrl;
    } catch (e) {
      setErr(e as Error);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <ErrorBox error={err} />
      <div>
        <label className="label">{forced ? "Mật khẩu tạm" : "Mật khẩu hiện tại"}</label>
        <input type="password" className="input" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
      </div>
      <div>
        <label className="label">Mật khẩu mới (tối thiểu 6 ký tự, gồm chữ thường, chữ hoa, số, ký tự đặc biệt)</label>
        <input type="password" className="input" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={6} />
      </div>
      <div>
        <label className="label">Nhập lại mật khẩu mới</label>
        <input type="password" className="input" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
      </div>
      <button className="btn btn-primary w-full" disabled={busy}>Lưu mật khẩu</button>
      {!forced && <Link href={nextUrl} className="block text-center text-sm">Quay lại</Link>}
    </form>
  );
}
