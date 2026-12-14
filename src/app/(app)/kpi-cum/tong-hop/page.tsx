import { periodScope } from "@/lib/demo";
import Link from "next/link";
import { Denied } from "@/components/denied";
import { canExcel, requireActor } from "@/lib/auth";
import { canSeeOverview } from "@/server/services/access";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { EVAL_STATUS } from "@/lib/labels";
import { periodSummary, siteKpiHistory } from "@/server/services/site-kpi-sheets";

export const dynamic = "force-dynamic";

const f1 = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const f2 = (v: number | "NA" | null | undefined) => (v === null || v === undefined ? "—" : v === "NA" ? "N/A" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
const pct = (v: number | "NA" | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v === "NA" ? "N/A" : `${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: d })}%`);

export default async function Page({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) return <Denied>Bảng tổng hợp dành cho Ban Kiểm soát, Ban Lãnh đạo, HĐQT, người được cấp quyền xem báo cáo và đại diện đơn vị (chỉ thấy đơn vị mình).</Denied>;
  const periods = await prisma.period.findMany({ where: { siteKpiSheets: { some: {} }, ...periodScope(a) }, orderBy: { startDate: "desc" }, select: { id: true, name: true } });
  const { periodId: q } = await searchParams;
  const periodId = q && periods.some((p) => p.id === q) ? q : periods[0]?.id;
  const s = periodId ? await guard(periodSummary(a, periodId)) : null;
  const h = s ? await siteKpiHistory(a) : null;
  const done = s ? s.rows.filter((r) => r.status === "FINALIZED").length : 0;
  const maxA = 100;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><Link href="/kpi-cum" className="no-underline">← Danh sách phiếu KPI cụm</Link><Link href="/kpi-cum/huong-dan" className="no-underline">? Hướng dẫn chấm</Link></div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="!mb-0">Bảng tổng hợp KPI tập thể Cụm công trình</h1>
        {s && <span className={`badge ${s.official ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{s.official ? "Điểm chính thức" : "Tạm tính"}</span>}
      </div>
      {periods.length > 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          {periods.map((p) => <Link key={p.id} href={`/kpi-cum/tong-hop?periodId=${p.id}`} className={`btn btn-sm no-underline ${p.id === periodId ? "btn-primary" : ""}`}>{p.name}</Link>)}
        </div>
      )}
      {!s ? <div className="card text-sm text-slate-600">Chưa có đợt nào chấm KPI cụm.</div> : (
        <>
          <p className="muted text-sm">
            Điểm A = TC1 × {s.config.weights.tc1}% + TC2 × {s.config.weights.tc2}% + TC3 × {s.config.weights.tc3}%. {s.official ? "Mọi phiếu đã được BLĐ chốt." : `Còn ${s.rows.length - done} phiếu chưa chốt — số liệu lấy cột mới nhất của từng phiếu, mục 4.1 (TC2) tính theo bình quân các cụm hiện có.`}
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {([
              ["Số cụm", `${s.rows.length}`, `${done} phiếu đã chốt`],
              ["Bình quân điểm A", f1(s.average), "/100"],
              [`${[...s.config.grading].sort((x, y) => y.min - x.min)[1]?.label ?? "Tốt"} trở lên`, `${s.goodOrBetter}`, "cụm"],
              ["Có lỗi nghiêm trọng", `${s.flagged}`, "cụm — BLĐ xem xét"],
              ["Phiếu đã nhập đủ", `${s.complete}/${s.rows.length}`, "ô để trống tính 0 điểm"],
            ] as const).map(([t, v, sub]) => (
              <div key={t} className="card !p-4"><div className="text-xs text-slate-500">{t}</div><div className="text-2xl font-bold tabular-nums">{v}</div><div className="text-xs text-slate-500">{sub}</div></div>
            ))}
          </div>

          <section className="card space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="!mb-0">Mục 1. Kết quả xếp loại và hạng xếp loại</h2>
              {canExcel(a) && <a href={`/api/kpi-cum/tong-hop/export?periodId=${periodId}`} className="btn btn-sm ml-auto no-underline">⬇ Xuất Excel</a>}
            </div>
            <div className="tbl-wrap">
              <table className="tbl kpi-tbl">
                <thead>
                  <tr><th>STT</th><th>Cụm công trình</th><th>Quy mô (K)</th><th className="text-right">KH (tỷ)</th><th className="text-right">TH (tỷ)</th>
                    <th className="text-right">TC1 (/{s.config.weights.tc1})</th><th className="text-right">TC2 (/{s.config.weights.tc2})</th><th className="text-right">TC3 (/{s.config.weights.tc3})</th>
                    <th className="w-56">Điểm A (/100)</th><th>Xếp loại</th><th>Lỗi nghiêm trọng<div className="font-normal normal-case">(BLĐ xem xét)</div></th><th className="text-right">Hạng xếp loại</th><th>Phiếu</th></tr>
                </thead>
                <tbody>
                  {[...s.rows].sort((x, y) => (x.order ?? 1e9) - (y.order ?? 1e9)).map((r, k) => (
                    <tr key={r.id}>
                      <td>{k + 1}</td>
                      <td><Link href={`/kpi-cum/${r.id}`} className="font-medium">{r.snapshot.code} · {r.snapshot.name}</Link><div className="text-xs text-slate-500">{r.snapshot.location}</div></td>
                      <td className="text-xs">{r.kLabel ? `${r.kLabel} · K ${(r.kApplied ?? 0).toLocaleString("vi-VN", { minimumFractionDigits: 2 })}` : "—"}</td>
                      <td className="text-right tabular-nums">{f2(r.plan)}</td><td className="text-right tabular-nums">{f2(r.actualSL)}</td>
                      <td className="text-right tabular-nums">{f1(r.h)}</td><td className="text-right tabular-nums">{f1(r.i)}</td><td className="text-right tabular-nums">{f1(r.j)}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="kpi-bar" aria-hidden><span style={{ width: `${Math.max(0, Math.min(100, ((r.a ?? 0) / maxA) * 100))}%` }} /></div>
                          <b className="w-10 text-right tabular-nums">{f1(r.a)}</b>
                        </div>
                      </td>
                      <td>{r.classification ?? "—"}</td>
                      <td className={r.flag ? "text-sm font-semibold text-red-600" : "text-slate-400"}>{r.flag || "—"}</td>
                      <td className="text-right font-bold tabular-nums">{r.overallRank ?? "—"}{r.missingCount > 0 && <div className="text-[11px] font-normal text-amber-700">thiếu {r.missingCount} mục</div>}</td>
                      <td><span className={`badge ${EVAL_STATUS[r.status].cls}`}>{EVAL_STATUS[r.status].label}</span></td>
                    </tr>
                  ))}
                  <tr className="kpi-sum"><td></td><td colSpan={7}>BÌNH QUÂN CÁC CỤM</td><td className="text-right">{f1(s.average)}</td><td colSpan={4}></td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="card space-y-2">
            <h2 className="!mb-0">Mục 2. So sánh tỷ lệ phạt / sản lượng giữa các cụm (TC2)</h2>
            <p className="muted text-sm">Điểm 4.1 = {s.config.tc2.max41} × (1 – tỷ lệ phạt ÷ ngưỡng), ngưỡng = {s.config.tc2.thresholdCoef} × bình quân các cụm = <b>{pct(s.threshold, 4)}</b> (bình quân {pct(s.avgPenaltyRate, 4)}). Điểm 4.2 = {s.config.tc2.max42} × (1 – tỷ lệ chưa khắc phục được). Cụm không bị phạt: TC2 = 100.</p>
            <div className="tbl-wrap">
              <table className="tbl kpi-tbl">
                <thead><tr><th>STT</th><th>Mã cụm</th><th className="text-right">SL hoàn thành lũy kế (tỷ)</th><th className="text-right">Tổng phạt (triệu)</th><th className="text-right">Chưa khắc phục (triệu)</th>
                  <th className="text-right">Tỷ lệ phạt / SL</th><th className="text-right">So với BQ (lần)</th><th className="text-right">Điểm 4.1</th><th className="text-right">Tỷ lệ chưa KP</th><th className="text-right">Điểm 4.2</th><th className="text-right">TC2 (/100)</th><th className="text-right">Hạng phạt</th></tr></thead>
                <tbody>
                  {s.rows.map((r, k) => (
                    <tr key={r.id}>
                      <td>{k + 1}</td><td>{r.snapshot.code}</td>
                      <td className="text-right tabular-nums">{f2(r.slCum)}</td><td className="text-right tabular-nums">{f2(r.penalty)}</td><td className="text-right tabular-nums">{f2(r.unresolved)}</td>
                      <td className="text-right tabular-nums">{pct(r.penaltyRate, 4)}</td>
                      <td className="text-right tabular-nums">{r.penaltyRate !== null && s.avgPenaltyRate ? (r.penaltyRate / s.avgPenaltyRate).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) : "—"}</td>
                      <td className="text-right tabular-nums">{f2(r.m41)}</td><td className="text-right tabular-nums">{pct(r.unresolvedRate, 1)}</td><td className="text-right tabular-nums">{f2(r.m42)}</td>
                      <td className="text-right font-semibold tabular-nums">{f1(r.tc2)}</td><td className="text-right tabular-nums">{r.penaltyRank ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card space-y-2">
            <h2 className="!mb-0">Mục 3. Diễn biến điểm A qua các đợt</h2>
            {!h || h.periods.length < 2 ? (
              <p className="muted text-sm">Cần ít nhất 2 đợt có chấm KPI cụm để so sánh. Hiện có {h?.periods.length ?? 0} đợt.</p>
            ) : (
              <>
                <p className="muted text-xs">{h.periods.length} đợt gần nhất, mới → cũ. Chữ nghiêng = tạm tính (phiếu chưa chốt). Chênh lệch so với đợt liền trước.</p>
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead><tr><th>Cụm công trình</th>{h.periods.map((p) => <th key={p.id} className="text-right">{p.name}</th>)}<th className="text-right">Chênh lệch</th></tr></thead>
                    <tbody>{h.rows.map((r) => (
                      <tr key={r.siteId}>
                        <td><div className="font-medium">{r.code} · {r.name}</div><div className="text-xs text-slate-500">{r.location}</div></td>
                        {r.cells.map((c, i) => (
                          <td key={i} className={`text-right tabular-nums ${c && !c.official ? "italic text-slate-500" : ""}`}>
                            {c ? <><div className="font-semibold">{f1(c.a)}</div><div className="text-xs text-slate-500">{c.classification ?? "—"}</div></> : <span className="text-slate-400">—</span>}
                          </td>
                        ))}
                        <td className={`text-right font-semibold tabular-nums ${r.delta === null ? "text-slate-400" : r.delta > 0 ? "text-emerald-700" : r.delta < 0 ? "text-red-600" : ""}`}>
                          {r.delta === null ? "—" : `${r.delta > 0 ? "▲ +" : r.delta < 0 ? "▼ " : ""}${f1(r.delta)}`}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
