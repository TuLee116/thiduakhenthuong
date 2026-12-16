import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker, StageBar, classColor, fmt, pct } from "../bao-cao/parts";
import { tone, type Crit } from "../bao-cao/sections";
import { MUC } from "../bao-cao/muc";

/**
 * Tổng quan (trang gốc):
 *  - 5 box giải (1–4 theo mục Kết quả đánh giá, 5. Giải khác — bổ sung sau); bấm box → kết quả đánh giá của giải
 *  - phía dưới (trục dọc): tiêu chí chấm của từng giải — điểm tối đa, điểm bình quân, tỷ lệ đạt
 */
export async function OverviewView({ sp }: { sp: { periodId?: string } }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  const r = pid ? await periodReport(a, pid) : null;
  const scope = r ? (r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công`] : []), ...(r.units?.sites ?? []).map((s) => s.name), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ")) : "";
  const href = (slug: string) => `/bao-cao/${slug}?periodId=${pid}`;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="!mb-1">Tổng quan</h1>
          {r && <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--shell-muted)]"><span className="font-semibold text-[var(--shell-ink)]">{r.period.name}</span><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b className="text-[var(--shell-ink)]">{scope}</b></span></p>}
        </div>
        {periods.length > 1 && pid && <PeriodPicker periods={periods} value={pid} action="/tong-quan" />}
      </header>

      {!r ? <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div> : (
        <>
          {/* 5 box giải */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {MUC.map((m) => {
              const s = m.summary(r);
              const has = m.has(r);
              return (
                <Link key={m.key} href={href(m.slug)} className="award-box no-underline">
                  <span className="award-no">{m.no}</span>
                  <span className="award-name">{m.award}</span>
                  {has ? (
                    <>
                      <span className="award-big"><b>{s.n.toLocaleString("vi-VN")}</b> {s.unit}</span>
                      <span className="award-line">{s.avgLabel}: <b>{s.avg}</b></span>
                      {s.p && s.p.total > 0 && <span className="award-prog"><StageBar p={s.p} /><em>{pct(s.p.FINALIZED, s.p.total)}% đã chốt · {s.p.FINALIZED}/{s.p.total}</em></span>}
                    </>
                  ) : <span className="award-line">Đợt này chưa có phiếu</span>}
                  <span className="award-go">Xem kết quả →</span>
                </Link>
              );
            })}
            <div className="award-box award-off" aria-disabled>
              <span className="award-no">5</span>
              <span className="award-name">Giải khác</span>
              <span className="award-line">Sẽ bổ sung sau</span>
            </div>
          </div>

          {/* Tiêu chí chấm từng giải — theo trục dọc */}
          {MUC.map((m) => {
            const cs = m.criteria(r);
            return (
              <section key={m.key} className="card space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="!mb-0">{m.no}. {m.award}</h2>
                  <span className="text-sm text-[var(--shell-muted)]">· Tiêu chí chấm</span>
                  <Link href={href(m.slug)} className="btn btn-sm ml-auto no-underline">Xem kết quả →</Link>
                </div>
                {cs.length ? <CritTable cs={cs} /> : <p className="text-sm text-[var(--shell-muted)]">{m.has(r) ? "Mẫu phiếu của đợt không có tiêu chí chấm theo điểm." : "Đợt này chưa có phiếu của giải."}</p>}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

/** Bảng tiêu chí: điểm tối đa · điểm bình quân · tỷ lệ đạt (thanh) */
function CritTable({ cs }: { cs: Crit[] }) {
  const fixed = cs.every((c) => c.max !== null);
  const sumMax = fixed ? cs.reduce((t, c) => t + (c.max ?? 0), 0) : null;
  const sumScore = fixed && cs.every((c) => c.score !== null) ? cs.reduce((t, c) => t + (c.score ?? 0), 0) : null;
  return (
    <div className="tbl-wrap"><table className="tbl text-sm" style={{ minWidth: "44rem" }}>
      <thead><tr><th style={{ width: "7rem" }}>Mã</th><th>Tiêu chí</th><th className="text-right" style={{ width: "8rem" }}>Điểm tối đa</th><th className="text-right" style={{ width: "8rem" }}>Điểm bình quân</th><th style={{ width: "16rem" }}>Tỷ lệ đạt bình quân</th></tr></thead>
      <tbody>
        {cs.map((c) => (
          <tr key={c.id}>
            <td className="font-semibold">{c.code}</td>
            <td>{c.label}</td>
            <td className="text-right tabular-nums">{c.max !== null ? fmt(c.max, 1) : <span title="Khác nhau theo chức danh">{c.maxNote ?? "—"}</span>}</td>
            <td className="text-right font-semibold tabular-nums">{fmt(c.score)}</td>
            <td>
              <span className="flex items-center gap-2">
                <span className="crit-track">{c.rate !== null && <span style={{ width: `${Math.max(0, Math.min(100, c.rate))}%`, background: classColor(tone(c.rate)) }} />}</span>
                <b className="w-12 text-right tabular-nums">{c.rate !== null ? `${fmt(c.rate, 1)}%` : "—"}</b>
              </span>
            </td>
          </tr>
        ))}
        {sumMax !== null && (
          <tr className="font-semibold"><td colSpan={2}>Tổng</td><td className="text-right tabular-nums">{fmt(sumMax, 1)}</td><td className="text-right tabular-nums">{fmt(sumScore)}</td><td /></tr>
        )}
      </tbody>
    </table></div>
  );
}
