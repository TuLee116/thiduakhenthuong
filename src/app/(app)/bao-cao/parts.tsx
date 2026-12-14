import Link from "next/link";
import { EVAL_STATUS } from "@/lib/labels";

type Progress = { DRAFT: number; RETURNED: number; IN_REVIEW: number; PENDING_FINAL: number; FINALIZED: number; total: number };

/** Các bước theo thứ tự hiển thị trên thanh (đã chốt trước) — màu: ramp xanh theo tiến độ, chốt = xanh lá, trả lại = cảnh báo */
const STEPS = [
  ["FINALIZED", "Đã chốt", "var(--st-done)"],
  ["PENDING_FINAL", "Lãnh đạo", "var(--st-final)"],
  ["IN_REVIEW", "BKS", "var(--st-review)"],
  ["DRAFT", "Cấp 1", "var(--st-draft)"],
  ["RETURNED", "Trả lại", "var(--st-returned)"],
] as const;
const STEP_FULL: Record<string, string> = { FINALIZED: "Đã chốt", PENDING_FINAL: "Chờ Lãnh đạo (cấp 3)", IN_REVIEW: "Chờ BKS (cấp 2)", DRAFT: "Cấp 1 đang chấm", RETURNED: "Trả lại cấp 1" };

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/** Cộng tiến độ của nhiều loại phiếu */
export function sumProgress(list: (Progress | null | undefined)[]): Progress {
  const z: Progress = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 0, PENDING_FINAL: 0, FINALIZED: 0, total: 0 };
  for (const p of list) if (p) for (const k of Object.keys(z) as (keyof Progress)[]) z[k] += p[k];
  return z;
}

/** Thanh tiến độ xếp đoạn (mỗi đoạn có tooltip) */
export function StageBar({ p }: { p: Progress }) {
  return (
    <div className="seg" role="img" aria-label={STEPS.map(([k]) => `${STEP_FULL[k]} ${p[k]}`).join(", ")}>
      {STEPS.map(([k, , c]) => (p[k] ? <span key={k} title={`${STEP_FULL[k]}: ${p[k]}`} style={{ width: `${(p[k] / p.total) * 100}%`, background: c }} /> : null))}
    </div>
  );
}

/** Thẻ tiến độ 3 cấp của 1 loại phiếu: % đã chốt + thanh + số từng bước */
export function ProgressCard({ title, p, href, empty }: { title: string; p: Progress; href?: string; empty?: string }) {
  return (
    <section className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="!mb-0 leading-snug">{href && p.total ? <Link href={href} className="row-link">{title}</Link> : title}</h3>
        {p.total > 0 && <div className="shrink-0 whitespace-nowrap text-right leading-tight"><div className="text-lg font-bold tabular-nums">{pct(p.FINALIZED, p.total)}%</div><div className="text-[11px] text-[var(--shell-muted)]">{p.FINALIZED}/{p.total} đã chốt</div></div>}
      </div>
      {p.total ? (
        <>
          <StageBar p={p} />
          <ul className="stage-legend">
            {STEPS.filter(([k]) => p[k] > 0).map(([k, , c]) => <li key={k}><i className="dot" style={{ background: c }} />{STEP_FULL[k]}<b>{p[k]}</b></li>)}
          </ul>
        </>
      ) : <p className="text-sm text-[var(--shell-muted)]">{empty ?? "Chưa có phiếu."}</p>}
    </section>
  );
}

/** Màu xếp loại theo bậc (ramp 1 màu: bậc cao = đậm); bậc thấp nhất = cảnh báo; chưa xếp loại = xám */
const TIER: Record<string, number> = { "xuất sắc": 0, "tốt": 1, "khá": 2, "đạt": 3, "hoàn thành": 3, "trung bình": 4 };
const LOW = ["cần cải thiện", "không đạt", "yếu", "kém", "không hoàn thành"];
export function classColor(label: string | null | undefined) {
  const k = (label ?? "").trim().toLowerCase();
  if (!k || k.startsWith("chưa")) return "var(--cl-none)";
  if (LOW.includes(k)) return "var(--cl-low)";
  return k in TIER ? `var(--cl-${TIER[k]})` : "var(--cl-3)";
}
/** Màu chữ đặt trên đoạn màu xếp loại (đủ tương phản ở cả 2 chế độ) */
export function classInk(label: string | null | undefined) {
  const c = classColor(label);
  const m = c.match(/--cl-(\w+)/);
  return m ? `var(--cl-ink-${m[1]})` : "#fff";
}
const classOrder = (label: string) => {
  const k = label.trim().toLowerCase();
  return k in TIER ? TIER[k] : LOW.includes(k) ? 8 : k.startsWith("chưa") ? 9 : 7;
};

