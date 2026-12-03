import Link from "next/link";
import type { EvalStatus } from "@prisma/client";
import { EVAL_STATUS, fmtDateTime, fmtNum } from "@/lib/labels";

export function StatusBadge({ s }: { s: EvalStatus }) {
  return <span className={`badge ${EVAL_STATUS[s].cls}`}>{EVAL_STATUS[s].label}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card text-center text-sm text-slate-500">{children}</div>;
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
            <th>Mã</th><th>Họ tên / Phòng ban</th><th className="hidden md:table-cell">Đơn vị</th><th className="hidden md:table-cell">Nơi làm</th><th>Trạng thái</th><th className="text-right">Tự chấm</th><th className="hidden md:table-cell">Gửi lúc</th><th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.evaluationId}>
              <td className="font-mono text-xs">{r.snapshot.code}</td>
              <td>{r.snapshot.fullName}<div className="text-xs text-slate-500 md:hidden">{r.snapshot.department}</div></td>
              <td className="hidden md:table-cell">{r.snapshot.department}</td>
              <td className="hidden md:table-cell">{r.snapshot.site ?? r.snapshot.location ?? "—"}</td>
              <td><StatusBadge s={r.status} /></td>
              <td className="text-right">{fmtNum(r.selfScore)}</td>
              <td className="hidden text-xs md:table-cell">{fmtDateTime(r.submittedAt)}</td>
              <td><Link className="btn btn-sm" href={`/ho-so/${r.evaluationId}`}>Mở</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="flex gap-1 border-b border-slate-200">
      {items.map((t) => (
        <Link key={t.key} href={t.href} className={`-mb-px border-b-2 px-3 py-1.5 text-sm no-underline ${t.key === active ? "border-brand-700 font-medium text-brand-800" : "border-transparent text-slate-600"}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}
