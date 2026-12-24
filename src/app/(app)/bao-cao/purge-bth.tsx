"use client";
/** BKS / quản trị đợt: chọn BTH (theo Khối · Cấp 1) → xoá toàn bộ người trong BTH để Cấp 1 đề xuất lại từ đầu */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { uiConfirm, uiPrompt } from "@/components/dialog";

export type BthPick = { key: string; unit: string; proposer: string; status: string; ids: string[] };

export function PurgeBth({ lists }: { lists: BthPick[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState("");
  const run = async () => {
    const picked = lists.filter((l) => sel.has(l.key));
    if (!picked.length) return;
    if (!(await uiConfirm(`Xoá ${picked.length} BTH (${picked.map((l) => l.unit).join(", ")}) — ${picked.reduce((t, l) => t + l.ids.length, 0)} người? Xoá cả phiếu đề xuất, xếp hạng, ý kiến BKS / Lãnh đạo; Cấp 1 chọn lại từ đầu.`, { danger: true, ok: "Xoá BTH" }))) return;
    const reason = await uiPrompt("Lý do xoá (lưu vào nhật ký):");
    if (!reason?.trim()) return;
    setBusy(true); setErr(null); setMsg("");
    try { await api("/api/khen-thuong/xoa", { body: { ids: picked.flatMap((l) => l.ids), reason } }); setMsg(`Đã xoá ${picked.length} BTH.`); setSel(new Set()); router.refresh(); }
    catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 text-sm">
      <p className="text-[var(--shell-muted)]">Chọn BTH cần xoá để Cấp 1 đề xuất lại từ đầu. Xoá cả phiếu đề xuất, xếp hạng và ý kiến 2 cấp · có lưu nhật ký.</p>
      <ul className="space-y-1">
        {lists.map((l) => (
          <li key={l.key}><label className="flex items-center gap-2 rounded-lg border border-[var(--shell-line)] px-3 py-2">
            <input type="checkbox" checked={sel.has(l.key)} onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(l.key); else n.delete(l.key); return n; })} />
            <b>{l.unit}</b><span className="text-[var(--shell-muted)]">· Cấp 1: {l.proposer} · {l.ids.length} người · {l.status}</span>
          </label></li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-sm btn-danger" disabled={busy || !sel.size} onClick={run}>{busy ? "Đang xoá…" : `Xoá BTH đã chọn${sel.size ? ` (${sel.size})` : ""}`}</button>
        {msg && <span className="font-semibold text-emerald-700">✓ {msg}</span>}
      </div>
      <ErrorBox error={err} />
    </div>
  );
}