/** Phân bố xếp loại: thanh xếp đoạn + chú giải có số lượng và tỷ lệ */
export function ClassBar({ classes }: { classes: { label: string; n: number }[] }) {
  const list = [...classes].filter((c) => c.n > 0).sort((a, b) => classOrder(a.label) - classOrder(b.label));
  const total = list.reduce((s, c) => s + c.n, 0);
  if (!total) return null;
  return (
    <div className="space-y-1.5">
      <div className="seg" role="img" aria-label={list.map((c) => `${c.label} ${c.n}`).join(", ")}>
        {list.map((c) => <span key={c.label} title={`${c.label}: ${c.n} (${pct(c.n, total)}%)`} style={{ width: `${(c.n / total) * 100}%`, background: classColor(c.label) }} />)}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--shell-muted)]">
        {list.map((c) => <span key={c.label} className="inline-flex items-center gap-1.5"><i className="dot" style={{ background: classColor(c.label) }} />{c.label} <b className="tabular-nums text-[var(--shell-ink)]">{c.n}</b><span className="tabular-nums">({pct(c.n, total)}%)</span></span>)}
      </div>
    </div>
  );
}
/** Giữ tên cũ cho chỗ khác còn dùng */
export const ClassChips = ClassBar;

export function ClassLabel({ label }: { label: string | null | undefined }) {
  if (!label) return <span className="text-[var(--shell-muted)]">—</span>;
  return <span className="cls"><i className="dot" style={{ background: classColor(label) }} />{label}</span>;
}

/** Điểm kèm thanh nhỏ (thang 0–max) */
export function Score({ v, max = 100, d = 2, unit = "" }: { v: number | null | undefined; max?: number; d?: number; unit?: string }) {
  if (v === null || v === undefined) return <span className="text-[var(--shell-muted)]">—</span>;
  const w = Math.max(0, Math.min(100, (v / max) * 100));
  return <span className="meter"><span className="meter-track" aria-hidden><span style={{ width: `${w}%` }} /></span><b>{fmt(v, d)}{unit}</b></span>;
}

export function Rank({ n }: { n: number | null | undefined }) {
  if (!n) return <span className="text-[var(--shell-muted)]">—</span>;
  return <span className={`rank ${n <= 3 ? `rank--${n}` : ""}`}>{n}</span>;
}

/** Kết luận xét thi đua (KPI chức danh): nhãn ngắn + lý do */
export function Award({ a }: { a: { eligible: boolean; text: string; pending?: boolean } | null | undefined }) {
  if (!a) return <span className="text-[var(--shell-muted)]">—</span>;
  const [head, ...rest] = a.text.split(" – ");
  const why = rest.join(" – ");
  const cls = a.eligible ? "bg-emerald-100 text-emerald-800" : a.pending ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800";
  const label = a.eligible ? "Được xét" : a.pending ? "Chưa xét" : head.toLowerCase().startsWith("không") ? "Không xét" : head;
  return <span title={a.text}><span className={`badge ${cls}`}>{label}</span>{why && <span className="mt-0.5 block text-[11px] leading-tight text-[var(--shell-muted)]">{why}</span>}</span>;
}

export function StatusBadge({ s }: { s: keyof typeof EVAL_STATUS }) {
  return <span className={`badge ${EVAL_STATUS[s].cls}`}>{EVAL_STATUS[s].label}</span>;
}

export const fmt = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));

/** Ô số liệu tóm tắt */
export function StatTile({ label, value, sub, href, tone }: { label: string; value: string | number; sub?: React.ReactNode; href?: string; tone?: "warn" | "ok" }) {
  const body = (
    <div className="stat-tile">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone === "warn" ? "!text-amber-600" : tone === "ok" ? "!text-emerald-600" : ""}`}>{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
  return <section className="card !p-0">{href ? <Link href={href} className="block no-underline">{body}</Link> : body}</section>;
}

/** Chọn đợt (form GET) */
export function PeriodPicker({ periods, value, action }: { periods: { id: string; name: string; code: string }[]; value: string; action: string }) {
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <select name="periodId" defaultValue={value} className="input !w-auto max-w-[22rem]" aria-label="Chọn đợt xét">
        {periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className="btn btn-sm">Xem</button>
    </form>
  );
}
