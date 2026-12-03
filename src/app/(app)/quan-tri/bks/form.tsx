"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";

type Opt = { id: string; label: string; n: number };

export function CheckList({ title, opts, value, onChange, disabled }: { title: string; opts: Opt[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  return (
    <div>
      <div className="label">{title} <span className="text-slate-400">({value.length} đã chọn)</span></div>
      <div className="grid max-h-64 grid-cols-1 gap-0.5 overflow-auto rounded border border-slate-200 p-1 text-sm sm:grid-cols-2">
        {opts.map((o) => (
          <label key={o.id} className="flex items-center gap-1.5 rounded px-1 hover:bg-slate-50">
            <input type="checkbox" disabled={disabled} checked={value.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />
            <span className="flex-1">{o.label}</span>
            <span className="text-xs text-slate-400">{o.n} người</span>
          </label>
        ))}
        {!opts.length && <span className="muted p-1">Chưa có danh mục.</span>}
      </div>
    </div>
  );
}

export default function PolicyForm(props: { policyKey: string; gradeIds: string[]; positionIds: string[]; grades: Opt[]; positions: Opt[] }) {
  const router = useRouter();
  const [g, setG] = useState(props.gradeIds);
  const [p, setP] = useState(props.positionIds);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    const reason = window.prompt("Lý do thay đổi phân quyền (ghi nhật ký):");
    if (reason === null) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      await api(`/api/admin/access-policy/${props.policyKey}`, { method: "PUT", body: { gradeIds: g, positionIds: p, reason } });
      setMsg("Đã lưu phân quyền");
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  return (
    <section className="card space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <CheckList title="Cấp bậc được mở" opts={props.grades} value={g} onChange={setG} />
        <CheckList title="Chức vụ được mở" opts={props.positions} value={p} onChange={setP} />
      </div>
      <div className="flex items-center gap-2">
        <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Đang lưu…" : "Lưu phân quyền"}</button>
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
      </div>
      <ErrorBox error={err} />
    </section>
  );
}
