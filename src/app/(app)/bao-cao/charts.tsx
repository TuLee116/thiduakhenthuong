/**
 * Biểu đồ Tổng quan (SVG/HTML thuần, render phía máy chủ, không thư viện ngoài).
 * Quy ước: vạch mảnh, đầu vạch bo 4px, khe 2px giữa các đoạn, nhãn chữ dùng màu chữ (không dùng màu dữ liệu),
 * rê chuột vào vạch/ô để xem số chính xác; luôn kèm chú giải + số liệu dạng chữ (không chỉ dựa vào màu).
 */
import { classColor, fmt, pct } from "./parts";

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
