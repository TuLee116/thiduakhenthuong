import { BLOCK_KPI_ENABLED } from "@/config/features";
import { Denied } from "@/components/denied";
import { viewAdmin } from "@/lib/auth";
import { fillBlockKpiSheets } from "@/server/services/block-kpi";
import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { periodScope } from "@/lib/demo";
import { PeriodPicker, Rank, StatusBadge } from "../../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../../bao-cao/visual";
import { BLOCK_GROUPS } from "@/server/kpi/block-kpi";
import { blockSummary } from "@/server/services/block-kpi-sheets";
import { SumNote } from "@/components/page-intro";

export const dynamic = "force-dynamic";
const f = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`);

/** Bảng tổng hợp KPI 7 Khối của đợt: kết quả xét thi đua, xếp hạng + tỷ lệ đạt theo nhóm (cột chính thức mới nhất) */
export default async function Page({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const a = await guard(requireActor());
  if (!BLOCK_KPI_ENABLED) return <Denied title="Tạm ẩn năm 2026">KPI tập thể Khối / Phòng / Ban (Tiêu chí 01–03) tạm không áp dụng năm 2026. Giải Tập thể Khối Phòng/Ban xét theo số phiếu bình chọn Xuất sắc / Tốt của cán bộ Ban điều hành — xem ở Kết quả đánh giá.</Denied>;
  // Quản trị đợt mở trang: tự thêm phiếu cho Khối có đại diện & khớp mã nhưng chưa có phiếu (vd Ban Kiểm soát có đại diện sau khi mở đợt)
  if (viewAdmin(a)) await fillBlockKpiSheets(a.id);
  const sp = await searchParams;
  const periods = await prisma.period.findMany({ where: { blockKpiSheets: { some: {} }, ...periodScope(a) }, orderBy: { startDate: "desc" }, select: { id: true, name: true } });
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : periods[0]?.id;
  if (!pid) return <div className="crit-card text-sm">Chưa có đợt nào chấm KPI Khối.</div>;
  const s = await guard(blockSummary(a, pid));
  const groups = Object.entries(BLOCK_GROUPS);
  const per = periods.find((p) => p.id === pid);
  const official = s.totals.sheets > 0 && s.totals.finalized === s.totals.sheets;
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(2) } as React.CSSProperties}>
      <Hero eyebrow="Bảng tổng hợp đầy đủ · Giải 2" title="KPI tập thể Khối / Phòng / Ban"
        meta={<>{per && <b>{per.name}</b>}<span className={`badge ${official ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{official ? "Điểm chính thức" : "Tạm tính"}</span></>}
        actions={<>
          {periods.length > 1 && <PeriodPicker periods={periods.map((p) => ({ ...p, code: "" }))} value={pid} action="/kpi-khoi/tong-hop" />}
          <Link href="/kpi-khoi" className="btn btn-sm no-underline">Danh sách phiếu</Link>
        </>}
        kpis={[
          { v: s.rows.length, l: "khối / phòng ban" },
          { v: f(s.totals.average, 1), ring: s.totals.average ?? 0, l: "Tổng điểm bình quân" },
          { v: `${s.totals.sheets ? Math.round((s.totals.finalized / s.totals.sheets) * 100) : 0}%`, ring: s.totals.sheets ? (s.totals.finalized / s.totals.sheets) * 100 : 0, l: `đã chốt ${s.totals.finalized}/${s.totals.sheets}` },
          { v: s.totals.eligible, l: (s.labels?.pass ?? "Được xét thi đua").toLowerCase(), sub: s.hasDkkc ? `Vi phạm khống chế: ${s.totals.dkkc}` : s.threshold ? `ngưỡng ${s.threshold} điểm` : undefined },
        ]} />
      <SumNote>Điểm lấy theo cột mới nhất ({s.labels?.lead ?? "Ban lãnh đạo"} là chính thức khi đã chốt). Được xét thi đua từ {s.threshold ?? "—"} điểm{s.hasDkkc ? `; vi phạm điều kiện khống chế: ${s.labels?.dkkc ?? "—"}` : ""}. Xếp hạng: bằng điểm cùng hạng; phiếu chưa nhập đủ (“Chưa đánh giá”) không xếp hạng.</SumNote>

      <section className="crit-card">
        <CardHead title="Mục 1. Kết quả xét thi đua và xếp hạng" sub="Điểm từng tiêu chí, tổng điểm, kết quả" />
        <div className="tbl-wrap">
          <table className="tbl tbl-fixed text-sm" style={{ minWidth: "68rem" }}>
            <Cols w={["6%", "20%", "7%", "7%", "7%", "8%", "8%", "9%", "14%", "14%"]} />
            <thead><tr><th>Hạng</th><th>Khối</th>{(s.parts ?? []).map((p) => <th key={p.no} className={`text-right tc-h tc-h${Math.min(p.no, 3)}`}>TC {p.no} (/{p.weight})</th>)}<th className="text-right tc-h tc-h0">Tổng điểm</th><th>Khống chế</th><th>Kết quả xét thi đua</th><th>Trạng thái</th></tr></thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.id}>
                  <td><Rank n={r.rank || null} /></td>
                  <td><Link href={`/kpi-khoi/${r.id}`}>{r.snapshot.name}</Link><div className="text-xs text-slate-500">{r.snapshot.code}</div></td>
                  {(s.parts ?? []).map((p) => <td key={p.no} className={`text-right tabular-nums tc-d${Math.min(p.no, 3)}`}>{f(r.parts?.[p.no])}</td>)}
                  <td className="text-right font-bold tabular-nums">{f(r.total, 1)}</td>
                  <td className={r.violations.length ? "font-semibold text-red-700" : ""}>{r.total === null || !s.hasDkkc ? "—" : r.violations.length ? `Có (${r.violations.join(", ")})` : "Không"}</td>
                  <td className={r.eligible ? "text-emerald-700" : r.pending ? "text-amber-700" : "text-red-700"}>{r.result ?? "—"}</td>
                  <td><StatusBadge s={r.status} /></td>
                </tr>
              ))}
              {!s.rows.length && <tr><td colSpan={9} className="py-4 text-center text-slate-500">Không có phiếu phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="crit-card">
        <CardHead title="Mục 2. Tỷ lệ đạt theo nhóm" sub="điểm đạt ÷ trọng số được chấm · đỏ = nhóm thấp nhất của Khối" />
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
