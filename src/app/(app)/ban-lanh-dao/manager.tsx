"use client";
import { uiPrompt } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";

type P = { id: string; fullName: string; email: string | null; code: string; titleText: string | null; position: { name: string }; roles: { role: string }[] };

export default function LeaderManager({ rows }: { rows: { id: string; name: string; sub: string }[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<P[]>([]);
  const [err, setErr] = useState<ApiError | null>(null);
  async function search(v: string) {
    setQ(v);
    if (v.trim().length < 2) { setFound([]); return; }
    try { setFound(await api<P[]>(`/api/ban-lanh-dao?q=${encodeURIComponent(v)}`)); } catch (e) { setErr(e as ApiError); }
  }
  async function set(userId: string, on: boolean, name: string) {
    const reason = await uiPrompt(`${on ? "Gán" : "Gỡ"} ${name} ${on ? "vào" : "khỏi"} Ban Lãnh đạo (Cấp 3).\n\nLý do (ghi nhật ký):`);
    if (!reason?.trim()) return;
    setErr(null);
    try { await api("/api/ban-lanh-dao", { body: { userId, on, reason } }); setQ(""); setFound([]); router.refresh(); } catch (e) { setErr(e as ApiError); }
  }
  return (
    <div className="space-y-3">
      <section className="card space-y-2">
        <h2 className="!mb-0">Thành viên ({rows.length})</h2>
        {rows.length ? (
          <ul className="space-y-1 text-sm">{rows.map((r) => <li key={r.id} className="flex items-center gap-2"><b>{r.name}</b><span className="text-xs text-slate-500">{r.sub}</span><button className="btn btn-sm ml-auto text-red-700" onClick={() => set(r.id, false, r.name)}>Gỡ</button></li>)}</ul>
        ) : <p className="text-sm text-amber-700">Chưa có thành viên — phiếu sẽ không có người xác nhận cấp 3.</p>}
      </section>
      <section className="card space-y-2">
        <h2 className="!mb-0">Thêm thành viên</h2>
        <input className="input" value={q} onChange={(e) => search(e.target.value)} placeholder="Gõ họ tên hoặc ID (từ 2 ký tự)…" />
        <ul className="space-y-1 text-sm">
          {found.map((u) => {
            const has = u.roles.some((r) => r.role === "FINALIZER");
            return <li key={u.id} className="flex items-center gap-2"><span>{u.fullName} <span className="text-xs text-slate-500">· {u.email ? `${u.email.split("@")[0]} · ` : ""}{u.titleText || u.position.name}</span></span>{has ? <span className="badge ml-auto bg-emerald-100 text-emerald-800">Đã là Lãnh đạo</span> : <button className="btn btn-sm btn-primary ml-auto" onClick={() => set(u.id, true, u.fullName)}>+ Thêm</button>}</li>;
          })}
        </ul>
        <ErrorBox error={err} />
      </section>
    </div>
  );
}
