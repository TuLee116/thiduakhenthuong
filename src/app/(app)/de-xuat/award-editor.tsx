"use client";
/**
 * Danh hiệu đề xuất khen thưởng — BKS / quản trị tự đặt toàn bộ danh sách: tên, tên ngắn, cần ghi rõ nội dung,
 * đang dùng / ẩn, thứ tự, thêm, xóa. Xóa danh hiệu đang có người được đề xuất → chọn danh hiệu để chuyển sang.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import type { AwardOpt } from "./awards";

type Tenure = "ALL" | "FULL" | "NEW";
type Rowv = { key: string; code: string; name: string; short: string; needsText: boolean; active: boolean; tenure: Tenure };
const toRows = (a: AwardOpt[]): Rowv[] => a.map((x) => ({ key: x.code, code: x.code, name: x.name, short: x.short === x.name ? "" : x.short, needsText: x.needsText, active: x.active, tenure: x.tenure ?? "ALL" }));
const TENURES: [Tenure, string][] = [["ALL", "Tất cả CBNV"], ["FULL", "Đủ 6 tháng"], ["NEW", "Chưa đủ 6 tháng"]];

export function AwardEditor({ awards, usage, defaultOpen }: { awards: AwardOpt[]; usage: Record<string, number>; defaultOpen?: boolean }) {
  const router = useRouter();
  const [base, setBase] = useState(awards);
  const [rows, setRows] = useState<Rowv[]>(() => toRows(awards));
  /** Danh hiệu đã bấm xóa (có mã) và nơi chuyển đề xuất sang */
  const [removed, setRemoved] = useState<{ code: string; name: string; to: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = JSON.stringify(rows) !== JSON.stringify(toRows(base)) || removed.length > 0;
  const touch = () => { setMsg(null); setErr(null); };
  const set = (i: number, p: Partial<Rowv>) => { touch(); setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x))); };
  const move = (i: number, d: -1 | 1) => { touch(); setRows((r) => { const n = [...r]; const j = i + d; if (j < 0 || j >= n.length) return r; [n[i], n[j]] = [n[j], n[i]]; return n; }); };
  const add = () => { touch(); setRows((r) => [...r, { key: `new-${Date.now()}`, code: "", name: "", short: "", needsText: false, active: true, tenure: "ALL" }]); };
  const del = (i: number) => {
    touch();
    const x = rows[i];
    if (x.code) setRemoved((rm) => [...rm, { code: x.code, name: x.name || x.code, to: "" }]);
    setRows((r) => r.filter((_, k) => k !== i));
  };
  const undo = (code: string) => {
    const orig = toRows(base).find((x) => x.code === code);
    setRemoved((rm) => rm.filter((x) => x.code !== code));
    if (orig) setRows((r) => [...r, orig]);
  };
  const reset = () => { touch(); setRows(toRows(base)); setRemoved([]); };
  // Đích chuyển: danh hiệu đã có mã (đã lưu), đang dùng
  const targets = rows.filter((x) => x.code && x.active);
  const needMove = removed.filter((x) => (usage[x.code] ?? 0) > 0);
  const bad = rows.some((x) => !x.name.trim()) || !rows.some((x) => x.active) || needMove.some((x) => !x.to);
  const save = async () => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const saved = await api<AwardOpt[]>("/api/khen-thuong/danh-hieu", { method: "PUT", body: {
        items: rows.map(({ code, name, short, needsText, active, tenure }) => ({ code, name, short, needsText, active, tenure })),
        moves: Object.fromEntries(needMove.map((x) => [x.code, x.to])),
      } });
      setBase(saved); setRows(toRows(saved)); setRemoved([]);
      setMsg(`Đã lưu ${saved.length} danh hiệu${needMove.length ? ` · đã chuyển ${needMove.reduce((t, x) => t + (usage[x.code] ?? 0), 0)} đề xuất` : ""}`);
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };

  return (
    <details className="crit-card lim-card aw-ed" open={defaultOpen}>
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0 flex-1">
          <h2 className="crit-title">Danh hiệu đề xuất khen thưởng</h2>
          <span className="crit-sub">Danh sách “Nội dung khen thưởng” Cấp 1 chọn trên BTH · đang dùng: {base.filter((a) => a.active).map((a) => a.short).join(" · ") || "chưa có"}</span>
        </div>
        <span className="text-xs font-semibold text-[var(--shell-muted)]">Bấm để sửa ▾</span>
      </summary>
      <div className="tbl-wrap mt-3"><table className="xl" style={{ minWidth: "66rem" }}>
        <thead><tr className="xl-h"><th className="xl-n">#</th><th className="text-left">Tên danh hiệu (hiện trên BTH, phiếu đề xuất)</th><th>Tên ngắn<span className="th-sub">thống kê, trần suất</span></th><th>Cần ghi rõ<span className="th-sub">nội dung</span></th><th>Đối tượng<span className="th-sub">thời gian làm việc</span></th><th>Đang dùng</th><th>Đã đề xuất</th><th>Thứ tự</th><th>Xóa</th></tr></thead>
        <tbody>{rows.map((x, i) => (
          <tr key={x.key} className={x.active ? "" : "aw-ed-off"}>
            <td className="xl-n">{i + 1}</td>
            <td><input className="input !py-1 text-sm" value={x.name} maxLength={150} placeholder="Ví dụ: Chiến sĩ thi đua cơ sở" onChange={(e) => set(i, { name: e.target.value })} aria-label="Tên danh hiệu" />
              {!x.code && <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">Mới — bấm “Lưu danh hiệu” để lưu</div>}</td>
            <td><input className="input !py-1 text-sm" value={x.short} maxLength={30} placeholder={x.name || "—"} onChange={(e) => set(i, { short: e.target.value })} aria-label="Tên ngắn" /></td>
            <td className="text-center"><input type="checkbox" checked={x.needsText} onChange={(e) => set(i, { needsText: e.target.checked })} aria-label="Cần ghi rõ nội dung" /></td>
            <td><select className="input !py-1 text-sm" value={x.tenure} onChange={(e) => set(i, { tenure: e.target.value as Tenure })} aria-label="Đối tượng theo thời gian làm việc">{TENURES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
            <td className="text-center"><label className="inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={x.active} onChange={(e) => set(i, { active: e.target.checked })} />{x.active ? "Dùng" : "Ẩn"}</label></td>
            <td className="text-center tabular-nums">{usage[x.code] ?? 0}</td>
            <td className="text-center whitespace-nowrap"><button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Lên">↑</button> <button type="button" className="btn btn-sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Xuống">↓</button></td>
            <td className="text-center"><button type="button" className="btn btn-sm" onClick={() => del(i)} title="Xóa danh hiệu" aria-label={`Xóa ${x.name}`}>✕</button></td>
          </tr>
        ))}
        {!rows.length && <tr><td className="xl-n" /><td colSpan={8} className="text-center text-sm text-[var(--shell-muted)]">Chưa có danh hiệu — bấm “+ Thêm danh hiệu”.</td></tr>}
        </tbody>
      </table></div>

      {removed.length > 0 && (
        <div className="aw-ed-rm">
          <b>Danh hiệu sẽ xóa khi Lưu</b>
          {removed.map((x) => {
            const cnt = usage[x.code] ?? 0;
            return (
              <div key={x.code} className="aw-ed-rm-row">
                <span className="line-through">{x.name}</span>
                {cnt > 0 ? (
                  <label className="inline-flex flex-wrap items-center gap-1.5">{cnt} người đang được đề xuất → chuyển sang
                    <select className="input !w-auto !py-1 text-sm" value={x.to} onChange={(e) => setRemoved((rm) => rm.map((y) => (y.code === x.code ? { ...y, to: e.target.value } : y)))}>
                      <option value="">— chọn danh hiệu —</option>
                      {targets.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                    </select>
                  </label>
                ) : <span className="text-[var(--shell-muted)]">chưa có ai được đề xuất</span>}
                <button type="button" className="btn btn-sm" onClick={() => undo(x.code)}>Hoàn tác</button>
              </div>
            );
          })}
        </div>
      )}

      <ul className="mt-2 list-disc pl-5 text-xs text-[var(--shell-muted)]">
        <li>Mọi danh hiệu đều đổi tên, ẩn, xóa được. Ẩn: Cấp 1 không chọn mới được; người đã được đề xuất danh hiệu đó vẫn giữ nguyên.</li>
        <li>Xóa danh hiệu đang có người được đề xuất: chọn danh hiệu để chuyển các đề xuất đó sang. Trần suất của danh hiệu bị xóa cũng bỏ theo.</li>
        <li>Đối tượng: <b>Đủ 6 tháng</b> = chỉ CBNV làm việc từ 6 tháng trở lên (tính đến cuối kỳ) được đề xuất · <b>Chưa đủ 6 tháng</b> = chỉ CBNV mới · <b>Tất cả CBNV</b> = cả hai. Thời gian làm việc theo file phân công chấm (sheet CBNV chưa đủ 6 tháng).</li>
        <li>Thứ tự ở đây là thứ tự trong ô chọn; khi Cấp 1 chọn người, hệ thống gán danh hiệu đầu tiên còn suất.</li>
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-sm" onClick={add}>+ Thêm danh hiệu</button>
        {msg && <span className="text-sm font-semibold text-emerald-700">✓ {msg}</span>}
        <span className="ml-auto" />
        {dirty && <button type="button" className="btn btn-sm" disabled={busy} onClick={reset}>Hủy thay đổi</button>}
        <button type="button" className="btn btn-primary btn-sm" disabled={busy || !dirty || bad} onClick={save}>{busy ? "Đang lưu…" : "Lưu danh hiệu"}</button>
      </div>
      {bad && dirty && <p className="mt-1 text-xs text-amber-700">{needMove.some((x) => !x.to) ? "Chọn danh hiệu để chuyển các đề xuất của danh hiệu bị xóa. " : ""}Tên danh hiệu không được trống; cần ít nhất 1 danh hiệu đang dùng.</p>}
      <ErrorBox error={err} />
    </details>
  );
}
