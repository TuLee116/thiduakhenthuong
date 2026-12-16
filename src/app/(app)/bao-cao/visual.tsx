/** Thành phần hiển thị dùng chung của Tổng quan & Kết quả đánh giá (màu giải, vòng tỷ lệ, danh sách tiêu chí, khung) */
import Link from "next/link";
import { fmt } from "./parts";
import type { Crit } from "./sections";

/** Màu nhận diện từng giải (theo thứ tự giải, cố định) */
export const ACCENT = ["#2563eb", "#0d9488", "#7c3aed", "#d97706"];
export const accentOf = (no: number) => ACCENT[(no - 1) % ACCENT.length];

/** Khung nội dung: tiêu đề + mô tả + liên kết (màu theo --aw của trang) */
export function Panel({ title, sub, href, link = "Xem →", no, children }: { title: string; sub?: string; href?: string; link?: string; no?: number; children: React.ReactNode }) {
  return (
    <section className="crit-card">
      <header className="crit-head">
        {no !== undefined && <span className="aw-no">{no}</span>}
        <div className="min-w-0"><h3 className="crit-title">{title}</h3>{sub && <span className="crit-sub">{sub}</span>}</div>
        {href && <Link href={href} className="crit-link no-underline">{link}</Link>}
      </header>
      <div className="pt-2">{children}</div>
    </section>
  );
}

/** Vòng tròn tỷ lệ (0–100) */
export function Ring({ v, size, stroke, color, track, children }: { v: number; size: number; stroke: number; color: string; track: string; children: React.ReactNode }) {
  const rr = (size - stroke) / 2, c = 2 * Math.PI * rr, f = Math.max(0, Math.min(100, v)) / 100;
  return (
    <span className="pring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={rr} fill="none" stroke={track} strokeWidth={stroke} />
        {f > 0 && <circle cx={size / 2} cy={size / 2} r={rr} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <span className="pring-in">{children}</span>
    </span>
  );
}

/** Danh sách tiêu chí: mã · tên · điểm BQ/tối đa · thanh tỷ lệ đạt */
export function CritList({ cs }: { cs: Crit[] }) {
  if (!cs.length) return <p className="crit-none">Chưa có tiêu chí chấm theo điểm.</p>;
  const fixed = cs.every((c) => c.max !== null);
  const sumMax = fixed ? cs.reduce((t, c) => t + (c.max ?? 0), 0) : null;
  const sumScore = fixed && cs.every((c) => c.score !== null) ? cs.reduce((t, c) => t + (c.score ?? 0), 0) : null;
  return (
    <div>
      <ul className="crit-list">
        {cs.map((c) => (
          <li key={c.id} title={c.max === null && c.maxNote ? `Điểm tối đa khác nhau theo chức danh: ${c.maxNote}` : undefined}>
            <div className="crit-row">
              <span className="crit-code">{c.code}</span>
              <span className="crit-label">{c.label}</span>
              <span className="crit-score"><b>{fmt(c.score)}</b><small>/{c.max !== null ? fmt(c.max, 1) : c.maxNote ?? "—"}</small></span>
            </div>
            <div className="crit-bar-row">
              <span className="crit-bar">{c.rate !== null && <span style={{ width: `${Math.max(0, Math.min(100, c.rate))}%` }} />}</span>
              <span className="crit-rate">{c.rate !== null ? `${fmt(c.rate, 1)}%` : "Chưa có điểm"}</span>
            </div>
          </li>
        ))}
      </ul>
      {sumMax !== null && <div className="crit-total"><span>Tổng điểm bình quân</span><span><b>{fmt(sumScore)}</b><small>/{fmt(sumMax, 1)}</small></span></div>}
    </div>
  );
}
