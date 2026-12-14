import Link from "next/link";
import { Cols } from "@/components/cols";
import { Denied } from "@/components/denied";
import { canExcel, requireActor } from "@/lib/auth";
import { canSeeOverview } from "@/server/services/access";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { periodScope } from "@/lib/demo";
import { bchSummary } from "@/server/services/bch-kpi-sheets";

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><Link href="/kpi-bch" className="no-underline">← Danh sách phiếu KPI chức danh</Link><Link href="/huong-dan#cap-1" className="no-underline">? Hướng dẫn</Link></div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="!mb-0">Tổng hợp KPI cá nhân theo chức danh</h1>
        {s && <span className={`badge ${s.totals.finalized === s.totals.sheets ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{s.totals.finalized === s.totals.sheets ? "Điểm chính thức" : "Tạm tính"}</span>}
      </div>
      {periods.length > 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          {periods.map((p) => <Link key={p.id} href={`/kpi-bch/tong-hop?periodId=${p.id}`} className={`btn btn-sm no-underline ${p.id === periodId ? "btn-primary" : ""}`}>{p.name}</Link>)}
        </div>
      )}
      {!s ? <div className="card text-sm text-slate-600">Chưa có đợt nào chấm KPI cá nhân theo chức danh.</div> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {([
              ["Số phiếu", `${s.totals.sheets}`, `${s.totals.finalized} phiếu BKS đã duyệt`],
              ["Bình quân điểm A", f2(s.totals.average), "/100"],
              ["Đủ điều kiện xét thi đua", `${s.totals.eligible}`, "người"],
              ["Vi phạm ĐKKC", `${s.totals.dkkc}`, "người — bị giới hạn điểm"],
              ["Lỗi KPI công trình", `${s.totals.lt}`, "người — không xét"],
            ] as const).map(([t, v, sub]) => (
              <div key={t} className="card !p-4"><div className="text-xs text-slate-500">{t}</div><div className="text-2xl font-bold tabular-nums">{v}</div><div className="text-xs text-slate-500">{sub}</div></div>
            ))}
          </div>
          <form className="flex flex-wrap items-center gap-2 text-sm" method="get">
            <input type="hidden" name="periodId" value={periodId} />
            <select name="title" defaultValue={sp.title ?? ""} className="input max-w-80">
              <option value="">Tất cả chức danh ({s.titles.length})</option>
              {s.titles.map((t) => { const r = s.rows.find((x) => x.titleNo === t)!; return <option key={t} value={t}>{t}. {r.snapshot.title.name}</option>; })}
            </select>
            <button className="btn btn-sm">Lọc</button>
            {canExcel(a) && <a href={`/api/kpi-bch/tong-hop/export?periodId=${periodId}`} className="btn btn-sm ml-auto no-underline">⬇ Xuất Excel</a>}
          </form>
          <p className="muted text-xs">Thứ tự trong từng chức danh: điểm A; bằng điểm thì xét lần lượt điểm A KPI cụm → điểm nhóm có trọng số lớn nhất → ít ô BKS điều chỉnh hơn → BLĐ quyết định. Phiếu chưa duyệt lấy cột mới nhất (tạm tính).</p>
          {groups.map((g) => (
            <section key={g.no} className="card space-y-2">
              <h2 className="!mb-0">{g.no}. {g.rows[0].snapshot.title.name} <span className="muted text-sm font-normal">· {g.rows.length} người</span></h2>
              <div className="tbl-wrap"><table className="tbl tbl-fixed" style={{ minWidth: "60rem" }}>
                <Cols w={["6%", "17%", "17%", "7%", "10%", "9%", "11%", "11%", "6%", "6%"]} />
                <thead><tr><th className="text-right">Hạng</th><th>Họ và tên</th><th>Cụm công trình</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th>ĐKKC</th><th>Xếp loại cụm</th><th>Xét thi đua</th><th className="text-right">Ô BKS sửa</th><th>Trạng thái</th></tr></thead>
                <tbody>{g.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="text-right tabular-nums font-semibold">{r.rank}{r.tieNote && <div className="text-[11px] font-normal text-amber-700" title={r.tieNote}>bằng điểm</div>}</td>
                    <td><Link href={`/kpi-bch/${r.id}`} className="font-medium">{r.snapshot.fullName}</Link><div className="text-xs text-slate-500">{r.snapshot.code}{r.missing > 0 && ` · còn ${r.missing} ô trống`}</div></td>
                    <td className="text-sm">{r.parts.length ? <PartsCell parts={r.parts} coverage={r.coverage} /> : r.cluster ? `${r.cluster.code} · ${r.cluster.name}` : r.snapshot.site ? `${r.snapshot.site.code} · ${r.snapshot.site.name}` : "—"}</td>
                    <td className="text-right tabular-nums font-semibold">{f2(r.a)}</td>
                    <td>{r.classification ?? "—"}</td>
                    <td className="text-xs">{r.cap < 100 ? <span className="badge bg-rose-100 text-rose-800">Vi phạm · ≤ {r.cap}</span> : r.dkkc.LT ? <span className="badge bg-rose-100 text-rose-800">Lỗi KPI CT</span> : "—"}</td>
                    <td className="text-xs">{r.cluster ? `${r.cluster.official ? r.cluster.classification ?? "—" : "Chưa chốt"} (${f2(r.cluster.a)})` : r.snapshot.site ? "Chưa có phiếu cụm" : "—"}</td>
                    <td className="text-xs">{r.award ? <span className={r.award.eligible ? "font-medium text-emerald-700 dark:text-emerald-400" : r.award.pending ? "text-amber-700" : "text-slate-500"}>{r.award.text}</span> : "—"}</td>
                    <td className="text-right tabular-nums">{r.changed}</td>
                    <td className="text-xs">{r.official ? "BKS đã duyệt" : "Tạm tính"}</td>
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
      {parts.map((x) => <div key={x.id}>{x.assessor} ({x.site?.code ?? "—"}) · {x.weight}% · A {f2(x.a)}</div>)}
      {coverage < 99.9 && <div className="text-amber-700">Còn {Math.round((100 - coverage) * 100) / 100}% chưa đề xuất</div>}
    </div>
  );
}
