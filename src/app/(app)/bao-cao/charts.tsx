/**
 * Biểu đồ Tổng quan (SVG/HTML thuần, render phía máy chủ, không thư viện ngoài).
 * Quy ước: vạch mảnh, đầu vạch bo 4px, khe 2px giữa các đoạn, nhãn chữ dùng màu chữ (không dùng màu dữ liệu),
 * rê chuột vào vạch/ô để xem số chính xác; luôn kèm chú giải + số liệu dạng chữ (không chỉ dựa vào màu).
 */
import { classColor, classInk, fmt, pct, StageBar } from "./parts";

type Progress = { DRAFT: number; RETURNED: number; IN_REVIEW: number; PENDING_FINAL: number; FINALIZED: number; total: number };

/** Tiến độ 3 cấp — mỗi loại phiếu 1 hàng: nhãn · thanh xếp đoạn · % đã chốt */
export function ProgressRows({ rows }: { rows: { label: string; p: Progress }[] }) {
  const legend = [["Đã chốt", "var(--st-done)"], ["Chờ Lãnh đạo", "var(--st-final)"], ["Chờ BKS", "var(--st-review)"], ["Cấp 1 đang chấm", "var(--st-draft)"], ["Trả lại", "var(--st-returned)"]];
  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} className="chart-row">
            <span className="chart-label">{r.label}</span>
            {r.p.total ? <StageBar p={r.p} /> : <span className="text-xs text-[var(--shell-muted)]">Chưa có phiếu</span>}
            <span className="chart-val">{r.p.total ? <><b>{pct(r.p.FINALIZED, r.p.total)}%</b> <small>{r.p.FINALIZED}/{r.p.total}</small></> : "—"}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--shell-muted)]">{legend.map(([l, c]) => <span key={l} className="inline-flex items-center gap-1.5"><i className="dot" style={{ background: c }} />{l}</span>)}</div>
    </div>
  );
}

/** Biểu đồ thanh ngang: mỗi đối tượng 1 thanh, tô theo xếp loại, nhãn giá trị ở đầu thanh */
export function HBarChart({ rows, max = 100, unit = "", d = 1 }: { rows: { id: string; label: string; sub?: string; v: number | null; cls: string | null }[]; max?: number; unit?: string; d?: number }) {
  const ticks = [0, 25, 50, 75, 100].map((t) => (t / 100) * max);
  return (
    <div className="hbar">
      <div className="hbar-grid" aria-hidden>{ticks.map((t) => <span key={t} style={{ left: `${(t / max) * 100}%` }}><em>{fmt(t, 0)}</em></span>)}</div>
      {rows.map((r) => (
        <div key={r.id} className="chart-row" title={`${r.label}${r.sub ? ` · ${r.sub}` : ""}: ${fmt(r.v, d)}${unit} · ${r.cls ?? "chưa xếp loại"}`}>
          <span className="chart-label">{r.label}</span>
          <span className="hbar-track">{r.v !== null && <span className="hbar-fill" style={{ width: `${Math.max(0, Math.min(100, (r.v / max) * 100))}%`, background: classColor(r.cls) }} />}</span>
          <span className="chart-val"><b>{fmt(r.v, d)}{r.v !== null ? unit : ""}</b></span>
        </div>
      ))}
    </div>
  );
}

