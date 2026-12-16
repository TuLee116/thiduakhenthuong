import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { canExcel, requireActor } from "@/lib/auth";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker, fmt, pct } from "./parts";
import { Ring, accentOf } from "./visual";
import { pickMuc } from "./sections";
import { MUC } from "./muc";

export type SP = { periodId?: string; status?: string; q?: string; muc?: string };

/** Kết quả đánh giá theo phạm vi xem — 4 giải (Tập thể Công trình · Tập thể Phòng/Ban · Cá nhân Công trình · Cá nhân Phòng/Ban): tóm tắt + bảng chi tiết */
export async function ReportView({ sp, slug }: { sp: SP; slug?: string }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const base = slug ? `/bao-cao/${slug}` : "/bao-cao";
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  if (!pid) return <><h1>Kết quả đánh giá</h1><div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div></>;
  const r = await guard(periodReport(a, pid));
  const q = (sp.q ?? "").trim().toLowerCase();
  const filtered = !!(sp.status || q);
  const keep = (status: string, ...names: (string | null | undefined)[]) => (!sp.status || status === sp.status) && (!q || names.some((n) => (n ?? "").toLowerCase().includes(q)));
  const scope = r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công`] : []), ...(r.units?.sites ?? []).map((s) => `${s.code} – ${s.name}`), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ");
  // Vào từ menu (/bao-cao/<mục>): đúng mục đó, kể cả khi đợt chưa có phiếu của mục
  const fixed = slug ? MUC.find((m) => m.slug === slug) ?? null : null;
  const cur = fixed ?? pickMuc(MUC, r, sp.muc);
  const sum = cur ? cur.summary(r) : null;

  return (
    <div className="space-y-4" style={{ "--aw": cur ? accentOf(cur.no) : undefined } as React.CSSProperties}>
      <section className="ov-hero rv-hero">
        <div className="min-w-0 flex-1">
          <div className="ov-eyebrow">Kết quả đánh giá{cur ? ` · Giải ${cur.no}/${MUC.length}` : ""}</div>
          <h1 className="ov-title">{cur ? cur.award : "Kết quả đánh giá"}</h1>
          <p className="ov-meta"><b>{r.period.name}</b><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b>{scope}</b></span></p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {periods.length > 1 && <PeriodPicker periods={periods} value={pid} action={base} />}
            {canExcel(a) && <a className="btn btn-sm no-underline" href={`/api/reports/export?periodId=${pid}`}>⬇ Xuất Excel</a>}
          </div>
        </div>
        {sum && cur?.has(r) && (
          <div className="ov-kpis">
            <div className="ov-kpi"><span className="ov-kpi-v">{sum.n.toLocaleString("vi-VN")}</span><span className="ov-kpi-l">{sum.unit}</span></div>
            <div className="ov-kpi ov-kpi-ring"><Ring v={sum.avgNum ?? 0} size={70} stroke={7} color="#fff" track="rgba(255,255,255,.18)"><b>{sum.avgNum === null ? "–" : fmt(sum.avgNum, 1)}</b></Ring><span className="ov-kpi-l">{sum.avgLabel}</span></div>
            {sum.p && <div className="ov-kpi ov-kpi-ring"><Ring v={pct(sum.p.FINALIZED, sum.p.total)} size={70} stroke={7} color="#5eead4" track="rgba(255,255,255,.18)"><b>{pct(sum.p.FINALIZED, sum.p.total)}%</b></Ring><span className="ov-kpi-l">đã chốt {sum.p.FINALIZED}/{sum.p.total}<br /><small>BKS {sum.p.IN_REVIEW} · Lãnh đạo {sum.p.PENDING_FINAL}</small></span></div>}
            {sum.extra && <div className="ov-kpi"><span className={`ov-kpi-v ${sum.extra.warn ? "!text-amber-300" : ""}`}>{sum.extra.v.toLocaleString("vi-VN")}</span><span className="ov-kpi-l">{sum.extra.l}{sum.extra.sub && <><br /><small>{sum.extra.sub}</small></>}</span></div>}
          </div>
        )}
      </section>

      {/* Phần trên: tóm tắt (số liệu chính, biểu đồ) · phần dưới: bảng kết quả chi tiết có lọc */}
      {cur && cur.has(r) && <cur.Overview r={r} pid={pid} keep={keep} />}

      {cur && cur.has(r) && (
        <div className="crit-card rv-filter flex flex-wrap items-end gap-3">
          <form action={base} className="flex flex-1 flex-wrap items-end gap-2 text-sm">
            <input type="hidden" name="periodId" value={pid} />{!slug && <input type="hidden" name="muc" value={cur.key} />}
            <label><span className="label">Trạng thái</span><select name="status" defaultValue={sp.status ?? ""} className="input !w-auto"><option value="">Tất cả</option>{Object.entries(EVAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="min-w-56 flex-1"><span className="label">Tìm kiếm</span><input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Họ tên, cụm, chức danh, Khối / phòng ban…" /></label>
            <button className="btn btn-primary">Lọc</button>
            {filtered && <Link href={`/bao-cao/${cur.slug}?periodId=${pid}`} className="btn">Xoá lọc</Link>}
          </form>
        </div>
      )}

      {cur && cur.has(r) ? <cur.Report r={r} pid={pid} keep={keep} />
        : <div className="crit-card text-sm text-[var(--shell-muted)]">{cur ? `${cur.no}. ${cur.title}: đợt này chưa có phiếu trong phạm vi của bạn.` : "Đợt này chưa có phiếu đánh giá trong phạm vi của bạn."}</div>}
    </div>
  );
}
