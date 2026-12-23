import Link from "next/link";
import { Cols } from "@/components/cols";
import { Denied } from "@/components/denied";
import { canExcel, requireActor } from "@/lib/auth";
import { canSeeOverview } from "@/server/services/access";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { periodScope } from "@/lib/demo";
import { ClassLabel, PeriodPicker, Rank } from "../../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../../bao-cao/visual";
import { bchSummary } from "@/server/services/bch-kpi-sheets";
import { SumNote } from "@/components/page-intro";
import { fmtW } from "@/lib/weight-fmt";

export const dynamic = "force-dynamic";
const f2 = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

export default async function Page({ searchParams }: { searchParams: Promise<{ periodId?: string; title?: string }> }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) return <Denied>Bảng tổng hợp dành cho Ban Kiểm soát, Ban Lãnh đạo, HĐQT, người được cấp quyền xem báo cáo và đại diện đơn vị (chỉ thấy đơn vị mình).</Denied>;
  const periods = await prisma.period.findMany({ where: { bchKpiSheets: { some: {} }, ...periodScope(a) }, orderBy: { startDate: "desc" }, select: { id: true, name: true } });
  const sp = await searchParams;
  const periodId = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : periods[0]?.id;
  const s = periodId ? await guard(bchSummary(a, periodId)) : null;
  const titleFilter = sp.title ? Number(sp.title) : null;
  const groups = s ? s.titles.filter((t) => titleFilter === null || t === titleFilter).map((t) => ({ no: t, rows: s.rows.filter((r) => r.titleNo === t).sort((x, y) => x.rank - y.rank) })) : [];

  const per = periods.find((p) => p.id === periodId);
  const official = !!s && s.totals.finalized === s.totals.sheets;
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(3) } as React.CSSProperties}>
      <Hero eyebrow="Bảng tổng hợp đầy đủ · Giải 3" title="KPI cá nhân theo chức danh"
        meta={<>{per && <b>{per.name}</b>}{s && <span className={`badge ${official ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{official ? "Điểm chính thức" : "Tạm tính"}</span>}</>}
        actions={<>
          {periods.length > 1 && periodId && <PeriodPicker periods={periods.map((p) => ({ ...p, code: "" }))} value={periodId} action="/kpi-bch/tong-hop" />}
          {s && canExcel(a) && <a href={`/api/kpi-bch/tong-hop/export?periodId=${periodId}`} className="btn btn-sm no-underline">⬇ Xuất Excel</a>}
          <Link href="/kpi-bch" className="btn btn-sm no-underline">Danh sách phiếu</Link>
          <Link href="/huong-dan#cap-1" className="btn btn-sm no-underline">? Hướng dẫn</Link>
        </>}
        kpis={s ? [
          { v: s.totals.sheets, l: "phiếu cá nhân" },
          { v: f2(s.totals.average), ring: s.totals.average ?? 0, l: s.own ? "Điểm bạn chấm (bình quân)" : "Tổng điểm KPI bình quân (/100)" },
          { v: `${s.totals.sheets ? Math.round((s.totals.finalized / s.totals.sheets) * 100) : 0}%`, ring: s.totals.sheets ? (s.totals.finalized / s.totals.sheets) * 100 : 0, l: `BKS đã duyệt ${s.totals.finalized}/${s.totals.sheets}` },
          ...(s.own ? [] : [{ v: s.totals.eligible, l: "đủ điều kiện xét thi đua", sub: `Vi phạm ĐKKC ${s.totals.dkkc} · Lỗi KPI CT ${s.totals.lt}`, warn: s.totals.dkkc + s.totals.lt > 0 }]),
        ] : undefined} />
      {!s ? <div className="crit-card text-sm text-[var(--shell-muted)]">Chưa có đợt nào chấm KPI cá nhân theo chức danh.</div> : (
        <>
          <form className="crit-card flex flex-wrap items-center gap-2 text-sm" method="get">
            <input type="hidden" name="periodId" value={periodId} />
            <select name="title" defaultValue={sp.title ?? ""} className="input max-w-80">
              <option value="">Tất cả chức danh ({s.titles.length})</option>
              {s.titles.map((t) => { const r = s.rows.find((x) => x.titleNo === t)!; return <option key={t} value={t}>{t}. {r.snapshot.title.name}</option>; })}
            </select>
            <button className="btn btn-sm">Lọc</button>
          </form>
          {!s.own && <SumNote>Thứ tự trong từng chức danh: điểm A; bằng điểm thì xét lần lượt điểm A KPI cụm → điểm nhóm có trọng số lớn nhất → ít ô BKS điều chỉnh hơn → BLĐ quyết định. Phiếu chưa duyệt lấy cột mới nhất (tạm tính).</SumNote>}
          {groups.map((g) => (
            <section key={g.no} className="crit-card">
              <CardHead title={<>{String(g.no).padStart(2, "0")}. {g.rows[0].snapshot.title.name}</>} sub={`${g.rows.length} người`} />
              <div className="tbl-wrap"><table className="tbl tbl-fixed" style={{ minWidth: s.own ? "48rem" : "72rem" }}>
                <Cols w={s.own ? ["30%", "35%", "15%", "20%"] : ["6%", "17%", "17%", "7%", "10%", "9%", "11%", "11%", "6%", "6%"]} />
                {s.own ? <thead><tr><th>Họ và tên</th><th>Cụm công trình</th><th className="text-right">Điểm bạn chấm</th><th>Trạng thái</th></tr></thead> : <thead><tr><th className="text-right">Hạng</th><th>Họ và tên</th><th>Cụm công trình</th><th className="text-right">Tổng điểm</th><th>Xếp loại</th><th>ĐKKC</th><th>Xếp loại cụm</th><th>Xét thi đua</th><th className="text-right">Ô BKS sửa</th><th>Trạng thái</th></tr></thead>}
                <tbody>{g.rows.map((r) => (
                  <tr key={r.id}>
                    {!s.own && <td className="text-right tabular-nums font-semibold"><Rank n={r.a === null ? null : r.rank} />{r.tieNote && <div className="text-[11px] font-normal text-amber-700" title={r.tieNote}>bằng điểm</div>}</td>}
                    <td><Link href={`/kpi-bch/${r.id}`} className="font-medium">{r.snapshot.fullName}</Link>{r.missing > 0 && <div className="text-xs text-slate-500">còn {r.missing} ô trống</div>}</td>
                    <td className="text-sm">{r.parts.length ? <PartsCell parts={r.parts} coverage={r.coverage} /> : r.cluster ? `${r.cluster.code} · ${r.cluster.name}` : r.snapshot.site ? `${r.snapshot.site.code} · ${r.snapshot.site.name}` : "—"}</td>
                    <td className="text-right tabular-nums font-semibold">{f2(r.a)}</td>
                    {!s.own && <><td><ClassLabel label={r.classification} /></td>
                    <td className="text-xs">{r.cap < 100 ? <span className="badge bg-rose-100 text-rose-800">Vi phạm · ≤ {r.cap}</span> : r.dkkc.LT ? <span className="badge bg-rose-100 text-rose-800">Lỗi KPI CT</span> : "—"}</td>
                    <td className="text-xs">{r.cluster?.none ? "Không chấm KPI cụm" : r.cluster ? `${r.cluster.official ? r.cluster.classification ?? "—" : "Chưa chốt"} (${f2(r.cluster.a)})` : r.snapshot.site ? "Chưa có phiếu cụm" : "—"}</td>
                    <td className="text-xs">{r.award ? <span className={r.award.eligible ? "font-medium text-emerald-700 dark:text-emerald-400" : r.award.pending ? "text-amber-700" : "text-slate-500"}>{r.award.text}</span> : "—"}</td>
                    <td className="text-right tabular-nums">{r.changed}</td></>}
                    <td className="text-xs">{s.own ? (r.status === "DRAFT" || r.status === "RETURNED" ? "Đang chấm" : r.official ? "Đã duyệt" : "Đã gửi BKS") : r.official ? "BKS đã duyệt" : "Tạm tính"}</td>
                  </tr>
                ))}</tbody>
              </table></div>
              {g.rows.some((r) => r.tieNote) && <p className="text-xs text-amber-700">{[...new Set(g.rows.map((r) => r.tieNote).filter(Boolean))].join(" · ")}</p>}
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/** Kiêm nhiệm: từng phần (cụm · trọng số · điểm A) */
function PartsCell({ parts, coverage }: { parts: { id: string; assessor: string; site: { code: string } | null; weight: number; a: number | null }[]; coverage: number }) {
  return (
    <div className="text-xs">
      <div className="font-medium text-indigo-700">Kiêm nhiệm · {parts.length} người chấm</div>
      {parts.map((x) => <div key={x.id}>{x.assessor} ({x.site?.code ?? "—"}) · {fmtW(x.weight)} · A {f2(x.a)}</div>)}
      {coverage < 99.9 && <div className="text-amber-700">Còn {Math.round((100 - coverage) * 100) / 100}% chưa đề xuất</div>}
    </div>
  );
}
