"use client";
/** BKS thiết lập target từng cụm: kế hoạch sản lượng cam kết (tỷ đồng) — phiếu BCH tự nhận, ô 1.1 bị khoá */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";

type Row = { sheetId: string; code: string; name: string; locked: boolean; target: { plan: number | null; noCommit: boolean } | null; bch: { plan: number | null; noCommit: boolean } | null };
const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
const toNum = (s: string) => { const t = s.trim().replace(/\./g, "").replace(",", "."); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : NaN; };

export function TargetPanel({ periodId, periodName, rows }: { periodId: string; periodName: string; rows: Row[] }) {
  const router = useRouter();
  const init = useMemo(() => Object.fromEntries(rows.map((r) => [r.sheetId, { plan: r.target?.plan != null ? String(r.target.plan).replace(".", ",") : "", noCommit: !!r.target?.noCommit }])), [rows]);
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);
  const set = (id: string, v: Partial<{ plan: string; noCommit: boolean }>) => { setF((x) => ({ ...x, [id]: { ...x[id], ...v } })); setMsg(null); };
  const bad = rows.filter((r) => Number.isNaN(toNum(f[r.sheetId].plan)));
  const given = rows.filter((r) => r.target).length;
  async function save() {
    if (bad.length) { setErr(new Error(`Số không hợp lệ: ${bad.map((r) => r.code).join(", ")}`)); return; }
    setBusy(true); setErr(null);
    try {
      const r = await api<{ changed: number }>("/api/kpi-cum/muc-tieu", { method: "PUT", body: { periodId, rows: rows.filter((x) => !x.locked).map((x) => ({ sheetId: x.sheetId, plan: f[x.sheetId].noCommit ? null : toNum(f[x.sheetId].plan), noCommit: f[x.sheetId].noCommit })) } });
      setMsg(`Đã lưu target ${r.changed} cụm.`); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  return (
    <details className="crit-card lim-card" open={given < rows.length}>
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0">
          <h2 className="crit-title">Thiết lập target sản lượng từng cụm · {periodName}</h2>
          <span className="crit-sub">Kế hoạch sản lượng cam kết (mục 1.1, tỷ đồng) — phiếu cụm tự lấy và khoá ô này · đã đặt {given}/{rows.length} cụm · để trống = BCH tự nhập</span>
        </div>
      </summary>
      <div className="tbl-wrap mt-3"><table className="xl" style={{ minWidth: "46rem" }}>
        <thead><tr><th className="xl-n" /><th>Mã cụm</th><th>Cụm công trình</th><th>Kế hoạch SL cam kết (tỷ)</th><th>Không ký cam kết</th><th>BCH đang nhập</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.sheetId}>
              <td className="xl-n">{i + 1}</td>
              <td className="font-semibold">{r.code}</td>
              <td>{r.name}{r.locked && <span className="ml-1 text-xs text-[var(--shell-muted)]">(đã chốt)</span>}</td>
              <td><input className={`input !py-1 text-right ${Number.isNaN(toNum(f[r.sheetId].plan)) ? "!border-red-400" : ""}`} inputMode="decimal" disabled={r.locked || f[r.sheetId].noCommit} value={f[r.sheetId].noCommit ? "" : f[r.sheetId].plan} placeholder="Trống" onChange={(e) => set(r.sheetId, { plan: e.target.value })} aria-label={`Kế hoạch ${r.code}`} /></td>
              <td className="text-center"><input type="checkbox" disabled={r.locked} checked={f[r.sheetId].noCommit} onChange={(e) => set(r.sheetId, { noCommit: e.target.checked })} aria-label={`Không ký cam kết ${r.code}`} /></td>
              <td className="text-right text-[var(--shell-muted)]">{r.bch ? (r.bch.noCommit ? "Không ký" : fmt(r.bch.plan)) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <ErrorBox error={err} />
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
        <button type="button" className="btn btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? "Đang lưu…" : "Lưu target"}</button>
      </div>
    </details>
  );
}
