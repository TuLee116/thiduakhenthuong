"use client";
import { useState } from "react";
import { api, ErrorBox } from "@/components/client";

export default function SetupForm({ domain }: { domain: string }) {
  const [f, setF] = useState({ token: "", email: "bankiemsoat", fullName: "", password: "", confirm: "" });
  const [err, setErr] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (f.password !== f.confirm) return setErr(new Error("Mật khẩu nhập lại không khớp"));
    setBusy(true);
    try {
      const r = await api<{ next: string }>("/api/setup", { body: { token: f.token, email: f.email, fullName: f.fullName, password: f.password } });
      window.location.href = r.next;
    } catch (e) {
      setErr(e as Error);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <ErrorBox error={err} />
      <label className="block"><span className="label">Mã khởi tạo (giá trị biến SETUP_TOKEN)</span>
        <input className="input" type="password" autoComplete="off" value={f.token} onChange={set("token")} required /></label>
      <label className="block"><span className="label">ID đăng nhập (email)</span>
        <span className="flex items-stretch">
          <input className="input rounded-r-none" type="text" inputMode="email" autoCapitalize="none" autoComplete="username" placeholder="vd: bankiemsoat" value={f.email} onChange={set("email")} required />
          {!f.email.includes("@") && <span className="flex items-center whitespace-nowrap rounded-r-md border border-l-0 border-slate-300 bg-slate-50 px-2 text-sm text-slate-500">@{domain}</span>}
        </span></label>
      <label className="block"><span className="label">Họ và tên</span>
        <input className="input" value={f.fullName} onChange={set("fullName")} required /></label>
      <label className="block"><span className="label">Mật khẩu (tối thiểu 6 ký tự, gồm chữ thường, chữ hoa, số, ký tự đặc biệt; không chứa ID đăng nhập)</span>
        <input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set("password")} required /></label>
      <label className="block"><span className="label">Nhập lại mật khẩu</span>
        <input className="input" type="password" autoComplete="new-password" value={f.confirm} onChange={set("confirm")} required /></label>
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Đang khởi tạo…" : "Khởi tạo và đăng nhập"}</button>
      <p className="text-xs text-slate-500">Nếu email đã có trong hệ thống (đã nhập Excel), tài khoản đó được gán quyền chủ quản trị. Chỉ thực hiện được một lần.</p>
    </form>
  );
}
