import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { periodScope } from "@/lib/demo";
import { EVAL_STATUS } from "@/lib/labels";
import { BLOCK_GROUPS } from "@/server/kpi/block-kpi";
import { blockSummary } from "@/server/services/block-kpi-sheets";

export const dynamic = "force-dynamic";
const f = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`);

/** Bảng tổng hợp KPI 7 Khối của đợt: kết quả xét thi đua, xếp hạng + tỷ lệ đạt theo nhóm (cột chính thức mới nhất) */
export default async function Page({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const a = await guard(requireActor());
  const sp = await searchParams;
  const periods = await prisma.period.findMany({ where: { blockKpiSheets: { some: {} }, ...periodScope(a) }, orderBy: { startDate: "desc" }, select: { id: true, name: true } });
  const pid = sp.periodId ?? periods[0]?.id;
  if (!pid) return <div className="card text-sm">Chưa có đợt nào chấm KPI Khối.</div>;
  const s = await guard(blockSummary(a, pid));
  const groups = Object.entries(BLOCK_GROUPS);
  return (
    <div className="space-y-4">
      <div className="text-sm"><Link href="/kpi-khoi" className="no-underline">← Danh sách phiếu KPI Khối</Link></div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="!mb-0">Tổng hợp KPI Khối / Phòng / Ban</h1>
        <form className="ml-auto flex items-center gap-2"><select name="periodId" defaultValue={pid} className="input !w-auto" aria-label="Đợt xét">{periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="btn">Xem</button></form>
      </div>
      <p className="muted text-sm">Điểm lấy theo cột mới nhất ({s.labels?.lead ?? "Ban lãnh đạo"} là chính thức khi đã chốt). Được xét thi đua từ {s.threshold ?? "—"} điểm{s.hasDkkc ? `; vi phạm điều kiện khống chế: ${s.labels?.dkkc ?? "—"}` : ""}. Xếp hạng: bằng điểm cùng hạng; phiếu chưa nhập đủ (“Chưa đánh giá”) không xếp hạng.</p>
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="badge bg-slate-100 text-slate-700">{s.totals.finalized}/{s.totals.sheets} phiếu đã chốt</span>
        <span className="badge bg-emerald-100 text-emerald-800">{s.labels?.pass ?? "Được xét"}: {s.totals.eligible} Khối</span>
        {s.hasDkkc && <span className="badge bg-red-100 text-red-700">Vi phạm khống chế: {s.totals.dkkc}</span>}
        <span className="badge bg-slate-100 text-slate-700">Bình quân: {f(s.totals.average, 1)}</span>
      </div>

      <section className="card space-y-2">
        <h2 className="!mb-0">Mục 1. Kết quả xét thi đua và xếp hạng</h2>
        <div className="tbl-wrap">
          <table className="tbl tbl-fixed text-sm" style={{ minWidth: "68rem" }}>
            <Cols w={["6%", "20%", "7%", "7%", "7%", "8%", "8%", "9%", "14%", "14%"]} />
            <thead><tr><th>Hạng</th><th>Khối</th>{(s.parts ?? []).map((p) => <th key={p.no} className="text-right">TC {p.no} (/{p.weight})</th>)}<th className="text-right">Trọng số N/A</th><th className="text-right">Tổng điểm</th><th>Khống chế</th><th>Kết quả xét thi đua</th><th>Trạng thái</th></tr></thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.id}>
                  <td className="font-bold">{r.rank ? `#${r.rank}` : "—"}</td>
                  <td><Link href={`/kpi-khoi/${r.id}`}>{r.snapshot.name}</Link><div className="text-xs text-slate-500">{r.snapshot.code}</div></td>
                  {(s.parts ?? []).map((p) => <td key={p.no} className="text-right tabular-nums">{f(r.parts?.[p.no])}</td>)}
                  <td className="text-right">{r.naWeight ?? "—"}</td>
                  <td className="text-right font-bold tabular-nums">{f(r.total, 1)}</td>
                  <td className={r.violations.length ? "font-semibold text-red-700" : ""}>{r.total === null || !s.hasDkkc ? "—" : r.violations.length ? `Có (${r.violations.join(", ")})` : "Không"}</td>
                  <td className={r.eligible ? "text-emerald-700" : r.pending ? "text-amber-700" : "text-red-700"}>{r.result ?? "—"}</td>
                  <td><span className={`badge ${EVAL_STATUS[r.status].cls}`}>{EVAL_STATUS[r.status].label}</span></td>
                </tr>
              ))}
              {!s.rows.length && <tr><td colSpan={10} className="py-4 text-center text-slate-500">Không có phiếu phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="!mb-0">Mục 2. Tỷ lệ đạt theo nhóm (điểm đạt ÷ trọng số được chấm)</h2>
        <div className="tbl-wrap">
          <table className="tbl tbl-fixed text-sm" style={{ minWidth: "52rem" }}>
            <Cols w={["24%", ...groups.map(() => "10%"), "16%"]} />
            <thead><tr><th>Khối</th>{groups.map(([k, v]) => <th key={k} className="text-right">{v}</th>)}<th>Nhóm thấp nhất</th></tr></thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.snapshot.name}</td>
                  {groups.map(([k]) => <td key={k} className={`text-right tabular-nums ${r.lowest === k ? "font-semibold text-red-700" : ""}`}>{pct(r.groups?.[k])}</td>)}
                  <td>{r.lowest ? BLOCK_GROUPS[r.lowest as keyof typeof BLOCK_GROUPS] : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
