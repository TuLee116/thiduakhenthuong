import Link from "next/link";
import { EVAL_STATUS } from "@/lib/labels";

type Progress = { DRAFT: number; RETURNED: number; IN_REVIEW: number; PENDING_FINAL: number; FINALIZED: number; total: number };
const STEPS = [
  ["DRAFT", "Cấp 1 đang chấm", "bg-slate-400"], ["RETURNED", "Trả lại cấp 1", "bg-amber-500"], ["IN_REVIEW", "Chờ BKS (cấp 2)", "bg-blue-500"],
  ["PENDING_FINAL", "Chờ Lãnh đạo (cấp 3)", "bg-violet-500"], ["FINALIZED", "Đã chốt", "bg-emerald-500"],
] as const;

/** Tiến độ theo cấp: thanh xếp chồng + số đếm từng bước */
export function ProgressCard({ title, p, href, empty }: { title: string; p: Progress; href?: string; empty?: string }) {
  return (
    <section className="card space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="!mb-0">{title}</h3>
        <span className="text-sm text-slate-500">{p.total ? `${p.FINALIZED}/${p.total} đã chốt` : ""}</span>
      </div>
      {p.total ? (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`${title}: ${p.FINALIZED}/${p.total} đã chốt`}>
            {STEPS.map(([k, , c]) => (p[k] ? <div key={k} className={c} style={{ width: `${(p[k] / p.total) * 100}%` }} /> : null))}
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs sm:grid-cols-3">
            {STEPS.map(([k, l, c]) => <li key={k} className="flex items-center gap-1.5"><span className={`inline-block h-2 w-2 rounded-full ${c}`} />{l}: <b>{p[k]}</b></li>)}
          </ul>
        </>
      ) : <p className="text-sm text-slate-500">{empty ?? "Chưa có phiếu."}</p>}
      {href && p.total > 0 && <Link href={href} className="text-sm">Xem chi tiết →</Link>}
    </section>
  );
}

/** Phân loại kết quả (số lượng từng xếp loại) */
export function ClassChips({ classes }: { classes: { label: string; n: number }[] }) {
  if (!classes.length) return null;
  return <div className="flex flex-wrap gap-1.5 text-xs">{classes.map((c) => <span key={c.label} className="badge bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100">{c.label}: <b className="ml-1">{c.n}</b></span>)}</div>;
}

export function StatusBadge({ s }: { s: keyof typeof EVAL_STATUS }) {
  return <span className={`badge ${EVAL_STATUS[s].cls}`}>{EVAL_STATUS[s].label}</span>;
}

export const fmt = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));

/** Chọn đợt (form GET) */
export function PeriodPicker({ periods, value, action }: { periods: { id: string; name: string; code: string }[]; value: string; action: string }) {
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <select name="periodId" defaultValue={value} className="input !w-auto">
        {periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
      </select>
      <button className="btn btn-sm">Xem</button>
    </form>
  );
}
