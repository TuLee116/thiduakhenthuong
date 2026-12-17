"use client";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";

type Site = { id: string; code: string; name: string; location: string; on: boolean; rep: boolean };

/** Chọn cụm công trình được chấm KPI tập thể — cụm bỏ chọn chỉ đánh giá cá nhân */
export function ClusterPicker({ sites }: { sites: Site[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const shown = useMemo(() => { const k = q.trim().toLowerCase(); return k ? sites.filter((s) => `${s.code} ${s.name} ${s.location}`.toLowerCase().includes(k)) : sites; }, [q, sites]);
  const toggle = (id: string) => setSel((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const all = (v: boolean) => setSel((x) => { const n = new Set(x); for (const s of shown) if (v) n.add(s.id); else n.delete(s.id); return n; });
  async function save() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ on: number; off: number; created: number; noRep: string[] }>("/api/kpi-cum/cum-cham", { method: "PUT", body: { ids: [...sel] } });
      setMsg(`Đã lưu: thêm ${r.on}, bỏ ${r.off} cụm${r.created ? ` · tạo ${r.created} phiếu KPI cụm cho đợt đang chạy` : ""}${r.noRep.length ? ` · ${r.noRep.length} cụm chưa có đại diện nên chưa có phiếu` : ""}.`);
      setOpen(false); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const n = sites.filter((s) => s.on).length;
  return (
    <>
      <button type="button" className="btn btn-sm" onClick={() => { setSel(new Set(sites.filter((s) => s.on).map((s) => s.id))); setQ(""); setErr(null); setMsg(null); setOpen(true); }}>
        ☑ Chọn cụm chấm tập thể ({n}/{sites.length})
      </button>
      {msg && <span className="text-xs font-semibold text-emerald-300">{msg}</span>}
      {open && createPortal(
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col gap-3 text-left text-[var(--shell-ink)]" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="!mb-0">Cụm công trình chấm KPI tập thể</h3>
              <p className="text-xs text-[var(--shell-muted)]">Tích = có phiếu KPI cụm, vào Giải Tập thể Công trình. Bỏ tích = cụm chỉ đánh giá cá nhân (KPI cá nhân giữ nguyên). Đợt đang chạy: cụm mới tích được tạo phiếu ngay; cụm bỏ tích ẩn khỏi tổng hợp (tích lại thì hiện lại số liệu).</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input className="input min-w-48 flex-1" placeholder="Tìm mã, tên cụm, địa điểm…" value={q} onChange={(e) => setQ(e.target.value)} />
              <button type="button" className="btn btn-sm" onClick={() => all(true)}>Chọn hết</button>
              <button type="button" className="btn btn-sm" onClick={() => all(false)}>Bỏ hết</button>
              <b className="text-sm">{sel.size}/{sites.length}</b>
            </div>
            <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[var(--shell-line)]">
              {shown.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-3 border-b border-[var(--shell-line)] px-3 py-2 text-sm last:border-0 hover:bg-[var(--shell-hover,rgba(0,0,0,.03))]">
                  <input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} />
                  <span className="w-24 shrink-0 font-semibold tabular-nums">{s.code}</span>
                  <span className="min-w-0 flex-1 truncate">{s.name}<span className="block truncate text-xs text-[var(--shell-muted)]">{s.location}</span></span>
                  {!s.rep && <span className="badge bg-amber-100 text-amber-800" title="Chưa có đại diện cụm → chưa tạo được phiếu">Chưa có đại diện</span>}
                </label>
              ))}
              {!shown.length && <div className="p-3 text-sm text-[var(--shell-muted)]">Không có cụm phù hợp.</div>}
            </div>
            <ErrorBox error={err} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setOpen(false)}>Huỷ</button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>
            </div>
          </div>
        </div>, document.body,
      )}
    </>
  );
}
