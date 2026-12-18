"use client";
/** Danh hiệu đề xuất khen thưởng — BKS / quản trị sửa: tên, tên ngắn, cần ghi rõ nội dung, đang dùng / ẩn, thứ tự, thêm / xóa */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { uiConfirm } from "@/components/dialog";
import type { AwardOpt } from "./awards";

type Rowv = { key: string; code: string; name: string; short: string; needsText: boolean; active: boolean; base: boolean };
const toRows = (a: AwardOpt[]): Rowv[] => a.map((x) => ({ key: x.code, code: x.code, name: x.name, short: x.short === x.name ? "" : x.short, needsText: x.needsText, active: x.active, base: x.base }));

export function AwardEditor({ awards, usage }: { awards: AwardOpt[]; usage: Record<string, number> }) {
  const router = useRouter();
  const [rows, setRows] = useState<Rowv[]>(() => toRows(awards));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const init = JSON.stringify(toRows(awards));
  const dirty = JSON.stringify(rows) !== init;
  const set = (i: number, p: Partial<Rowv>) => { setMsg(null); setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x))); };
  const move = (i: number, d: -1 | 1) => setRows((r) => { const n = [...r]; const j = i + d; if (j < 0 || j >= n.length) return r; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const add = () => setRows((r) => [...r, { key: `new-${Date.now()}`, code: "", name: "", short: "", needsText: false, active: true, base: false }]);
  const del = async (i: number) => {
    const x = rows[i];
    if (x.code && !await uiConfirm(`Xóa danh hiệu “${x.name}”?`)) return;
    setRows((r) => r.filter((_, k) => k !== i));
  };
  const save = async () => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      await api("/api/khen-thuong/danh-hieu", { method: "PUT", body: rows.map(({ code, name, short, needsText, active }) => ({ code, name, short, needsText, active })) });
      setMsg("Đã lưu danh hiệu"); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const bad = rows.some((x) => !x.name.trim()) || !rows.some((x) => x.active);

  return (
    <details className="crit-card lim-card aw-ed">
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0 flex-1">
          <h2 className="crit-title">Danh hiệu đề xuất khen thưởng</h2>
          <span className="crit-sub">Danh sách “Nội dung khen thưởng” Cấp 1 chọn trên BTH · đang dùng: {awards.filter((a) => a.active).map((a) => a.short).join(" · ")}</span>
        </div>
        <span className="text-xs font-semibold text-[var(--shell-muted)]">Bấm để sửa ▾</span>
      </summary>
      <div className="tbl-wrap mt-3"><table className="xl" style={{ minWidth: "58rem" }}>
        <thead><tr className="xl-h"><th className="xl-n">#</th><th className="text-left">Tên danh hiệu (hiện trên BTH, phiếu đề xuất)</th><th>Tên ngắn<span className="th-sub">thống kê, trần suất</span></th><th>Cần ghi rõ<span className="th-sub">nội dung</span></th><th>Đang dùng</th><th>Đã đề xuất</th><th>Thứ tự</th><th /></tr></thead>
        <tbody>{rows.map((x, i) => (
          <tr key={x.key} className={x.active ? "" : "aw-ed-off"}>
            <td className="xl-n">{i + 1}</td>
            <td><input className="input !py-1 text-sm" value={x.name} maxLength={150} placeholder="Ví dụ: Chiến sĩ thi đua cơ sở" onChange={(e) => set(i, { name: e.target.value })} />
              <div className="mt-0.5 text-[11px] text-[var(--shell-muted)]">{x.base ? `Danh hiệu gốc (${x.code}) · có trần suất riêng do BKS đặt · không xóa, chỉ ẩn` : x.code ? `Mã ${x.code} · chỉ tính trần số người` : "Danh hiệu mới · chỉ tính trần số người"}</div></td>
            <td><input className="input !py-1 text-sm" value={x.short} maxLength={30} placeholder={x.name || "—"} onChange={(e) => set(i, { short: e.target.value })} /></td>
            <td className="text-center"><input type="checkbox" checked={x.needsText} onChange={(e) => set(i, { needsText: e.target.checked })} aria-label="Cần ghi rõ nội dung" /></td>
            <td className="text-center"><label className="inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={x.active} onChange={(e) => set(i, { active: e.target.checked })} />{x.active ? "Dùng" : "Ẩn"}</label></td>
            <td className="text-center tabular-nums">{usage[x.code] ?? 0}</td>
            <td className="text-center whitespace-nowrap"><button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Lên">↑</button> <button type="button" className="btn btn-sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Xuống">↓</button></td>
            <td className="text-center">{!x.base && !(usage[x.code] > 0) && <button type="button" className="btn btn-sm" onClick={() => del(i)} title="Xóa danh hiệu">✕</button>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <ul className="mt-2 list-disc pl-5 text-xs text-[var(--shell-muted)]">
        <li>Ẩn: Cấp 1 không chọn mới được; người đã được đề xuất danh hiệu đó vẫn giữ nguyên.</li>
        <li>Danh hiệu đã có người được đề xuất chỉ ẩn được, không xóa. Thứ tự ở đây là thứ tự trong ô chọn; danh hiệu đầu tiên còn suất được gán mặc định khi Cấp 1 chọn người.</li>
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-sm" onClick={add}>+ Thêm danh hiệu</button>
        <button type="button" className="btn btn-primary btn-sm ml-auto" disabled={busy || !dirty || bad} onClick={save}>{busy ? "Đang lưu…" : "Lưu danh hiệu"}</button>
        {dirty && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setRows(toRows(awards))}>Hủy thay đổi</button>}
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
      </div>
      {bad && dirty && <p className="mt-1 text-xs text-amber-700">Tên danh hiệu không được trống; cần ít nhất 1 danh hiệu đang dùng.</p>}
      <ErrorBox error={err} />
    </details>
  );
}
