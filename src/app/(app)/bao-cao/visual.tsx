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

type Kpi = { v: string | number; l: React.ReactNode; sub?: React.ReactNode; ring?: number; warn?: boolean };
/** Dải đầu trang dùng chung (Kết quả đánh giá, Bảng tổng hợp đầy đủ): tiêu đề + đợt + thao tác bên trái, chỉ số bên phải; màu theo giải */
export function Hero({ eyebrow, title, meta, actions, kpis }: { eyebrow: string; title: string; meta?: React.ReactNode; actions?: React.ReactNode; kpis?: Kpi[] }) {
  return (
    <section className="ov-hero rv-hero">
      <div className="min-w-0 flex-1">
        <div className="ov-eyebrow">{eyebrow}</div>
        <h1 className="ov-title">{title}</h1>
        {meta && <div className="ov-meta">{meta}</div>}
        {actions && <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {!!kpis?.length && (
        <div className="ov-kpis">
          {kpis.map((k, i) => k.ring !== undefined ? (
            <div key={i} className="ov-kpi ov-kpi-ring"><Ring v={k.ring} size={70} stroke={7} color={i % 2 ? "#5eead4" : "#fff"} track="rgba(255,255,255,.18)"><b>{k.v}</b></Ring><span className="ov-kpi-l">{k.l}{k.sub && <><br /><small>{k.sub}</small></>}</span></div>
          ) : (
            <div key={i} className="ov-kpi"><span className={`ov-kpi-v ${k.warn ? "!text-amber-300" : ""}`}>{k.v}</span><span className="ov-kpi-l">{k.l}{k.sub && <><br /><small>{k.sub}</small></>}</span></div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Đầu khung: tiêu đề + mô tả + thao tác (bên phải) */
export function CardHead({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="crit-head !mb-2">
      <div className="min-w-0"><h2 className="crit-title">{title}</h2>{sub && <span className="crit-sub">{sub}</span>}</div>
      {children && <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
