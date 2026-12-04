import Link from "next/link";
import type { EvalStatus } from "@prisma/client";
import { EVAL_STATUS, fmtDateTime, fmtNum } from "@/lib/labels";

export function StatusBadge({ s }: { s: EvalStatus }) {
  return <span className={`badge ${EVAL_STATUS[s].cls}`}>{EVAL_STATUS[s].label}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card py-8 text-center text-sm text-slate-500">{children}</div>;
}

export type QueueRow = {
  evaluationId: string;
  level: number;
  status: EvalStatus;
  kind: "INDIVIDUAL" | "DEPARTMENT";
  period: string;
  snapshot: Record<string, string | null>;
  selfScore: string | null;
  submittedAt: Date | null;
};

export function QueueTable({ rows, empty }: { rows: QueueRow[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Họ tên / Phòng ban</th>
            <th className="hidden md:table-cell">Đơn vị</th>
            <th className="hidden md:table-cell">Nơi làm</th>
            <th>Trạng thái</th>
            <th className="text-right">Tự chấm</th>
            <th className="hidden md:table-cell">Gửi lúc</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.evaluationId}>
              <td>
                <div className="font-medium">{r.snapshot.fullName}</div>
                <div className="text-xs text-slate-500 md:hidden">{r.snapshot.department}</div>
              </td>
              <td className="hidden md:table-cell">{r.snapshot.department}</td>
              <td className="hidden md:table-cell">{r.snapshot.site ?? r.snapshot.location ?? "—"}</td>
              <td><StatusBadge s={r.status} /></td>
              <td className="text-right font-medium tabular-nums">{fmtNum(r.selfScore)}</td>
              <td className="hidden text-xs tabular-nums md:table-cell">{fmtDateTime(r.submittedAt)}</td>
              <td className="text-right"><Link className="btn btn-sm whitespace-nowrap" href={`/ho-so/${r.evaluationId}`}>Mở</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-[var(--shell-line)]" role="tablist">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          role="tab"
          aria-selected={t.key === active}
          className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2 text-sm no-underline transition-colors ${
            t.key === active
              ? "border-[var(--shell-primary)] font-semibold text-[var(--shell-active-ink)]"
              : "border-transparent text-[var(--shell-muted)] hover:text-[var(--shell-ink)]"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
