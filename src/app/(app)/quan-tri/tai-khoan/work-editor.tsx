"use client";
import { uiPrompt, uiAlert } from "@/components/dialog";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";

type Site = { id: string; code: string; name: string; projects: { id: string; code: string; name: string }[] };
type Work = { siteId: string | null; projects: { id: string; code: string; siteId: string; weight: number | null }[]; parts: { siteId: string; weight: number }[] };

/** Công trình làm việc & kiêm nhiệm nhiều cụm + trọng số % thời gian (bỏ trống = chia đều; cung cấp sau được) */
export default function WorkEditor({ userId, name, work, sites }: { userId: string; name: string; work: Work; sites: Site[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<Record<string, string>>({}); // projectId → % (chuỗi, "" = chia đều)
  const [main, setMain] = useState<string>("");
  const [q, setQ] = useState("");
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [busy, setBusy] = useState(false);
  const code = (siteId: string) => sites.find((x) => x.id === siteId)?.code ?? "—";
  const start = () => {
    setSel(Object.fromEntries(work.projects.map((x) => [x.id, x.weight === null ? "" : String(x.weight)])));
    setMain(work.siteId ?? ""); setQ(""); setErr(null); setOpen(true);
  };
  const ids = Object.keys(sel);
  const siteOf = (pid: string) => sites.find((s) => s.projects.some((p) => p.id === pid));
  const chosenSites = useMemo(() => [...new Set(ids.map((id) => siteOf(id)?.id).filter((x): x is string => !!x))], [ids.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const given = ids.map((id) => sel[id]).filter((v) => v !== "").map(Number);
  const sum = given.reduce((a, b) => a + b, 0);
  const rest = ids.filter((id) => sel[id] === "").length;
  const share = (id: string) => (sel[id] !== "" ? Number(sel[id]) : rest ? Math.max(0, (100 - sum) / rest) : 0);
  const bySite = chosenSites.map((sid) => ({ sid, w: Math.round(ids.filter((id) => siteOf(id)?.id === sid).reduce((a, id) => a + share(id), 0) * 100) / 100 }));
  const warn = ids.length < 2 && given.length ? "Trọng số chỉ dùng khi kiêm nhiệm từ 2 công trình" : sum > 100 ? `Tổng ${sum}% vượt 100%` : !rest && ids.length > 1 && given.length && Math.abs(sum - 100) > 0.01 ? `Tổng phải bằng 100% (đang ${sum}%)` : null;

  async function save() {
    const reason = await uiPrompt("Lý do thay đổi (ghi nhật ký):");
    if (!reason?.trim()) return;
    setBusy(true); setErr(null);
    try {
      const weights = Object.fromEntries(ids.filter((id) => sel[id] !== "").map((id) => [id, Number(sel[id])]));
      const r = await api<{ sheetsUpdated: number }>(`/api/admin/accounts/${userId}/projects`, { body: { siteId: main && chosenSites.includes(main) ? main : null, projectIds: ids, projectWeights: weights, reason } });
      if (r.sheetsUpdated) await uiAlert(`Đã cập nhật trọng số cho ${r.sheetsUpdated} phiếu KPI chức danh của đợt chưa công bố.`);
      setOpen(false); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <>
      {work.parts.length > 1 && (
        <div className="text-xs text-indigo-700 dark:text-indigo-300">Kiêm nhiệm: {work.parts.map((x) => `${code(x.siteId)} ${x.weight}%`).join(" · ")}{work.projects.every((x) => x.weight === null) ? " (chia đều — chưa có trọng số)" : ""}</div>
      )}
      <button type="button" className="text-xs underline decoration-dotted" onClick={start}>Công trình / kiêm nhiệm</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog" aria-modal>
          <div className="card max-h-[90vh] w-full max-w-2xl space-y-3 overflow-auto">
            <div className="flex items-start justify-between gap-2">
              <div><h2 className="!mb-0">Công trình & kiêm nhiệm — {name}</h2>
                <p className="text-xs text-slate-500">Chọn các công trình (có thể ở nhiều cụm). Mỗi cụm do <b>đại diện cụm đó</b> đánh giá phần của mình; điểm chung = Σ trọng số × điểm từng phần. Trọng số % thời gian làm việc — bỏ trống = chia đều, cung cấp sau được.</p></div>
              <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>✕</button>
            </div>
            <input className="input" placeholder="Tìm mã / tên công trình, cụm…" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="max-h-72 space-y-2 overflow-auto rounded border border-[var(--shell-line)] p-2 text-sm">
              {sites.map((s) => {
                const ps = s.projects.filter((p) => ids.includes(p.id) || !q || `${p.code} ${p.name} ${s.code} ${s.name}`.toLowerCase().includes(q.toLowerCase()));
                if (!ps.length) return null;
                return (
                  <div key={s.id}>
                    <div className="font-semibold">{s.code} – {s.name}</div>
                    {ps.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 pl-3">
                        <input type="checkbox" checked={p.id in sel} onChange={(e) => setSel((m) => { const n = { ...m }; if (e.target.checked) n[p.id] = ""; else delete n[p.id]; return n; })} />
                        <span className="flex-1">{p.code} – {p.name}</span>
                        {p.id in sel && <span className="flex items-center gap-1"><input className="input !w-20 !py-0.5 text-right" inputMode="decimal" placeholder="đều" value={sel[p.id]} onChange={(e) => setSel((m) => ({ ...m, [p.id]: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") }))} />%</span>}
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
            {chosenSites.length > 0 && (
              <div className="space-y-1 text-sm">
                <label className="flex items-center gap-2">Cụm chính:
                  <select className="input !w-auto" value={main && chosenSites.includes(main) ? main : chosenSites[0]} onChange={(e) => setMain(e.target.value)}>
                    {chosenSites.map((sid) => <option key={sid} value={sid}>{code(sid)}</option>)}
                  </select>
                </label>
                {bySite.length > 1 && <div>Phần đánh giá theo cụm: {bySite.map((x) => <b key={x.sid} className="mr-2">{code(x.sid)} {x.w}%</b>)}</div>}
              </div>
            )}
            {warn && <div className="warn text-sm">{warn}</div>}
            <ErrorBox error={err} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setOpen(false)}>Huỷ</button>
              <button type="button" className="btn btn-primary" disabled={busy || !!warn} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
