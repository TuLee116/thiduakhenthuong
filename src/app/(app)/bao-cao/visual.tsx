/** Thành phần hiển thị dùng chung của Tổng quan & Kết quả đánh giá (màu giải, vòng tỷ lệ, danh sách tiêu chí, khung) */
import Link from "next/link";
import { fmt } from "./parts";
import type { Crit } from "./sections";

/** Màu nhận diện từng giải (theo thứ tự giải, cố định) */
export const ACCENT = ["#2563eb", "#0d9488", "#7c3aed", "#d97706", "#db2777", "#0891b2", "#65a30d", "#4f46e5"];
export const accentOf = (no: number) => ACCENT[(no - 1) % ACCENT.length];

/**
 * Tên tiêu chí xuống dòng hợp lý: phần trong ngoặc sang dòng phụ (chữ nhỏ);
 * các ý ngăn bởi " – " / ", " không bị cắt giữa chừng, dấu ngăn ở cuối dòng
 */
export function CritLabel({ text }: { text: string }) {
  const m = text.match(/^(.*?)\s*(\([^()]*\))\s*$/);
  const main = m && m[1] ? m[1] : text, sub = m && m[1] ? m[2] : null;
  const parts = main.split(/(\s[–-]\s|,\s)/);
  return (
    <span className="cl">
      <span className="cl-main">{parts.map((p, i) => (i % 2 ? <span key={i}>{p.replace(/^\s/, "\u00a0")}</span> : <span key={i} className={parts.length > 1 && p.length <= 16 ? "cl-seg" : undefined}>{p}</span>))}</span>
      {sub && <span className="cl-sub">{sub}</span>}
    </span>
  );
}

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
              <span className="crit-label"><CritLabel text={c.label} /></span>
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

export type Kpi = { v: string | number; l: React.ReactNode; sub?: React.ReactNode; ring?: number; warn?: boolean; tone?: Tone; icon?: KpiIcon };
type Tone = "accent" | "teal" | "amber" | "green" | "red";
type KpiIcon = "people" | "clock" | "check" | "chart" | "award" | "alert";
const TONE: Record<Tone, string> = { accent: "var(--aw, #2563eb)", teal: "#0d9488", amber: "#d97706", green: "#059669", red: "#dc2626" };
const ICON: Record<KpiIcon, string> = {
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  check: "M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3",
  chart: "M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3",
  award: "M12 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 12.9 7 22l5-3 5 3-1.2-9.1",
  alert: "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01",
};
/** Đoán biểu tượng / màu theo nội dung chỉ số (không cần khai báo ở từng trang) */
function guess(k: Kpi, i: number): { tone: Tone; icon: KpiIcon } {
  const t = typeof k.l === "string" ? k.l.toLowerCase() : "";
  const icon: KpiIcon = k.icon ?? (k.warn ? "alert" : /chốt|duyệt|bước|xong/.test(t) ? "check" : /chờ|lượt/.test(t) ? "clock" : /bình quân|điểm|tỷ lệ/.test(t) ? "chart" : /thi đua|tốt|xuất sắc|đạt|lỗi|khống chế/.test(t) ? "award" : "people");
  const tone: Tone = k.tone ?? (k.warn ? "amber" : icon === "check" ? "green" : icon === "clock" ? "amber" : icon === "award" ? "teal" : i === 0 ? "accent" : icon === "chart" ? "accent" : "teal");
  return { tone, icon };
}

/** Hàng thẻ chỉ số (tách khỏi dải đầu trang): số to, biểu tượng / vòng tiến độ theo màu */
export function KpiRow({ kpis }: { kpis?: Kpi[] }) {
  if (!kpis?.length) return null;
  return (
    <div className="kpi-row">
      {kpis.map((k, i) => {
        const g = guess(k, i);
        const c = TONE[g.tone];
        return (
          <div key={i} className="kpi-card" style={{ "--k": c } as React.CSSProperties}>
            {k.ring !== undefined
              ? <Ring v={k.ring} size={62} stroke={7} color={c} track="var(--shell-line)"><b className="kpi-ring-v">{k.v}</b></Ring>
              : <span className="kpi-ic" aria-hidden><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[g.icon]} /></svg></span>}
            <div className="min-w-0">
              {k.ring === undefined && <div className="kpi-v">{k.v}</div>}
              <div className="kpi-l">{k.l}</div>
              {k.sub && <div className="kpi-s">{k.sub}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Dải đầu trang dùng chung (Kết quả đánh giá, Bảng tổng hợp, danh sách / phiếu): tiêu đề + đợt + thao tác; chỉ số tách thành hàng thẻ bên dưới; màu theo giải */
export function Hero({ eyebrow, title, meta, actions, kpis }: { eyebrow: string; title: string; meta?: React.ReactNode; actions?: React.ReactNode; kpis?: Kpi[] }) {
  void eyebrow; // bỏ dòng ghi chú nhỏ trên tiêu đề (vd "Chấm điểm · Giải 3") — giữ prop để không đổi các trang gọi
  return (
    <>
      <section className="ov-hero rv-hero">
        <div className="min-w-0 flex-1">
          <h1 className="ov-title">{title}</h1>
          {meta && <div className="ov-meta">{meta}</div>}
          {actions && <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </section>
      <KpiRow kpis={kpis} />
    </>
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
