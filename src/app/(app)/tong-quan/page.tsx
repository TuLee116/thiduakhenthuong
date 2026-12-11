import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { myTasks } from "@/server/services/dashboard";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { ClassChips, fmt, PeriodPicker, ProgressCard } from "../bao-cao/parts";

export const dynamic = "force-dynamic";

/** Tổng quan: việc của tôi + tiến độ 3 cấp + phân loại + xếp hạng nổi bật (theo phạm vi xem) */
export default async function Home({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const [periods, tasks] = await Promise.all([reportPeriods(a), myTasks(a)]);
  const sp = await searchParams;
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  const r = pid ? await periodReport(a, pid) : null;
  const scope = r ? (r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công chấm`] : []), ...(r.units?.sites ?? []).map((s) => s.name), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ")) : "";
  const top = <T,>(rows: T[], n = 5) => rows.slice(0, n);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="!mb-0">Tổng quan</h1>
          {r && <p className="muted text-sm">{r.period.name} · <span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span> · Phạm vi: <b>{scope}</b></p>}
        </div>
        {periods.length > 1 && pid && <PeriodPicker periods={periods} value={pid} action="/tong-quan" />}
      </div>

      <section className="card space-y-2">
        <h2 className="!mb-0">Việc của tôi {tasks.items.length > 0 && <span className="badge ml-1 bg-amber-100 text-amber-800">{tasks.items.length}</span>}</h2>
        {tasks.items.length ? (
          <ul className="divide-y divide-[var(--shell-line)]">
            {tasks.items.slice(0, 12).map((t) => <li key={t.key} className="flex items-center justify-between gap-2 py-1.5 text-sm"><span><b>{t.title}</b> <span className="text-slate-500">· {t.sub}</span></span><Link href={t.href} className={`btn btn-sm no-underline ${t.tone === "warn" ? "btn-primary" : ""}`}>Mở</Link></li>)}
          </ul>
        ) : <p className="text-sm text-slate-500">Không có việc đang chờ bạn.</p>}
      </section>

      {!r ? <div className="card text-sm text-slate-500">Chưa có đợt xét nào đã mở.</div> : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {r.site && <ProgressCard title="KPI tập thể cụm công trình" p={r.site.progress} href={`/bao-cao?periodId=${r.period.id}#kpi-cum`} />}
            {r.bch && <ProgressCard title="KPI cá nhân theo chức danh" p={r.bch.progress} href={`/bao-cao?periodId=${r.period.id}#kpi-ca-nhan`} empty="Chưa có ai được đề xuất." />}
            {r.essayUnit && <ProgressCard title="Văn phòng – phiếu tập thể phòng ban" p={r.essayUnit.progress} href={`/bao-cao?periodId=${r.period.id}#tu-luan`} />}
            {r.essayInd && <ProgressCard title="Văn phòng – phiếu cá nhân" p={r.essayInd.progress} href={`/bao-cao?periodId=${r.period.id}#tu-luan`} empty="Chưa có ai được đề xuất." />}
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {r.site && r.site.rows.length > 0 && (
              <section className="card space-y-2">
                <h3 className="!mb-0">Xếp hạng KPI cụm</h3>
                <ClassChips classes={r.site.classes} />
                <table className="tbl text-sm"><tbody>{top([...r.site.rows].filter((x) => x.a !== null).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999))).map((x) => <tr key={x.id}><td className="w-10 font-bold">#{x.overallRank}</td><td>{x.snapshot.name}</td><td className="text-right">{fmt(x.a, 1)}</td><td>{x.classification ?? "—"}</td></tr>)}</tbody></table>
              </section>
            )}
            {r.bch && r.bch.rows.length > 0 && (
              <section className="card space-y-2">
                <h3 className="!mb-0">KPI cá nhân theo chức danh – điểm cao nhất</h3>
                <ClassChips classes={r.bch.classes} />
                <table className="tbl text-sm"><tbody>{top([...r.bch.rows].filter((x) => x.a !== null).sort((x, y) => (y.a ?? 0) - (x.a ?? 0))).map((x) => <tr key={x.id}><td>{x.snapshot.fullName}<div className="text-xs text-slate-500">{x.snapshot.title.name}</div></td><td className="text-right">{fmt(x.a)}</td><td>{x.classification ?? "—"}</td></tr>)}</tbody></table>
              </section>
            )}
            {r.essayUnit && r.essayUnit.rows.length > 0 && (
              <section className="card space-y-2">
                <h3 className="!mb-0">Xếp hạng phòng ban (tập thể)</h3>
                <ClassChips classes={r.essayUnit.classes} />
                <table className="tbl text-sm"><tbody>{top(r.essayUnit.rows).map((x) => <tr key={x.id}><td className="w-10 font-bold">#{x.rank}</td><td>{x.snapshot.name}</td><td className="text-right">{fmt(x.percent, 1)}%</td><td>{x.classification ?? "—"}</td></tr>)}</tbody></table>
              </section>
            )}
            {r.essayInd && r.essayInd.rows.length > 0 && (
              <section className="card space-y-2">
                <h3 className="!mb-0">Văn phòng – cá nhân điểm cao nhất</h3>
                <ClassChips classes={r.essayInd.classes} />
                <table className="tbl text-sm"><tbody>{top(r.essayInd.rows).map((x) => <tr key={x.id}><td className="w-10 font-bold">#{x.rank}</td><td>{x.snapshot.name}<div className="text-xs text-slate-500">{x.snapshot.block}</div></td><td className="text-right">{fmt(x.percent, 1)}%</td><td>{x.classification ?? "—"}</td></tr>)}</tbody></table>
              </section>
            )}
          </div>
          <div><Link href={`/bao-cao?periodId=${r.period.id}`} className="btn btn-primary no-underline">Báo cáo chi tiết & xuất Excel →</Link></div>
        </>
      )}
    </div>
  );
}
