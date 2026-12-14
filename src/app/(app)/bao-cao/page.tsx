import Link from "next/link";
import { Cols } from "@/components/cols";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { canExcel, requireActor } from "@/lib/auth";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { Award, ClassBar, ClassLabel, PeriodPicker, ProgressCard, Rank, Score, StatusBadge } from "./parts";

export const dynamic = "force-dynamic";
type SP = { periodId?: string; status?: string; q?: string };

const Empty = ({ cols }: { cols: number }) => <tr><td colSpan={cols} className="py-5 text-center text-[var(--shell-muted)]">Không có phiếu phù hợp.</td></tr>;
const Kn = ({ parts, coverage }: { parts: { assessor: string; weight: number }[]; coverage: number }) =>
  parts.length ? <div className="truncate text-xs text-indigo-700 dark:text-indigo-300" title={parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}>Kiêm nhiệm: {parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}{coverage < 99.9 ? " · thiếu phần" : ""}</div> : null;

/** Đầu mục mỗi phần báo cáo: tiêu đề + số lượng + liên kết bảng tổng hợp */
function SectionHead({ title, n, total, href }: { title: string; n: number; total: number; href?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="!mb-0">{title}</h2>
      <span className="badge bg-[var(--shell-badge-bg)] text-[var(--shell-badge-ink)]">{n === total ? n : `${n}/${total}`}</span>
      {href && <Link href={href} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp đầy đủ →</Link>}
    </div>
  );
}

