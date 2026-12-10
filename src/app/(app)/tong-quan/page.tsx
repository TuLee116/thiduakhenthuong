import { redirect } from "next/navigation";
import Link from "next/link";
import type { EvalStatus } from "@prisma/client";
import { canAdmin, isPersonalOnly, requireActor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { periodScope } from "@/lib/demo";
import { mySubjectBchSheets } from "@/server/services/bch-kpi-sheets";
import { guard } from "@/lib/page";
import { dashboard, type Counts } from "@/server/services/dashboard";
import { EVAL_STATUS, PERIOD_STATUS, fmtDate, fmtDateTime, fmtNum } from "@/lib/labels";
import { Icon, type IconName } from "@/components/app-shell";
import { Role } from "@prisma/client";
import { getUiSettings } from "@/server/services/ui-settings";
import { canViewAllSiteKpi, periodSummary } from "@/server/services/site-kpi-sheets";
import { canSeeOverview, homeFor } from "@/server/services/access";

export const dynamic = "force-dynamic";

// Thứ tự trạng thái trên biểu đồ (màu đã kiểm tra mù màu — xem globals.css --st-*)
const ORDER: EvalStatus[] = ["FINALIZED", "PENDING_FINAL", "IN_REVIEW", "RETURNED", "DRAFT"];
const vn1 = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const pct = (n: number, t: number) => (t ? Math.round((n / t) * 100) : 0);

function Kpi({ icon, tone, label, value, sub, pill }: { icon: IconName; tone: string; label: string; value: string; sub: string; pill?: string }) {
  return (
    <div className="card dash-kpi">
      <div className="flex items-start justify-between gap-2">
        <span className={`dash-kpi-icon dash-tone-${tone}`}><Icon name={icon} size={20} /></span>
        {pill && <span className="dash-pill">{pill}</span>}
      </div>
      <div className="mt-3 text-[13px] font-medium text-slate-500">{label}</div>
      <div className="text-2xl font-bold tabular-nums text-slate-900">{value}</div>
      <div className="mt-0.5 text-xs text-slate-500">{sub}</div>
    </div>
  );
}

function Bar({ c }: { c: Counts }) {
  return (
    <div className="dash-bar" role="img" aria-label={ORDER.map((s) => `${EVAL_STATUS[s].label} ${c[s]}`).join(", ")}>
      {ORDER.filter((s) => c[s] > 0).map((s) => (
        <span key={s} className="dash-seg" style={{ flexGrow: c[s], background: `var(--st-${s})` }}
          data-tip={`${EVAL_STATUS[s].label}: ${c[s]} (${pct(c[s], c.total)}%)`} />
      ))}
    </div>
  );
}

export default async function Home() {
  const a = await guard(requireActor());
  // Chỉ BKS, HĐQT (và chủ hệ thống) xem Tổng quan / Báo cáo; người khác về đúng phần việc của mình
  if (!(await canSeeOverview(a))) redirect(await homeFor(a));
  const d = await dashboard(a);
  const tasks = d.tasks.items;
  const home = (await getUiSettings()).home;
  const has = (r: Role) => a.roles.has(r);
  // Thẻ hành động lớn: ưu tiên theo vai trò, lấy tối đa 3
  const actions = [
    { href: "/tu-danh-gia", icon: "self", title: "Đánh giá cá nhân", sub: "Tự đánh giá kết quả của bạn", n: d.tasks.self, show: true },
    { href: "/danh-gia-nhan-su", icon: "people", title: "Đánh giá CBNV", sub: "Duyệt hồ sơ nhân sự cấp dưới", n: d.tasks.review, show: has(Role.MANAGER) },
    { href: "/danh-gia-phong-ban", icon: "office", title: "Đánh giá đơn vị", sub: "Chấm phiếu phòng ban", n: d.tasks.dept, show: has(Role.FUNCTIONAL_BOARD) },
    { href: "/cho-chot", icon: "check", title: "Hồ sơ chờ chốt", sub: "Chốt kết quả đánh giá", n: d.tasks.final, show: has(Role.FINALIZER) },
    { href: "/bao-cao", icon: "report", title: "Báo cáo", sub: "Tra cứu, xuất kết quả", n: 0, show: true },
  ].filter((x) => x.show).slice(0, 3) as { href: string; icon: IconName; title: string; sub: string; n: number }[];
  // HĐQT: chỉ xem kết quả — thẻ dẫn tới báo cáo, không dẫn vào màn đánh giá
  const boardActions: typeof actions = [
    { href: "#xep-hang", icon: "chart", title: "Xếp hạng", sub: "Phòng ban & cá nhân", n: 0 },
    { href: "/bao-cao", icon: "report", title: "Báo cáo chi tiết", sub: "Tra cứu, xuất kết quả", n: 0 },
    { href: "/bks", icon: "dept", title: "Màn hình tổng", sub: "Tiến độ & bình chọn", n: 0 },
  ];
  const cards = has(Role.BOARD) ? boardActions : actions;
  const hello = (
    <section className="dash-hero">
      <div className="relative z-[1] max-w-3xl">
        {home.eyebrow && <div className="dash-eyebrow">{home.eyebrow}</div>}
        <h1 className="dash-hero-title">{home.heading}</h1>
        {home.subtitle && <p className="dash-hero-sub">{home.subtitle}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="dash-chip">Xin chào, <b>{a.fullName}</b></span>
          {d.period ? <>
            <span className="dash-chip">{d.period.name}</span>
            <span className={`badge ${PERIOD_STATUS[d.period.status].cls}`}>{PERIOD_STATUS[d.period.status].label}</span>
          </> : <span className="dash-chip">Chưa có đợt xét nào được mở</span>}
        </div>
        <div className="dash-actions">
          {cards.map((x, i) => (
            <Link key={x.href} href={x.href} className={`dash-action${i === 0 ? " dash-action--primary" : ""}`}>
              <span className="flex items-start justify-between gap-2"><Icon name={x.icon} size={26} />{x.n > 0 && <span className="dash-action-n">{x.n}</span>}</span>
              <span className="dash-action-title">{x.title}</span>
              <span className="dash-action-foot"><span className="dash-action-sub">{x.sub}</span><Icon name="arrow" size={20} /></span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );

  const taskCard = (
    <section className="card">
      <div className="dash-head"><h2>Việc của tôi</h2>{tasks.length > 0 && <span className="dash-count">{tasks.length}</span>}</div>
      {tasks.length === 0 ? <p className="muted text-sm">Bạn không có việc nào đang chờ. </p> : (
        <ul className="dash-list">
          {tasks.map((t) => (
            <li key={t.key}><Link href={t.href} className="dash-item">
              <span className={`dash-dot dash-tone-${t.tone === "warn" ? "warn" : "info"}`} />
              <span className="min-w-0"><span className="block truncate font-medium text-slate-800">{t.title}</span><span className="block truncate text-xs text-slate-500">{t.sub}</span></span>
            </Link></li>
          ))}
        </ul>
      )}
    </section>
  );

  if (!d.period) {
    const canPeriod = canAdmin(a, "dot-xet");
    return (
      <div className="space-y-5">
        {hello}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="card dash-empty">
            <span className="dash-empty-icon"><Icon name="chart" size={26} /></span>
            <h2 className="mt-1">Chưa có đợt xét nào được mở</h2>
            <p className="muted max-w-md text-sm">Số liệu tổng quan, tiến độ theo khối và bảng xếp hạng sẽ hiển thị tại đây khi có đợt xét đang mở hoặc đã đóng.</p>
            {canPeriod && <Link href="/quan-tri/dot-xet" className="btn btn-primary mt-2 no-underline">Tạo / mở đợt xét</Link>}
          </section>
          {taskCard}
        </div>
      </div>
    );
  }

  const { ind, dep, byBlock, ranking, period } = d;
  const processing = ind.IN_REVIEW + ind.PENDING_FINAL;
  const pending = d.tasks.review + d.tasks.final + d.tasks.dept + d.tasks.votes + d.tasks.self + d.tasks.kpi + d.tasks.bch;
  const done = pct(ind.FINALIZED, ind.total);
  // KPI cụm công trình — chỉ người xem toàn công ty (HĐQT, BKS/quản trị, người xem báo cáo)
  const kpi = canViewAllSiteKpi(a) ? await periodSummary(a, period.id).catch(() => null) : null;
  const kpiTop = kpi ? [...kpi.rows].sort((x, y) => (x.overallRank ?? 1e9) - (y.overallRank ?? 1e9)).slice(0, 5) : [];
  const kpiDone = kpi ? kpi.rows.filter((r) => r.status === "FINALIZED").length : 0;
  // Màu thẻ hạn nộp theo tình trạng
  const periodTone = period.status !== "OPEN" ? "dash-period--done" : period.daysLeft < 0 ? "dash-period--late" : period.daysLeft <= 3 ? "dash-period--soon" : "";
  const deadline = period.status !== "OPEN" ? "Đã đóng nộp" : period.daysLeft < 0 ? "Đã quá hạn nộp" : period.daysLeft === 0 ? "Hạn nộp hôm nay" : `Còn ${period.daysLeft} ngày`;

  // CBNV thường: thay số liệu tổng (vô nghĩa với 1 hồ sơ) bằng thẻ "Hồ sơ của bạn" theo từng bước
  const personal = isPersonalOnly(a);
  const [mine, myBch] = personal
    ? await Promise.all([
        // Nhiều đợt cùng mở: lấy hồ sơ của chính người dùng (ưu tiên đợt đang mở, mới nhất) — không mặc định theo đợt mới nhất toàn công ty
        prisma.evaluation.findFirst({
          where: { subjectUserId: a.id, kind: "INDIVIDUAL", period: { status: { in: ["OPEN", "CLOSED", "PUBLISHED"] }, ...periodScope(a) } },
          orderBy: [{ period: { status: "asc" } }, { period: { startDate: "desc" } }],
          select: { id: true, status: true, selfScore: true, finalPercent: true, classification: true, published: true, returnReason: true, period: { select: { name: true, status: true } } },
        }),
        mySubjectBchSheets(a),
      ])
    : [null, []];
  const STEPS = ["Tự đánh giá", "Đã gửi duyệt", "Chờ chốt", "Đã chốt", "Công bố"];
  const stepOf = (st: string, pub: boolean) => (pub ? 4 : st === "FINALIZED" ? 3 : st === "PENDING_FINAL" ? 2 : st === "IN_REVIEW" ? 1 : 0);
  const myCard = personal && (
    <section className="card">
      <div className="dash-head"><div><h2>Hồ sơ đánh giá của bạn</h2><p className="muted text-xs">{mine?.period.name ?? period.name}</p></div>
        {mine && <span className={`badge ${EVAL_STATUS[mine.status].cls}`}>{EVAL_STATUS[mine.status].label}</span>}</div>
      {mine ? (
        <>
          <div className="my-steps">{STEPS.map((t, i) => { const cur = stepOf(mine.status, mine.published); return <div key={t} className={`my-step ${i < cur ? "my-step--done" : i === cur ? "my-step--on" : ""}`}>{t}</div>; })}</div>
          {mine.status === "RETURNED" && <div className="warn mt-3 text-sm">Hồ sơ bị trả bổ sung{mine.returnReason ? `: ${mine.returnReason}` : ""}. Sửa và gửi lại trước hạn.</div>}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex gap-6">
              <div><div className="text-xs text-slate-500">Tự chấm</div><div className="text-2xl font-bold tabular-nums">{fmtNum(mine.selfScore?.toString())}</div></div>
              <div><div className="text-xs text-slate-500">Kết quả</div><div className="text-2xl font-bold tabular-nums">{mine.published ? `${fmtNum(mine.finalPercent?.toString())}%` : "—"}</div>
                <div className="text-xs text-slate-500">{mine.published ? mine.classification ?? "" : "Hiện khi đợt được công bố"}</div></div>
            </div>
            <Link href={`/ho-so/${mine.id}`} className="btn btn-primary no-underline">{mine.status === "DRAFT" || mine.status === "RETURNED" ? (mine.period.status === "OPEN" ? "Tiếp tục tự đánh giá →" : "Xem hồ sơ →") : "Xem hồ sơ →"}</Link>
          </div>
        </>
      ) : myBch.length ? (
        <p className="text-sm">Bạn được chấm theo <b>phiếu KPI cá nhân Ban chỉ huy</b> ({myBch[0].title}): {myBch[0].official ? `${fmtNum(myBch[0].a)} điểm · ${myBch[0].classification}` : myBch[0].approved ? "BKS đã duyệt, chờ công bố" : "đang được chấm"}. <Link href="/tu-danh-gia">Xem chi tiết →</Link></p>
      ) : <p className="muted text-sm">Bạn không có hồ sơ trong đợt này.</p>}
    </section>
  );

  return (
    <div className="space-y-5">
      {hello}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          {myCard}
          {/* 1. Thông số chung */}
          {!personal && <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4">
            <Kpi icon="report" tone="blue" label="Hồ sơ cá nhân" value={String(ind.total)} sub={`${dep.total} phiếu phòng ban`} />
            <Kpi icon="people" tone="orange" label="Đang xử lý" value={String(processing)} sub={`${ind.IN_REVIEW} đang duyệt · ${ind.PENDING_FINAL} chờ chốt`} pill={`${pct(processing, ind.total)}%`} />
            <Kpi icon="check" tone="green" label="Đã chốt" value={String(ind.FINALIZED)} sub={`${ind.RETURNED} trả bổ sung · ${ind.DRAFT} nháp`} pill={`${done}%`} />
            {ranking
              ? <Kpi icon="chart" tone="violet" label="Điểm TB đã chốt" value={ranking.avgPercent ? `${fmtNum(ranking.avgPercent)}%` : "—"} sub={`${ranking.deptCount} phòng ban có kết quả`} />
              : <Kpi icon="bell" tone="violet" label="Việc chờ bạn" value={String(pending)} sub={pending ? "hồ sơ/phiếu cần bạn xử lý" : "Không có việc đang chờ"} />}
          </div>

          {/* 2. Overview tiến độ theo khối */}
          <section className="card">
            <div className="dash-head">
              <div><h2>Tiến độ đánh giá theo khối</h2><p className="muted text-xs">Hồ sơ cá nhân · {d.scopeLabel}</p></div>
              <div className="text-right"><div className="text-2xl font-bold tabular-nums text-slate-900">{done}%</div><div className="text-xs text-slate-500">đã chốt</div></div>
            </div>
            <div className="dash-legend">
              {ORDER.map((s) => <span key={s}><i style={{ background: `var(--st-${s})` }} />{EVAL_STATUS[s].label}</span>)}
            </div>
            {byBlock.length === 0 ? <p className="muted text-sm">Chưa có hồ sơ trong phạm vi của bạn.</p> : (
              <div className="space-y-3">
                <div className="dash-row font-semibold"><span className="truncate text-sm text-slate-800">Tổng</span><Bar c={ind} /><span className="dash-num">{ind.total}</span></div>
                {byBlock.map((b) => (
                  <div key={b.name} className="dash-row"><Link href={`/bao-cao?periodId=${period.id}&blockId=${b.id}&kind=INDIVIDUAL#danh-sach`} className="truncate text-sm text-slate-600 no-underline hover:underline" title={`${b.name} — xem danh sách`}>{b.name}</Link><Bar c={b} /><span className="dash-num">{b.total}</span></div>
                ))}
              </div>
            )}
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-brand-700">Xem dạng bảng</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="tbl">
                  <thead><tr><th>Khối</th>{ORDER.map((s) => <th key={s} className="text-right">{EVAL_STATUS[s].label}</th>)}<th className="text-right">Tổng</th></tr></thead>
                  <tbody>
                    {[...byBlock, { ...ind, name: "Tổng" }].map((b) => (
                      <tr key={b.name}><td>{b.name}</td>{ORDER.map((s) => <td key={s} className="text-right tabular-nums">{b[s]}</td>)}<td className="text-right font-semibold tabular-nums">{b.total}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>

          </>}
          {/* 3. Xếp hạng chi tiết */}
          {ranking ? (
            <div id="xep-hang" className="grid scroll-mt-20 gap-5 2xl:grid-cols-2">
              <section className="card">
                <div className="dash-head"><h2>Xếp hạng phòng ban</h2><Link href={`/bao-cao?periodId=${period.id}#phan-loai`} className="text-xs">Phân loại theo phòng ban / cụm →</Link></div>
                {ranking.departments.length === 0 ? <p className="muted text-sm">Chưa có hồ sơ được chốt.</p> : (
                  <table className="tbl dash-rank">
                    <thead><tr><th className="w-12">Hạng</th><th>Phòng ban</th><th className="text-right">Số HS</th><th className="text-right">Điểm TB</th></tr></thead>
                    <tbody>{ranking.departments.map((r) => (
                      <tr key={r.name}><td><span className={`dash-rk dash-rk-${Math.min(r.rank, 4)}`}>{r.rank}</span></td>
                        <td><Link href={`/bao-cao?periodId=${period.id}&departmentId=${r.id}&kind=INDIVIDUAL&status=FINALIZED#danh-sach`} className="font-medium text-slate-800 no-underline hover:underline">{r.name}</Link><div className="text-xs text-slate-500">{r.block}</div></td>
                        <td className="text-right tabular-nums">{r.n}</td><td className="text-right font-semibold tabular-nums">{fmtNum(r.avg)}%</td></tr>
                    ))}</tbody>
                  </table>
                )}
              </section>
              <section className="card">
                <div className="dash-head"><h2>Top 10 cá nhân</h2><span className="muted text-xs">Theo % điểm chốt</span></div>
                {ranking.people.length === 0 ? <p className="muted text-sm">Chưa có hồ sơ được chốt.</p> : (
                  <table className="tbl dash-rank">
                    <thead><tr><th className="w-12">Hạng</th><th>Họ tên</th><th>Xếp loại</th><th className="text-right">Điểm</th></tr></thead>
                    <tbody>{ranking.people.map((r, i) => (
                      <tr key={i}><td><span className={`dash-rk dash-rk-${Math.min(r.rank, 4)}`}>{r.rank}</span></td>
                        <td><Link href={`/ho-so/${r.id}`} className="font-medium text-slate-800 no-underline hover:underline">{r.name}</Link><div className="text-xs text-slate-500">{r.department}</div></td>
                        <td>{r.classification ?? "—"}</td><td className="text-right font-semibold tabular-nums">{fmtNum(r.percent)}%</td></tr>
                    ))}</tbody>
                  </table>
                )}
                {ranking.tiedBeyond > 0 && ranking.people.length > 0 && (
                  <p className="muted mt-3 text-xs">
                    Còn <b>{ranking.tiedBeyond}</b> người cùng điểm {fmtNum(ranking.people[ranking.people.length - 1].percent)}% (đồng hạng {ranking.people[ranking.people.length - 1].rank}) chưa hiện. <Link href="/bao-cao">Xem đầy đủ trong Báo cáo</Link>.
                  </p>
                )}
              </section>
            </div>
          ) : personal ? null : (
            <section className="card text-sm text-slate-600">Bảng xếp hạng điểm chỉ hiển thị cho Quản trị, HĐQT, Ban Kiểm soát, Ban điều hành và người được cấp quyền xem báo cáo.</section>
          )}
          {/* 4. KPI cụm công trình */}
          {kpi && (
            <section className="card">
              <div className="dash-head">
                <div><h2>KPI cụm công trình</h2><p className="muted text-xs">{kpiDone}/{kpi.rows.length} phiếu đã chốt{!kpi.official && " · số liệu tạm tính"}</p></div>
                <div className="text-right"><div className="text-2xl font-bold tabular-nums text-slate-900">{vn1(kpi.average)}</div><div className="text-xs text-slate-500">bình quân điểm A</div></div>
              </div>
              <table className="tbl dash-rank">
                <thead><tr><th className="w-12">Hạng</th><th>Cụm công trình</th><th className="hidden sm:table-cell">Điểm A</th><th>Xếp loại</th></tr></thead>
                <tbody>{kpiTop.map((r) => (
                  <tr key={r.id}>
                    <td>{r.overallRank && r.a !== null ? <span className={`dash-rk dash-rk-${Math.min(r.overallRank, 4)}`}>{r.overallRank}</span> : "—"}</td>
                    <td><Link href={`/kpi-cum/${r.id}`} className="font-medium text-slate-800 no-underline hover:underline" title="Xem phiếu KPI cụm">{r.snapshot.code} · {r.snapshot.name}</Link>
                      <div className="text-xs text-slate-500">{r.snapshot.location}{r.flag ? <span className="font-semibold text-red-600"> · lỗi: {r.flag}</span> : null}
                        {r.siteId && <> · <Link href={`/bao-cao?periodId=${period.id}&siteId=${r.siteId}&kind=INDIVIDUAL#danh-sach`}>nhân sự của cụm →</Link></>}</div></td>
                    <td className="hidden sm:table-cell"><div className="flex items-center gap-2"><div className="kpi-bar" aria-hidden><span style={{ width: `${Math.max(0, Math.min(100, r.a ?? 0))}%` }} /></div><b className="w-10 text-right tabular-nums">{vn1(r.a)}</b></div></td>
                    <td>{r.classification ?? <span className="muted">Chưa đủ số liệu</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
              <p className="mt-3 text-sm"><Link href={`/kpi-cum/tong-hop?periodId=${period.id}`}>Xem bảng tổng hợp đầy đủ{kpi.rows.length > kpiTop.length ? ` (${kpi.rows.length} cụm)` : ""} →</Link></p>
            </section>
          )}
        </div>

        {/* Cột phải */}
        <aside className="space-y-5">
          <section className={`card dash-period ${periodTone}`}>
            <div className="text-xs font-semibold uppercase tracking-wide opacity-80">Hạn nộp hồ sơ</div>
            <div className="mt-1 text-2xl font-bold">{deadline}</div>
            <div className="text-sm opacity-90">{fmtDate(period.submitDeadline)}</div>
            {personal ? (
              <div className="mt-3 text-sm opacity-90">Hồ sơ của bạn: <b>{mine ? EVAL_STATUS[mine.status].label : "—"}</b></div>
            ) : <>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${done}%` }} /></div>
              <div className="mt-1 text-xs opacity-90">{done}% hồ sơ đã chốt</div>
            </>}
          </section>
          {taskCard}
          <section className="card">
            <div className="dash-head"><h2>Hoạt động gần đây</h2></div>
            {d.activity.length === 0 ? <p className="muted text-sm">Chưa có hoạt động.</p> : (
              <ul className="dash-list">
                {d.activity.map((x, i) => (
                  <li key={i}><Link href={x.href} className="dash-item">
                    <span className={`dash-dot dash-tone-${x.tone}`} />
                    <span className="min-w-0"><span className="block text-slate-700"><b className="text-slate-800">{x.who}</b> {x.what} hồ sơ <b className="text-slate-800">{x.target}</b></span>
                      <span className="block text-xs text-slate-500">{fmtDateTime(x.at)}</span></span>
                  </Link></li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
