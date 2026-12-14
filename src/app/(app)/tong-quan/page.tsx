import Link from "next/link";
import { redirect } from "next/navigation";
import { Cols } from "@/components/cols";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { myTasks } from "@/server/services/dashboard";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { ClassLabel, PeriodPicker, Rank, Score, StatTile, pct, sumProgress } from "../bao-cao/parts";
import { ClassMatrix, HBarChart, Histogram, ProgressRows } from "../bao-cao/charts";

export const dynamic = "force-dynamic";

/** Bảng xếp hạng rút gọn (Top 5) — cùng khung cột cho mọi thẻ */
function TopCard({ title, href, rows }: {
  title: string; href: string;
  rows: { id: string; rank: number | null; name: string; sub?: string | null; score: number | null; unit?: string; d?: number; cls: string | null }[];
}) {
  return (
    <section className="card flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2"><h3 className="!mb-0">{title}</h3><Link href={href} className="text-xs font-semibold no-underline">Xem tất cả →</Link></div>
      <table className="tbl tbl-fixed text-sm">
        <Cols w={["3rem", null, "8.5rem", "7.5rem"]} />
        <thead><tr><th>#</th><th>Tên</th><th className="text-right">Điểm</th><th>Xếp loại</th></tr></thead>
        <tbody>
          {rows.map((x) => <tr key={x.id}><td><Rank n={x.rank} /></td><td><div className="font-medium leading-snug">{x.name}</div>{x.sub && <div className="text-xs leading-snug text-[var(--shell-muted)]">{x.sub}</div>}</td><td><Score v={x.score} d={x.d ?? 1} unit={x.unit} /></td><td><ClassLabel label={x.cls} /></td></tr>)}
          {!rows.length && <tr><td colSpan={4} className="py-3 text-center text-[var(--shell-muted)]">Chưa có điểm.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

/** Tổng quan: số liệu chính + việc của tôi + tiến độ 3 cấp + kết quả nổi bật (theo phạm vi xem) */
export default async function Home({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const [periods, tasks] = await Promise.all([reportPeriods(a), myTasks(a)]);
  const sp = await searchParams;
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  const r = pid ? await periodReport(a, pid) : null;
  const scope = r ? (r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công`] : []), ...(r.units?.sites ?? []).map((s) => s.name), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ")) : "";
  const all = sumProgress([r?.site?.progress, r?.bch?.progress, r?.essayUnit?.progress, r?.essayInd?.progress]);
  const rep = (hash: string) => `/bao-cao?periodId=${pid}${hash}`;
  const scored = <T extends { a?: number | null; percent?: number | null }>(x: T) => (x.a ?? x.percent) !== null && (x.a ?? x.percent) !== undefined;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="!mb-1">Tổng quan</h1>
          {r && <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--shell-muted)]"><span className="font-semibold text-[var(--shell-ink)]">{r.period.name}</span><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b className="text-[var(--shell-ink)]">{scope}</b></span></p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {periods.length > 1 && pid && <PeriodPicker periods={periods} value={pid} action="/tong-quan" />}
          {r && <Link href={rep("")} className="btn btn-primary btn-sm no-underline">Báo cáo chi tiết →</Link>}
        </div>
      </header>

      {/* Số liệu chính */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Tổng số phiếu" value={all.total.toLocaleString("vi-VN")} sub={r ? "trong đợt đang xem" : "chưa có đợt xét"} />
        <StatTile label="Đã chốt" value={`${pct(all.FINALIZED, all.total)}%`} sub={`${all.FINALIZED.toLocaleString("vi-VN")} / ${all.total.toLocaleString("vi-VN")} phiếu`} tone={all.total && all.FINALIZED === all.total ? "ok" : undefined} />
        <StatTile label="Đang chờ duyệt" value={(all.IN_REVIEW + all.PENDING_FINAL).toLocaleString("vi-VN")} sub={<>BKS <b>{all.IN_REVIEW}</b> · Lãnh đạo <b>{all.PENDING_FINAL}</b>{all.RETURNED ? <> · Trả lại <b>{all.RETURNED}</b></> : null}</>} />
        <StatTile label="Việc của tôi" value={tasks.items.length} sub={tasks.items.length ? "phiếu đang chờ bạn xử lý" : "không có việc đang chờ"} tone={tasks.items.length ? "warn" : undefined} href={tasks.items[0]?.href} />
      </div>

      {!r ? <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div> : (
        <>
          <div className="grid gap-3 lg:grid-cols-3">
            <section className="card space-y-3 lg:col-span-2">
              <div className="flex items-center justify-between gap-2"><h2 className="!mb-0">Tiến độ chấm 3 cấp</h2><span className="text-xs text-[var(--shell-muted)]">Cấp 1 → BKS → Lãnh đạo</span></div>
              <ProgressRows rows={[
                ...(r.site ? [{ label: "KPI cụm công trình", p: r.site.progress }] : []),
                ...(r.bch ? [{ label: "KPI cá nhân chức danh", p: r.bch.progress }] : []),
                ...(r.essayUnit ? [{ label: "Tập thể phòng ban", p: r.essayUnit.progress }] : []),
                ...(r.essayInd ? [{ label: "Cá nhân văn phòng", p: r.essayInd.progress }] : []),
              ]} />
            </section>
            <section className="card flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2"><h2 className="!mb-0">Việc của tôi</h2>{tasks.items.length > 0 && <span className="badge bg-amber-100 text-amber-800">{tasks.items.length}</span>}</div>
              {tasks.items.length ? (
                <ul className="divide-y divide-[var(--shell-line)]">
                  {tasks.items.slice(0, 6).map((t) => (
                    <li key={t.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0"><span className="block truncate font-semibold">{t.sub}</span><span className="block truncate text-xs text-[var(--shell-muted)]">{t.title}</span></span>
                      <Link href={t.href} className={`btn btn-sm shrink-0 no-underline ${t.tone === "warn" ? "btn-primary" : ""}`}>{t.tone === "warn" ? "Sửa" : "Mở"}</Link>
                    </li>
                  ))}
                </ul>
              ) : <div className="grid flex-1 place-items-center py-6 text-center text-sm text-[var(--shell-muted)]"><span><span className="block text-2xl">✓</span>Không có việc đang chờ bạn.</span></div>}
              {tasks.items.length > 6 && <p className="text-xs text-[var(--shell-muted)]">Còn {tasks.items.length - 6} việc khác ở các mục đánh giá.</p>}
            </section>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {r.site && (
              <section className="card space-y-3">
                <div className="flex items-center justify-between gap-2"><h2 className="!mb-0">Điểm KPI cụm công trình</h2><Link href={rep("#kpi-cum")} className="text-xs font-semibold no-underline">Xem tất cả →</Link></div>
                {r.site.rows.some(scored) ? <HBarChart rows={[...r.site.rows].filter(scored).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999)).slice(0, 10).map((x) => ({ id: x.id, label: x.snapshot.name, sub: x.snapshot.location, v: x.a, cls: x.classification }))} />
                  : <p className="text-sm text-[var(--shell-muted)]">Chưa có điểm.</p>}
                {r.site.rows.filter(scored).length > 10 && <p className="text-xs text-[var(--shell-muted)]">Hiển thị 10 / {r.site.rows.filter(scored).length} cụm cao điểm nhất.</p>}
              </section>
            )}
            <section className="card space-y-3">
              <h2 className="!mb-0">Phân bố xếp loại</h2>
              <ClassMatrix rows={[
                ...(r.site ? [{ label: "KPI cụm công trình", short: "Cụm CT", classes: r.site.classes }] : []),
                ...(r.bch ? [{ label: "KPI cá nhân chức danh", short: "Chức danh", classes: r.bch.classes }] : []),
                ...(r.essayUnit ? [{ label: "Tập thể phòng ban", short: "Tập thể", classes: r.essayUnit.classes }] : []),
                ...(r.essayInd ? [{ label: "Cá nhân văn phòng", short: "Văn phòng", classes: r.essayInd.classes }] : []),
              ]} />
            </section>
            {r.bch && (
              <section className="card space-y-3">
                <h2 className="!mb-0">Phân bố điểm KPI cá nhân theo chức danh</h2>
                <Histogram values={r.bch.rows.map((x) => x.a).filter((v): v is number => v !== null)} />
              </section>
            )}
            {r.essayInd && (
              <section className="card space-y-3">
                <h2 className="!mb-0">Phân bố điểm cá nhân văn phòng <span className="text-sm font-normal text-[var(--shell-muted)]">(% điểm tối đa)</span></h2>
                <Histogram values={r.essayInd.rows.map((x) => x.percent).filter((v): v is number => v !== null)} />
              </section>
            )}
          </div>

          <section className="space-y-2">
            <h2 className="!mb-0">Bảng xếp hạng <span className="text-sm font-normal text-[var(--shell-muted)]">· Top 5 theo điểm</span></h2>
            <div className="grid gap-3 lg:grid-cols-2">
              {r.site && r.site.rows.length > 0 && <TopCard title="KPI cụm công trình" href={rep("#kpi-cum")}
                rows={[...r.site.rows].filter(scored).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999)).slice(0, 5).map((x) => ({ id: x.id, rank: x.overallRank, name: x.snapshot.name, sub: x.snapshot.location, score: x.a, cls: x.classification }))} />}
              {r.bch && r.bch.rows.length > 0 && <TopCard title="KPI cá nhân theo chức danh" href={rep("#kpi-ca-nhan")}
                rows={[...r.bch.rows].filter(scored).sort((x, y) => (y.a ?? 0) - (x.a ?? 0)).slice(0, 5).map((x, i) => ({ id: x.id, rank: i + 1, name: x.snapshot.fullName, sub: x.snapshot.title.name, score: x.a, d: 2, cls: x.classification }))} />}
              {r.essayUnit && r.essayUnit.rows.length > 0 && <TopCard title="Tập thể phòng ban" href={rep("#tu-luan")}
                rows={r.essayUnit.rows.filter(scored).slice(0, 5).map((x) => ({ id: x.id, rank: x.rank, name: x.snapshot.name, score: x.percent, unit: "%", cls: x.classification }))} />}
              {r.essayInd && r.essayInd.rows.length > 0 && <TopCard title="Cá nhân văn phòng" href={rep("#tu-luan")}
                rows={r.essayInd.rows.filter(scored).slice(0, 5).map((x) => ({ id: x.id, rank: x.rank, name: x.snapshot.name, sub: x.snapshot.block, score: x.percent, unit: "%", cls: x.classification }))} />}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