/** Báo cáo chi tiết theo phạm vi xem: KPI cụm, KPI cá nhân theo chức danh (xếp hạng trong chức danh), phiếu tự luận văn phòng */
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const sp = await searchParams;
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  if (!pid) return <><h1>Báo cáo</h1><div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div></>;
  const r = await guard(periodReport(a, pid));
  const q = (sp.q ?? "").trim().toLowerCase();
  const filtered = !!(sp.status || q);
  const keep = (status: string, ...names: (string | null | undefined)[]) => (!sp.status || status === sp.status) && (!q || names.some((n) => (n ?? "").toLowerCase().includes(q)));
  const site = r.site?.rows.filter((x) => keep(x.status, x.snapshot.name, x.snapshot.code, x.snapshot.location)).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999)) ?? [];
  const bch = r.bch?.rows.filter((x) => keep(x.status, x.snapshot.fullName, x.snapshot.title.name, x.snapshot.site?.code, x.snapshot.site?.name)) ?? [];
  const titles = [...new Set(bch.map((x) => x.snapshot.title.no))].sort((x, y) => x - y);
  const unitRows = (r.essayUnit?.rows ?? []).filter((x) => keep(x.status, x.snapshot.name));
  const indRows = (r.essayInd?.rows ?? []).filter((x) => keep(x.status, x.snapshot.name, x.snapshot.block));
  const scope = r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công`] : []), ...(r.units?.sites ?? []).map((s) => `${s.code} – ${s.name}`), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ");
  const essayTotal = (r.essayUnit?.rows.length ?? 0) + (r.essayInd?.rows.length ?? 0);
  const nav = [
    r.site && { id: "kpi-cum", label: "KPI cụm", n: site.length },
    r.bch && { id: "kpi-ca-nhan", label: "KPI cá nhân", n: bch.length },
    (r.essayUnit || r.essayInd) && { id: "tu-luan", label: "Phiếu tự luận", n: unitRows.length + indRows.length },
  ].filter(Boolean) as { id: string; label: string; n: number }[];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="!mb-1">Báo cáo</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--shell-muted)]"><span className="font-semibold text-[var(--shell-ink)]">{r.period.name}</span><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b className="text-[var(--shell-ink)]">{scope}</b></span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {periods.length > 1 && <PeriodPicker periods={periods} value={pid} action="/bao-cao" />}
          {canExcel(a) && <a className="btn btn-primary btn-sm no-underline" href={`/api/reports/export?periodId=${pid}`}>⬇ Xuất Excel</a>}
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {r.site && <ProgressCard title="KPI cụm công trình" p={r.site.progress} />}
        {r.bch && <ProgressCard title="KPI cá nhân theo chức danh" p={r.bch.progress} empty="Chưa có ai được đề xuất." />}
        {r.essayUnit && <ProgressCard title="Tập thể phòng ban" p={r.essayUnit.progress} />}
        {r.essayInd && <ProgressCard title="Cá nhân văn phòng" p={r.essayInd.progress} empty="Chưa có ai được đề xuất." />}
      </div>

      {/* Lọc + chuyển nhanh giữa các phần */}
      <div className="card flex flex-wrap items-end gap-3 !py-3">
        <form action="/bao-cao" className="flex flex-1 flex-wrap items-end gap-2 text-sm">
          <input type="hidden" name="periodId" value={pid} />
          <label><span className="label">Trạng thái</span><select name="status" defaultValue={sp.status ?? ""} className="input !w-auto"><option value="">Tất cả</option>{Object.entries(EVAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label className="min-w-56 flex-1"><span className="label">Tìm kiếm</span><input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Họ tên, cụm, chức danh, phòng ban…" /></label>
          <button className="btn btn-primary">Lọc</button>
          {filtered && <Link href={`/bao-cao?periodId=${pid}`} className="btn">Xoá lọc</Link>}
        </form>
        {nav.length > 1 && <nav className="sec-nav" aria-label="Các phần báo cáo">{nav.map((x) => <a key={x.id} href={`#${x.id}`}>{x.label} <small>{x.n}</small></a>)}</nav>}
      </div>

      {r.site && (
        <section id="kpi-cum" className="card scroll-mt-20 space-y-3">
          <SectionHead title="KPI tập thể cụm công trình" n={site.length} total={r.site.rows.length} href={`/kpi-cum/tong-hop?periodId=${pid}`} />
          <ClassBar classes={r.site.classes} />
          <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "50rem" }}>
            <Cols w={["4rem", null, "13rem", "10rem", "9rem", "11rem"]} />
            <thead><tr><th>Hạng</th><th>Cụm công trình</th><th>Khu vực</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th>Trạng thái</th></tr></thead>
            <tbody>{site.map((x) => <tr key={x.id}><td><Rank n={x.a === null ? null : x.overallRank} /></td><td><Link href={`/kpi-cum/${x.id}`} className="row-link">{x.snapshot.name}</Link><div className="text-xs text-[var(--shell-muted)]">{x.snapshot.code}</div></td><td className="text-[13px]">{x.snapshot.location}</td><td><Score v={x.a} d={1} /></td><td><ClassLabel label={x.classification} /></td><td><StatusBadge s={x.status} /></td></tr>)}
              {!site.length && <Empty cols={6} />}</tbody>
          </table></div>
        </section>
      )}

      {r.bch && (
        <section id="kpi-ca-nhan" className="card scroll-mt-20 space-y-3">
          <SectionHead title="KPI cá nhân theo chức danh" n={bch.length} total={r.bch.rows.length} href={`/kpi-bch/tong-hop?periodId=${pid}`} />
          <ClassBar classes={r.bch.classes} />
          <p className="text-xs text-[var(--shell-muted)]">Xếp hạng trong từng chức danh · cùng điểm A: KPI cụm → nhóm chính → ít ô BKS điều chỉnh · kết quả chính thức sau khi Lãnh đạo chốt.</p>
          <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "56rem" }}>
            <Cols w={["4rem", null, "11rem", "10rem", "9rem", "10rem", "11rem"]} />
            <thead><tr><th>Hạng</th><th>Họ tên</th><th>Cụm</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th>Xét thi đua</th><th>Trạng thái</th></tr></thead>
            <tbody>
              {titles.map((no) => {
                const list = bch.filter((x) => x.snapshot.title.no === no).sort((x, y) => x.rank - y.rank);
                return [
                  <tr key={`g${no}`} className="grp"><td colSpan={7}>{String(no).padStart(2, "0")}. {list[0].snapshot.title.name} <span className="font-normal text-[var(--shell-muted)]">· {list.length} người</span></td></tr>,
                  ...list.map((x) => <tr key={x.id}><td><Rank n={x.a === null ? null : x.rank} /></td><td><Link href={`/kpi-bch/${x.id}`} className="row-link">{x.snapshot.fullName}</Link><Kn parts={x.parts} coverage={x.coverage} /></td><td className="text-[13px]">{x.parts.length ? <span className="text-[var(--shell-muted)]">{x.parts.length} cụm</span> : <span title={x.snapshot.site?.name}>{x.snapshot.site?.code ?? "—"}</span>}</td><td><Score v={x.a} /></td><td><ClassLabel label={x.classification} /></td><td><Award a={x.award} /></td><td><StatusBadge s={x.status} /></td></tr>),
                ];
              })}
              {!bch.length && <Empty cols={7} />}
            </tbody>
          </table></div>
        </section>
      )}

      {(r.essayInd || r.essayUnit) && (
        <section id="tu-luan" className="card scroll-mt-20 space-y-4">
          <SectionHead title="Văn phòng – phiếu tự luận" n={unitRows.length + indRows.length} total={essayTotal} />
          {r.essayUnit && (
            <div className="space-y-2">
              <h3 className="!mb-0">Tập thể phòng ban <span className="font-normal text-[var(--shell-muted)]">· {unitRows.length}</span></h3>
              <ClassBar classes={r.essayUnit.classes} />
              <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "50rem" }}>
                <Cols w={["4rem", null, "7rem", "10rem", "9rem", "11rem"]} />
                <thead><tr><th>Hạng</th><th>Phòng ban</th><th className="text-right">Điểm</th><th className="text-right">Tỷ lệ</th><th>Xếp loại</th><th>Trạng thái</th></tr></thead>
                <tbody>{unitRows.map((x) => <tr key={x.id}><td><Rank n={x.percent === null ? null : x.rank} /></td><td><Link href={`/phieu-tu-luan/${x.id}`} className="row-link">{x.snapshot.name}</Link><Kn parts={x.parts} coverage={x.coverage} /></td><td className="text-right tabular-nums">{x.max && x.total !== null ? `${x.total}/${x.max}` : "—"}</td><td><Score v={x.percent} d={1} unit="%" /></td><td><ClassLabel label={x.classification} /></td><td><StatusBadge s={x.status} /></td></tr>)}
                  {!unitRows.length && <Empty cols={6} />}</tbody>
              </table></div>
            </div>
          )}
          {r.essayInd && (
            <div className="space-y-2">
              <h3 className="!mb-0">Cá nhân văn phòng <span className="font-normal text-[var(--shell-muted)]">· {indRows.length}</span></h3>
              {r.essayInd.rows.length === 0 ? <p className="text-sm text-[var(--shell-muted)]">Chưa có ai được đề xuất.</p> : (
                <>
                  <ClassBar classes={r.essayInd.classes} />
                  <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "50rem" }}>
                    <Cols w={["4rem", null, "13rem", "7rem", "10rem", "9rem", "11rem"]} />
                    <thead><tr><th>Hạng</th><th>Họ tên</th><th>Khối / Ban</th><th className="text-right">Điểm</th><th className="text-right">Tỷ lệ</th><th>Xếp loại</th><th>Trạng thái</th></tr></thead>
                    <tbody>{indRows.map((x) => <tr key={x.id}><td><Rank n={x.percent === null ? null : x.rank} /></td><td><Link href={`/phieu-tu-luan/${x.id}`} className="row-link">{x.snapshot.name}</Link>{x.snapshot.position && <div className="truncate text-xs text-[var(--shell-muted)]">{x.snapshot.position}</div>}<Kn parts={x.parts} coverage={x.coverage} /></td><td className="text-[13px]">{x.snapshot.block}</td><td className="text-right tabular-nums">{x.max && x.total !== null ? `${x.total}/${x.max}` : "—"}</td><td><Score v={x.percent} d={1} unit="%" /></td><td><ClassLabel label={x.classification} /></td><td><StatusBadge s={x.status} /></td></tr>)}
                      {!indRows.length && <Empty cols={7} />}</tbody>
                  </table></div>
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
