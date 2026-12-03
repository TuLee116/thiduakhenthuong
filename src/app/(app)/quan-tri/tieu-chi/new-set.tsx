"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";

export default function NewSet() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ code: "", name: "", kind: "INDIVIDUAL" });
  const [err, setErr] = useState<Error | null>(null);
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>+ Bộ tiêu chí mới</button>;
  return (
    <form className="card grid gap-2 sm:grid-cols-5" onSubmit={async (e) => { e.preventDefault(); try { const r = await api<{ id: string }>("/api/admin/criteria-sets", { body: f }); router.push(`/quan-tri/tieu-chi/moi?set=${r.id}`); } catch (e) { setErr(e as Error); } }}>
      <input className="input" placeholder="Mã" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required />
      <input className="input sm:col-span-2" placeholder="Tên bộ tiêu chí" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
      <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="INDIVIDUAL">Cá nhân</option><option value="DEPARTMENT">Tập thể phòng ban</option></select>
      <div className="flex gap-2"><button className="btn btn-primary">Tạo</button><button type="button" className="btn" onClick={() => setOpen(false)}>Hủy</button></div>
      <div className="sm:col-span-5"><ErrorBox error={err} /></div>
    </form>
  );
}
