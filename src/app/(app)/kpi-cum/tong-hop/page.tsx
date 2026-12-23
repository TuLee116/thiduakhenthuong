import { periodScope } from "@/lib/demo";
import Link from "next/link";
import { Denied } from "@/components/denied";
import { canExcel, requireActor } from "@/lib/auth";
import { canSeeOverview } from "@/server/services/access";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { Cols } from "@/components/cols";
import { ClassLabel, PeriodPicker, Rank, StatusBadge } from "../../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../../bao-cao/visual";
import { periodSummary, siteKpiHistory } from "@/server/services/site-kpi-sheets";
import { ClusterPicker } from "../cluster-picker";
import { canPickClusterSites, clusterSiteOptions } from "@/server/services/cluster-kpi-sites";
import { SumNote } from "@/components/page-intro";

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
  /** Xem toàn bộ: có ngưỡng / bình quân phạt các cụm và hạng (người chấm: không hiển thị) */
  const wide = s?.threshold !== null && s?.threshold !== undefined;
  const done = s ? s.rows.filter((r) => r.status === "FINALIZED").length : 0;
  const maxA = 100;
  const picker = canPickClusterSites(a) ? await clusterSiteOptions() : null;

  return (
    <div className="space-y-4" style={{ "--aw": accentOf(1) } as React.CSSProperties}>
      <Hero eyebrow="Bảng tổng hợp đầy đủ · Giải 1" title="KPI tập thể Cụm công trình"
        meta={<>{periods.find((p) => p.id === periodId) && <b>{periods.find((p) => p.id === periodId)!.name}</b>}{s && <span className={`badge ${s.official ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{s.official ? "Điểm chính thức" : "Tạm tính"}</span>}</>}
        actions={<>
          {periods.length > 1 && periodId && <PeriodPicker periods={periods.map((p) => ({ ...p, code: "" }))} value={periodId} action="/kpi-cum/tong-hop" />}
          {s && canExcel(a) && <a href={`/api/kpi-cum/tong-hop/export?periodId=${periodId}`} className="btn btn-sm no-underline">⬇ Xuất Excel</a>}
          {picker && <ClusterPicker sites={picker} />}
          <Link href="/kpi-cum" className="btn btn-sm no-underline">Danh sách phiếu</Link>
          <Link href="/kpi-cum/huong-dan" className="btn btn-sm no-underline">? Hướng dẫn chấm</Link>
        </>}
        kpis={s ? [
          { v: s.rows.length, l: "cụm công trình", sub: `${s.complete}/${s.rows.length} phiếu nhập đủ` },
          { v: f1(s.average), ring: s.average ?? 0, l: wide ? "Tổng điểm KPI bình quân (/100)" : "Điểm bạn chấm (bình quân)" },
          { v: `${s.rows.length ? Math.round((done / s.rows.length) * 100) : 0}%`, ring: s.rows.length ? (done / s.rows.length) * 100 : 0, l: `đã chốt ${done}/${s.rows.length}` },
          ...(wide ? [{ v: s.goodOrBetter, l: `${[...s.config.grading].sort((x, y) => y.min - x.min)[1]?.label ?? "Tốt"} trở lên`, sub: `${s.flagged} cụm có lỗi nghiêm trọng`, warn: false }] : []),
        ] : undefined} />
      {!s ? <div className="crit-card text-sm text-[var(--shell-muted)]">Chưa có đợt nào chấm KPI cụm.</div> : (
        <>
          <SumNote label="Cách tính tổng điểm, xếp loại">
            Tổng điểm = {s.config.v18?.tc1Points ? `điểm TC1 (tối đa ${s.config.weights.tc1})` : `TC1 × ${s.config.weights.tc1}%`} + TC2 × {s.config.weights.tc2}% + TC3 × {s.config.weights.tc3}%. {s.official ? "Mọi phiếu đã được BLĐ chốt." : `Còn ${s.rows.length - done} phiếu chưa chốt — số liệu lấy cột mới nhất của từng phiếu, mục 4.1 (TC2) tính theo bình quân các cụm hiện có.`}
          </SumNote>

          <section className="crit-card">
            <CardHead title={wide ? "Mục 1. Kết quả xếp loại và hạng xếp loại" : "Điểm cụm bạn chấm"} sub={wide ? "Điểm từng tiêu chí, điểm A, xếp loại, hạng" : "Theo số liệu bạn nhập (Cấp 1)"} />
            <div className="tbl-wrap">
              <table className="tbl tbl-fixed kpi-tbl" style={{ minWidth: wide ? "104rem" : "78rem" }}>
                <Cols w={["3.5rem", "17rem", "8.5rem", "6.5rem", "6.5rem", "6rem", "6rem", "6rem", "11rem", ...(wide ? ["9.5rem", "10rem", "7rem"] : []), "10.5rem"]} />
                <thead>
                  <tr><th>STT</th><th>Cụm công trình</th><th>Quy mô (K)</th><th className="text-right">KH (tỷ)</th><th className="text-right">TH (tỷ)</th>
                    <th className="text-right">TC1 (/{s.config.weights.tc1})</th><th className="text-right">TC2 (/{s.config.weights.tc2})</th><th className="text-right">TC3 (/{s.config.weights.tc3})</th>
                    <th className="w-56">Tổng điểm (/100)</th>{wide && <><th>Xếp loại</th><th>Lỗi nghiêm trọng<div className="font-normal normal-case">(BLĐ xem xét)</div></th><th className="text-right">Hạng xếp loại</th></>}<th>Phiếu</th></tr>
                </thead>
                <tbody>
                  {[...s.rows].sort((x, y) => (x.order ?? 1e9) - (y.order ?? 1e9)).map((r, k) => (
                    <tr key={r.id}>
                      <td>{k + 1}</td>
                      <td><Link href={`/kpi-cum/${r.id}`} className="row-link">{r.snapshot.name}</Link><div className="truncate text-xs text-[var(--shell-muted)]" title={r.snapshot.location}>{r.snapshot.code} · {r.snapshot.location}</div></td>
                      <td className="text-xs">{r.kLabel ? `${r.kLabel} · K ${(r.kApplied ?? 0).toLocaleString("vi-VN", { minimumFractionDigits: 2 })}` : "—"}</td>
                      <td className="text-right tabular-nums">{f2(r.plan)}</td><td className="text-right tabular-nums">{f2(r.actualSL)}</td>
                      <td className="text-right tabular-nums">{f1(r.h)}</td><td className="text-right tabular-nums">{f1(r.i)}</td><td className="text-right tabular-nums">{f1(r.j)}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="kpi-bar" aria-hidden><span style={{ width: `${Math.max(0, Math.min(100, ((r.a ?? 0) / maxA) * 100))}%` }} /></div>
                          <b className="w-10 text-right tabular-nums">{f1(r.a)}</b>
                        </div>
                      </td>
                      {wide && <><td><ClassLabel label={r.classification} /></td>
                      <td className={r.flag ? "text-sm font-semibold text-red-600" : "text-slate-400"}>{r.flag || "—"}</td>
                      <td className="text-right font-bold tabular-nums"><Rank n={r.overallRank} />{r.missingCount > 0 && <div className="text-[11px] font-normal text-amber-700">thiếu {r.missingCount} mục</div>}</td></>}
                      <td><StatusBadge s={r.status} /></td>
                    </tr>
                  ))}
                  <tr className="kpi-sum"><td></td><td colSpan={7}>BÌNH QUÂN CÁC CỤM</td><td className="text-right">{f1(s.average)}</td><td colSpan={wide ? 4 : 1}></td></tr>
                </tbody>
              </table>
            </div>
          </section>

          {wide && <section className="crit-card space-y-2">
            <CardHead title="Mục 2. So sánh tỷ lệ phạt / sản lượng giữa các cụm (TC2)" />
            {s.config.v18 ? <SumNote label="Cách tính Tiêu chí 02 (phạt)">Mục 2.4 = điểm theo mốc tỷ lệ phạt chưa khắc phục / SL hoàn thành (tối đa {s.config.tc2.max41}); mục 2.5 = điểm theo tỷ lệ đã khắc phục (tối đa {s.config.tc2.max42}); không gởi giải trình đúng hạn × {Math.round(s.config.v18.lateFactor * 100)}%. Cụm không bị phạt: Tiêu chí 02 = 100.</SumNote> :
            <SumNote label="Cách tính Tiêu chí 02 (phạt)">Điểm 4.1 = {s.config.tc2.max41} × (1 – tỷ lệ phạt ÷ ngưỡng), ngưỡng = {s.config.tc2.thresholdCoef} × bình quân các cụm{wide && <> = <b>{pct(s.threshold, 4)}</b> (bình quân {pct(s.avgPenaltyRate, 4)})</>}. Điểm 4.2 = {s.config.tc2.max42} × (1 – tỷ lệ chưa khắc phục được). Cụm không bị phạt: TC2 = 100.</SumNote>}
            <div className="tbl-wrap">
              <table className="tbl kpi-tbl" style={{ minWidth: "92rem" }}>
                <thead><tr><th>STT</th><th>Mã cụm</th><th className="text-right">{s.config.v18 ? "SL hoàn thành (tỷ)" : "SL hoàn thành lũy kế (tỷ)"}</th><th className="text-right">Tổng phạt ({s.config.v18?.penaltyUnit === "ty" ? "tỷ" : "triệu"})</th><th className="text-right">Chưa khắc phục ({s.config.v18?.penaltyUnit === "ty" ? "tỷ" : "triệu"})</th>
                  <th className="text-right">Tỷ lệ phạt / SL</th>{wide && <th className="text-right">So với BQ (lần)</th>}<th className="text-right">{s.config.v18 ? "Điểm 2.4" : "Điểm 4.1"}</th><th className="text-right">Tỷ lệ chưa KP</th><th className="text-right">{s.config.v18 ? "Điểm 2.5" : "Điểm 4.2"}</th><th className="text-right">TC2 (/100)</th>{wide && <th className="text-right">Hạng phạt</th>}</tr></thead>
                <tbody>
                  {s.rows.map((r, k) => (
                    <tr key={r.id}>
                      <td>{k + 1}</td><td className="whitespace-nowrap font-semibold">{r.snapshot.code}</td>
                      <td className="text-right tabular-nums">{f2(r.slCum)}</td><td className="text-right tabular-nums">{f2(r.penalty)}</td><td className="text-right tabular-nums">{f2(r.unresolved)}</td>
                      <td className="text-right tabular-nums">{pct(r.penaltyRate, 4)}</td>
                      {wide && <td className="text-right tabular-nums">{r.penaltyRate !== null && s.avgPenaltyRate ? (r.penaltyRate / s.avgPenaltyRate).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) : "—"}</td>}
                      <td className="text-right tabular-nums">{f2(r.m41)}</td><td className="text-right tabular-nums">{pct(r.unresolvedRate, 1)}</td><td className="text-right tabular-nums">{f2(r.m42)}</td>
                      <td className="text-right font-semibold tabular-nums">{f1(r.tc2)}</td>{wide && <td className="text-right tabular-nums">{r.penaltyRank ?? "—"}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>}

          {wide && <section className="crit-card space-y-2">
            <CardHead title="Mục 3. Diễn biến điểm A qua các đợt" />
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
          </section>}
        </>
      )}
    </div>
  );
}
