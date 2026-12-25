import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { canExcel, requireActor } from "@/lib/auth";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview, mucFor } from "@/server/services/access";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker, fmt, pct } from "./parts";
import { KpiRow, accentOf } from "./visual";
import { pickMuc } from "./sections";
import { MUC } from "./muc";
import { ClusterPicker } from "../kpi-cum/cluster-picker";
import { canPickClusterSites, clusterSiteOptions } from "@/server/services/cluster-kpi-sites";
import { bchWeightTable } from "@/server/services/bch-kpi";
import { BchWeights } from "../kpi-bch/weights";

export type SP = { periodId?: string; status?: string; q?: string; muc?: string; sx?: string };

/** Kết quả đánh giá theo phạm vi xem — 4 giải (Tập thể Công trình · Tập thể Khối Phòng/Ban · Cá nhân Công trình · Cá nhân Khối Phòng/Ban): tóm tắt + bảng chi tiết */
export async function ReportView({ sp, slug }: { sp: SP; slug?: string }) {
  const a = await guard(requireActor());
  const [see, periods, muc] = await Promise.all([canSeeOverview(a), reportPeriods(a), mucFor(a)]);
  if (!see) redirect("/huong-dan");
  const base = slug ? `/bao-cao/${slug}` : "/bao-cao";
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  if (!pid) return <><h1>Kết quả đánh giá</h1><div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div></>;
  const r = await guard(periodReport(a, pid));
  const q = (sp.q ?? "").trim().toLowerCase();
  const filtered = !!(sp.status || q);
  const keep = (status: string, ...names: (string | null | undefined)[]) => (!sp.status || status === sp.status) && (!q || names.some((n) => (n ?? "").toLowerCase().includes(q)));
  const order = sp.sx === "list" ? "list" as const : "rank" as const;
  const scope = r.all ? "Toàn công ty" : "Phiếu bạn được giao chấm";
  const allow = MUC.filter((m) => muc.includes(m.key));
  // Vào từ menu (/bao-cao/<mục>): đúng mục đó, kể cả khi đợt chưa có phiếu của mục
  const fixed = slug ? allow.find((m) => m.slug === slug) ?? null : null;
  const cur = slug ? fixed : pickMuc(allow, r, sp.muc);
  const sum = cur ? cur.summary(r) : null;
  const picker = cur?.key === "cum" && canPickClusterSites(a) ? await clusterSiteOptions() : null;
  const weights = cur?.key === "ct" ? await bchWeightTable() : null;

  return (
    <div className="space-y-4" style={{ "--aw": cur ? accentOf(cur.no) : undefined } as React.CSSProperties}>
      <section className="ov-hero rv-hero">
        <div className="min-w-0 flex-1">
          <h1 className="ov-title">{cur ? cur.award : "Kết quả đánh giá"}</h1>
          <p className="ov-meta"><b>{r.period.name}</b><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b>{scope}</b></span></p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {periods.length > 1 && <PeriodPicker periods={periods} value={pid} action={base} />}
            {canExcel(a) && <a className="btn btn-sm no-underline" href={`/api/reports/export?periodId=${pid}`}>⬇ Xuất Excel</a>}
            {weights && <BchWeights data={weights} />}
            {cur?.Actions && <cur.Actions r={r} />}
            {picker && <ClusterPicker sites={picker} />}
          </div>
        </div>
      </section>
      {sum && cur?.has(r) && <KpiRow kpis={[
        { v: sum.n.toLocaleString("vi-VN"), l: sum.unit, icon: "people", tone: "accent" },
        { v: sum.avgNum === null ? "–" : fmt(sum.avgNum, 1), ring: sum.avgNum ?? 0, l: r.all || sum.avgFixed ? sum.avgLabel : "Điểm bạn chấm (bình quân)", tone: "accent" },
        ...(sum.p ? [{ v: `${pct(sum.p.FINALIZED, sum.p.total)}%`, ring: pct(sum.p.FINALIZED, sum.p.total), l: `Đã chốt ${sum.p.FINALIZED}/${sum.p.total}`, sub: `Chờ BKS ${sum.p.IN_REVIEW} · Chờ Lãnh đạo ${sum.p.PENDING_FINAL}`, tone: "green" as const }] : []),
        ...(sum.extra && r.all ? [{ v: sum.extra.v.toLocaleString("vi-VN"), l: sum.extra.l, sub: sum.extra.sub, warn: sum.extra.warn, icon: sum.extra.warn ? "alert" as const : "award" as const }] : []),
      ]} />}


      {cur && cur.has(r) && !(cur.key === "pb" && r.blockVotes && !r.block) /* bảng số phiếu bình chọn: không lọc */ && (
        <div className="crit-card rv-filter flex flex-wrap items-end gap-3">
          <form action={base} className="flex flex-1 flex-wrap items-end gap-2 text-sm">
            <input type="hidden" name="periodId" value={pid} />{!slug && <input type="hidden" name="muc" value={cur.key} />}
            <label><span className="label">Trạng thái</span><select name="status" defaultValue={sp.status ?? ""} className="input !w-auto"><option value="">Tất cả</option>{Object.entries(EVAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="min-w-56 flex-1"><span className="label">Tìm kiếm</span><input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Họ tên, cụm, chức danh, Khối / phòng ban…" /></label>
            <button className="btn btn-primary">Lọc</button>
            {filtered && <Link href={`/bao-cao/${cur.slug}?periodId=${pid}${order === "list" ? "&sx=list" : ""}`} className="btn">Xoá lọc</Link>}
            {order === "list" && <input type="hidden" name="sx" value="list" />}
          </form>
          <div className="rv-sort" role="group" aria-label="Sắp xếp">
            <span className="label">Sắp xếp</span>
            <div className="rv-seg">
              {([["rank", "Theo xếp hạng"], ["list", "Danh sách ban đầu"]] as const).map(([k, l]) => {
                const qs = new URLSearchParams({ periodId: pid, ...(slug ? {} : { muc: cur.key }), ...(sp.status ? { status: sp.status } : {}), ...(sp.q ? { q: sp.q } : {}), ...(k === "list" ? { sx: "list" } : {}) });
                return <Link key={k} href={`${base}?${qs}`} className={order === k ? "on" : ""} aria-current={order === k ? "true" : undefined}>{l}</Link>;
              })}
            </div>
          </div>
        </div>
      )}

      {cur && cur.has(r) ? <cur.Report r={r} pid={pid} keep={keep} order={order} />
        : <div className="crit-card text-sm text-[var(--shell-muted)]">{cur ? `${cur.no}. ${cur.title}: đợt này chưa có phiếu trong phạm vi của bạn.` : "Đợt này chưa có phiếu đánh giá trong phạm vi của bạn."}</div>}

      {/* Bảng kết quả chi tiết (có lọc) ở trên · tiêu chí chấm & biểu đồ ở dưới */}
      {cur && cur.has(r) && <cur.Overview r={r} pid={pid} keep={keep} />}
    </div>
  );
}