/** Phân bố xếp loại theo loại phiếu — thanh 100% xếp đoạn, cùng bảng màu bậc xếp loại */
export function ClassMatrix({ rows }: { rows: { label: string; short?: string; classes: { label: string; n: number }[] }[] }) {
  const ORDER = ["xuất sắc", "tốt", "khá", "đạt", "hoàn thành", "trung bình"];
  const rank = (l: string) => { const k = l.toLowerCase(); const i = ORDER.indexOf(k); return i >= 0 ? i : k.startsWith("chưa") ? 99 : 50; };
  const labels = [...new Set(rows.flatMap((r) => r.classes.filter((c) => c.n).map((c) => c.label)))].sort((a, b) => rank(a) - rank(b));
  const shown = rows.filter((r) => r.classes.some((c) => c.n));
  if (!shown.length) return <p className="text-sm text-[var(--shell-muted)]">Chưa có kết quả xếp loại.</p>;
  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {shown.map((r) => {
          const list = [...r.classes].filter((c) => c.n).sort((a, b) => rank(a.label) - rank(b.label));
          const total = list.reduce((s, c) => s + c.n, 0);
          const top = list[0];
          return (
            <div key={r.label} className="chart-row">
              <span className="chart-label">{r.label}</span>
              <div className="seg seg--tall" role="img" aria-label={list.map((c) => `${c.label} ${c.n}`).join(", ")}>
                {list.map((c) => <span key={c.label} title={`${r.label} · ${c.label}: ${c.n} (${pct(c.n, total)}%)`} style={{ width: `${(c.n / total) * 100}%`, background: classColor(c.label), color: classInk(c.label) }}>{pct(c.n, total) >= 14 ? `${pct(c.n, total)}%` : ""}</span>)}
              </div>
              <span className="chart-val"><b>{total}</b> <small>phiếu</small></span>
              <span className="sr-only">{top.label} nhiều nhất</span>
            </div>
          );
        })}
      </div>
      <div className="tbl-wrap"><table className="tbl cls-matrix text-[13px]">
        <thead><tr><th>Xếp loại</th>{shown.map((r) => <th key={r.label} className="text-right" title={r.label}>{r.short ?? r.label}</th>)}<th className="text-right">Tổng</th></tr></thead>
        <tbody>{labels.map((l) => {
          const ns = shown.map((r) => r.classes.find((c) => c.label === l)?.n ?? 0);
          return <tr key={l}><td className="whitespace-nowrap"><span className="inline-flex items-center gap-1.5 font-semibold"><i className="dot" style={{ background: classColor(l) }} />{l}</span></td>
            {ns.map((n, k) => <td key={k} className={`text-right tabular-nums ${n ? "" : "text-[var(--shell-muted)]"}`}>{n || "–"}</td>)}
            <td className="text-right tabular-nums font-semibold">{ns.reduce((a, b) => a + b, 0)}</td></tr>;
        })}</tbody>
      </table></div>
    </div>
  );
}

/** Biểu đồ cột phân bố điểm (histogram) — cột mảnh, nhãn số lượng trên đỉnh cột */
export function Histogram({ values, bins = [[0, 60], [60, 70], [70, 80], [80, 90], [90, 100.0001]] }: { values: number[]; bins?: number[][] }) {
  const counts = bins.map(([lo, hi]) => values.filter((v) => v >= lo && v < hi).length);
  const max = Math.max(1, ...counts);
  const label = (lo: number, hi: number) => (lo === 0 ? `< ${hi}` : hi > 100 ? `${lo}–100` : `${lo}–${hi}`);
  if (!values.length) return <p className="text-sm text-[var(--shell-muted)]">Chưa có điểm.</p>;
  const avg = values.reduce((s, v) => s + v, 0) / values.length;
  return (
    <div className="space-y-2">
      <div className="histo" role="img" aria-label={bins.map(([lo, hi], i) => `${label(lo, hi)}: ${counts[i]}`).join(", ")}>
        {bins.map(([lo, hi], i) => (
          <div key={lo} className="histo-col" title={`Điểm ${label(lo, hi)}: ${counts[i]} người (${pct(counts[i], values.length)}%)`}>
            <span className="histo-n">{counts[i] || ""}</span>
            <span className="histo-bar" style={{ height: `${Math.round((counts[i] / max) * 130)}px` }} />
            <span className="histo-x">{label(lo, hi)}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-[var(--shell-muted)]">{values.length} người có điểm · trung bình <b className="text-[var(--shell-ink)]">{fmt(avg, 1)}</b> · cao nhất <b className="text-[var(--shell-ink)]">{fmt(Math.max(...values), 1)}</b> · thấp nhất <b className="text-[var(--shell-ink)]">{fmt(Math.min(...values), 1)}</b></p>
    </div>
  );
}
