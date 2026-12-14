import Link from "next/link";
import { Cols } from "@/components/cols";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { canExcel, requireActor } from "@/lib/auth";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { ClassChips, fmt, PeriodPicker, ProgressCard, StatusBadge } from "./parts";

export const dynamic = "force-dynamic";
type SP = { periodId?: string; status?: string; q?: string };

/** Báo cáo chi tiết theo phạm vi xem: KPI cụm, KPI cá nhân theo chức danh (xếp hạng trong chức danh), phiếu tự luận văn phòng */
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const sp = await searchParams;
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  if (!pid) return <><h1>Báo cáo</h1><div className="card text-sm text-slate-500">Chưa có đợt xét nào đã mở.</div></>;
  const r = await guard(periodReport(a, pid));
  const q = (sp.q ?? "").trim().toLowerCase();
  const keep = (status: string, name: string) => (!sp.status || status === sp.status) && (!q || name.toLowerCase().includes(q));
  const site = r.site?.rows.filter((x) => keep(x.status, x.snapshot.name)).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999)) ?? [];
  const bch = r.bch?.rows.filter((x) => keep(x.status, x.snapshot.fullName)) ?? [];
  const titles = [...new Set(bch.map((x) => x.snapshot.title.no))].sort((x, y) => x - y);
  const essays = [...(r.essayUnit?.rows ?? []), ...(r.essayInd?.rows ?? [])].filter((x) => keep(x.status, x.snapshot.name));
  const scope = r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công chấm`] : []), ...(r.units?.sites ?? []).map((s) => `${s.code} – ${s.name}`), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="!mb-0">Báo cáo</h1>
          <p className="muted text-sm">{r.period.name} · <span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span> · Phạm vi: <b>{scope}</b></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {periods.length > 1 && <PeriodPicker periods={periods} value={pid} action="/bao-cao" />}
          {canExcel(a) && <a className="btn btn-primary no-underline" href={`/api/reports/export?periodId=${pid}`}>⬇ Xuất Excel</a>}
        </div>
      </div>

      <form action="/bao-cao" className="card flex flex-wrap items-end gap-2 text-sm">
        <input type="hidden" name="periodId" value={pid} />
        <label><span className="label">Trạng thái</span><select name="status" defaultValue={sp.status ?? ""} className="input"><option value="">Tất cả</option>{Object.entries(EVAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
        <label className="min-w-56 flex-1"><span className="label">Tìm tên / đơn vị</span><input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Họ tên, cụm, phòng ban…" /></label>
        <button className="btn btn-primary">Lọc</button>
        {(sp.status || sp.q) && <Link href={`/bao-cao?periodId=${pid}`} className="btn">Xoá lọc</Link>}
      </form>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {r.site && <ProgressCard title="KPI cụm" p={r.site.progress} />}
        {r.bch && <ProgressCard title="KPI cá nhân theo chức danh" p={r.bch.progress} />}
        {r.essayUnit && <ProgressCard title="Tập thể phòng ban" p={r.essayUnit.progress} />}
        {r.essayInd && <ProgressCard title="Cá nhân văn phòng" p={r.essayInd.progress} />}
      </div>

      {r.site && (
        <section id="kpi-cum" className="card scroll-mt-20 space-y-2">
          <div className="flex flex-wrap items-center gap-2"><h2 className="!mb-0">KPI tập thể cụm công trình ({site.length})</h2><Link href={`/kpi-cum/tong-hop?periodId=${pid}`} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp đầy đủ →</Link></div>
          <ClassChips classes={r.site.classes} />
          <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "48rem" }}>
            <Cols w={["7%", "30%", "18%", "10%", "13%", "14%", "8%"]} />
            <thead><tr><th>Hạng</th><th>Cụm</th><th>Khu vực</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>{site.map((x) => <tr key={x.id}><td className="font-bold">{x.a === null ? "—" : `#${x.overallRank}`}</td><td>{x.snapshot.code} – {x.snapshot.name}</td><td>{x.snapshot.location}</td><td className="text-right">{fmt(x.a, 1)}</td><td>{x.classification ?? "—"}</td><td><StatusBadge s={x.status} /></td><td><Link href={`/kpi-cum/${x.id}`} className="btn btn-sm">Mở</Link></td></tr>)}
              {!site.length && <tr><td colSpan={7} className="py-4 text-center text-slate-500">Không có phiếu phù hợp.</td></tr>}</tbody>
          </table></div>
        </section>
      )}

      {r.bch && (
        <section id="kpi-ca-nhan" className="card scroll-mt-20 space-y-2">
          <div className="flex flex-wrap items-center gap-2"><h2 className="!mb-0">KPI cá nhân theo chức danh ({bch.length})</h2><Link href={`/kpi-bch/tong-hop?periodId=${pid}`} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp đầy đủ →</Link></div>
          <ClassChips classes={r.bch.classes} />
          <p className="text-xs text-slate-500">Xếp hạng trong từng chức danh (cùng điểm A: KPI cụm → nhóm chính → ít ô BKS điều chỉnh). Kết quả chính thức = cấp 2 sau khi Lãnh đạo xác nhận.</p>
          {titles.map((no) => {
            const list = bch.filter((x) => x.snapshot.title.no === no).sort((x, y) => x.rank - y.rank);
            return (
              <div key={no} className="space-y-1">
                <div className="text-sm font-semibold">{String(no).padStart(2, "0")}. {list[0].snapshot.title.name} <span className="font-normal text-slate-500">({list.length})</span></div>
                <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "48rem" }}>
                  <Cols w={["7%", "20%", "13%", "10%", "13%", "15%", "14%", "8%"]} />
                  <thead><tr><th>Hạng</th><th>Họ tên</th><th>Cụm</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th>Xét thi đua</th><th>Trạng thái</th><th /></tr></thead>
                  <tbody>{list.map((x) => <tr key={x.id}><td className="font-bold">#{x.rank}</td><td>{x.snapshot.fullName}</td><td>{x.parts.length ? <span className="text-xs">{x.parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}{x.coverage < 99.9 ? " · thiếu phần" : ""}</span> : x.snapshot.site?.code ?? "—"}</td><td className="text-right">{fmt(x.a)}</td><td>{x.classification ?? "—"}</td><td className="text-xs">{x.award?.text ?? "—"}</td><td><StatusBadge s={x.status} /></td><td><Link href={`/kpi-bch/${x.id}`} className="btn btn-sm">Mở</Link></td></tr>)}</tbody>
                </table></div>
              </div>
            );
          })}
          {!bch.length && <p className="text-sm text-slate-500">Không có phiếu phù hợp.</p>}
        </section>
      )}

      {(r.essayInd || r.essayUnit) && (
        <section id="tu-luan" className="card scroll-mt-20 space-y-2">
          <h2 className="!mb-0">Văn phòng – phiếu tự luận ({essays.length})</h2>
          {[["BLOCK", "Tập thể phòng ban", r.essayUnit], ["USER", "Cá nhân văn phòng", r.essayInd]].map(([t, label, part]) => {
            const list = essays.filter((x) => x.subjectType === t);
            if (!part) return null;
            return (
              <div key={t as string} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{label as string} <span className="font-normal text-slate-500">({list.length})</span><ClassChips classes={(part as { classes: { label: string; n: number }[] }).classes} /></div>
                <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "48rem" }}>
                  <Cols w={t === "USER" ? ["7%", "25%", "15%", "10%", "8%", "13%", "14%", "8%"] : ["7%", "40%", "10%", "8%", "13%", "14%", "8%"]} />
                  <thead><tr><th>Hạng</th><th>{t === "BLOCK" ? "Phòng ban" : "Họ tên"}</th>{t === "USER" && <th>Khối/Ban</th>}<th className="text-right">Điểm</th><th className="text-right">%</th><th>Xếp loại</th><th>Trạng thái</th><th /></tr></thead>
                  <tbody>{list.map((x) => <tr key={x.id}><td className="font-bold">#{x.rank}</td><td>{x.snapshot.name}{x.snapshot.position && <div className="text-xs text-slate-500">{x.snapshot.position}</div>}{x.parts.length > 0 && <div className="text-xs text-indigo-700">Kiêm nhiệm: {x.parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}{x.coverage < 99.9 ? " — thiếu phiếu" : ""}</div>}</td>{t === "USER" && <td>{x.snapshot.block}</td>}<td className="text-right">{x.max && x.total !== null ? `${x.total}/${x.max}` : "—"}</td><td className="text-right">{fmt(x.percent, 1)}</td><td>{x.classification ?? "—"}</td><td><StatusBadge s={x.status} /></td><td><Link href={`/phieu-tu-luan/${x.id}`} className="btn btn-sm">Mở</Link></td></tr>)}
                    {!list.length && <tr><td colSpan={8} className="py-4 text-center text-slate-500">Không có phiếu phù hợp.</td></tr>}</tbody>
                </table></div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
