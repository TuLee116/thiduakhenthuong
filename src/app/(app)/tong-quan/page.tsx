import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { myTasks } from "@/server/services/dashboard";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker, StatTile, pct, sumProgress } from "../bao-cao/parts";
import { ProgressRows } from "../bao-cao/charts";
import { SecTabs, pickMuc } from "../bao-cao/sections";
import { MUC } from "../bao-cao/muc";

export const dynamic = "force-dynamic";

/** Tổng quan: số liệu chính + việc của tôi + tiến độ 3 cấp + kết quả nổi bật (theo phạm vi xem) */
export default async function Home({ searchParams }: { searchParams: Promise<{ periodId?: string; muc?: string }> }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const [periods, tasks] = await Promise.all([reportPeriods(a), myTasks(a)]);
  const sp = await searchParams;
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  const r = pid ? await periodReport(a, pid) : null;
  const cur = r ? pickMuc(MUC, r, sp.muc) : null;
  const scope = r ? (r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công`] : []), ...(r.units?.sites ?? []).map((s) => s.name), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ")) : "";
  const all = sumProgress([r?.site?.progress, r?.bch?.progress, r?.essayUnit?.progress, r?.essayInd?.progress, r?.block?.progress]);
  const rep = (hash: string) => `/bao-cao?periodId=${pid}${hash}`;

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
                ...(r.bch ? [{ label: "1. Cá nhân công trình", p: r.bch.progress }] : []),
                ...(r.essayInd ? [{ label: "2. Cá nhân văn phòng", p: r.essayInd.progress }] : []),
                ...(r.site ? [{ label: "3. Cụm công trình", p: r.site.progress }] : []),
                ...(r.block ? [{ label: "4. Phòng ban – KPI Khối", p: r.block.progress }] : []),
                ...(r.essayUnit ? [{ label: "4. Phòng ban – tự luận", p: r.essayUnit.progress }] : []),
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

          <SecTabs list={MUC} r={r} base="/tong-quan" cur={cur?.key ?? null} query={{ periodId: pid }} />
          {cur && <cur.Overview r={r} pid={pid!} keep={() => true} />}
        </>
      )}
    </div>
  );
}
