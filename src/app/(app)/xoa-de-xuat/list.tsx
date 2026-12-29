"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { PurgeRow } from "@/server/services/nominations";
import { PurgeButton, usePurge } from "../de-xuat/purge-ui";

const ST: Record<string, [string, string]> = { DRAFT: ["Cấp 1 đang lập", "bg-slate-100 text-slate-700"], RETURNED: ["Trả lại Cấp 1", "bg-amber-100 text-amber-800"], SUBMITTED: ["Chờ BKS", "bg-blue-100 text-blue-800"], PENDING_FINAL: ["Chờ Lãnh đạo", "bg-indigo-100 text-indigo-800"], FINALIZED: ["Đã chốt", "bg-emerald-100 text-emerald-800"], SHEET: ["Chỉ có phiếu KPI", "bg-orange-100 text-orange-800"] };
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

export function PurgeList({ rows }: { rows: PurgeRow[] }) {
  const [q, setQ] = useState(""), [by, setBy] = useState(""), [aw, setAw] = useState(""), [st, setSt] = useState("");
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState("");
  const { busy, run } = usePurge((n) => { setPick(new Set()); setMsg(`Đã xoá: ${n.join(", ")}`); });
  const opts = (f: (r: PurgeRow) => string) => [...new Set(rows.map(f))].filter(Boolean).sort((a, b) => a.localeCompare(b, "vi"));
  const shown = useMemo(() => { const k = fold(q.trim()); return rows.filter((r) => (!k || fold(`${r.name} ${r.position} ${r.unit}`).includes(k)) && (!by || r.proposer === by) && (!aw || r.award === aw) && (!st || r.status === st)); }, [rows, q, by, aw, st]);
  const sel = shown.filter((r) => pick.has(r.key)); // chỉ xoá người đang thấy trên màn hình
  const all = shown.length > 0 && sel.length === shown.length;
  const T = (r: PurgeRow) => ({ ids: r.ids, sheet: r.sheet, name: r.name, hasKpi: r.hasKpi });
  const flip = (k: string, on: boolean) => setPick((p) => { const n = new Set(p); if (on) n.add(k); else n.delete(k); return n; });
  const Sel = ({ v, set, all: label, list, name }: { v: string; set: (x: string) => void; all: string; list: [string, string][]; name: string }) => (
    <select className="input !w-auto" value={v} onChange={(e) => set(e.target.value)} aria-label={name}><option value="">{label}</option>{list.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
  );
  return (
    <section className="crit-card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="input max-w-64" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, chức danh, cụm…" aria-label="Tìm" />
        {Sel({ v: by, set: setBy, all: "Mọi Cấp 1", name: "Cấp 1", list: opts((r) => r.proposer).map((x) => [x, x]) })}
        {Sel({ v: aw, set: setAw, all: "Mọi giải", name: "Giải", list: opts((r) => r.award).map((x) => [x, x]) })}
        {Sel({ v: st, set: setSt, all: "Mọi bước", name: "Bước", list: opts((r) => r.status).map((x) => [x, ST[x]?.[0] ?? x]) })}
        <button type="button" className="btn btn-danger ml-auto" disabled={busy || !sel.length} onClick={() => run(sel.map(T))}>{busy ? "Đang xoá…" : sel.length ? `Xoá ${sel.length} dòng đã chọn` : "Xoá dòng đã chọn"}</button>
      </div>
      {msg && <p role="status" className="text-sm font-semibold text-emerald-700">✓ {msg}</p>}
      <div className="tbl-wrap max-h-[65vh] overflow-auto"><table className="tbl text-sm" style={{ minWidth: "64rem" }}>
        <thead><tr><th className="w-10 text-center"><input type="checkbox" checked={all} onChange={(e) => setPick(e.target.checked ? new Set(shown.map((r) => r.key)) : new Set())} aria-label="Chọn tất cả dòng đang hiện" /></th><th>Cá nhân</th><th>Đơn vị</th><th>Cấp 1 đề xuất</th><th>Giải</th><th>Bước</th><th className="w-40 text-center">Thao tác</th></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key} className={pick.has(r.key) ? "bg-red-50" : ""}>
              <td className="text-center"><input type="checkbox" checked={pick.has(r.key)} onChange={(e) => flip(r.key, e.target.checked)} aria-label={`Chọn ${r.name}`} /></td>
              <td><b>{r.name}</b><div className="text-xs text-[var(--shell-muted)]">{r.position}{r.grade ? ` · ${r.grade}` : ""}</div>{r.short && <span className="nb-new">Chưa đủ 6 tháng</span>}</td>
              <td>{r.unit}</td><td>{r.proposer}</td><td>{r.award || "—"}</td>
              <td><span className={`badge ${ST[r.status]?.[1] ?? ""}`}>{ST[r.status]?.[0] ?? r.status}</span></td>
              <td className="text-center"><span className="inline-flex gap-1">{r.href && <Link href={r.href} className="btn btn-sm no-underline">Xem</Link>}<PurgeButton target={T(r)} /></span></td>
            </tr>
          ))}
          {!shown.length && <tr><td colSpan={7} className="py-4 text-center text-[var(--shell-muted)]">{rows.length ? "Không có người phù hợp bộ lọc." : "Chưa có đề xuất nào."}</td></tr>}
        </tbody>
      </table></div>
      <p className="text-xs text-[var(--shell-muted)]">{shown.length}/{rows.length} dòng · Mỗi lần xoá đều lưu nhật ký.</p>
    </section>
  );
}
