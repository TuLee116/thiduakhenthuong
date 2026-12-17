import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview, mucFor } from "@/server/services/access";
import { fallbackHome } from "@/server/services/account-scope";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker, fmt, pct, sumProgress } from "../bao-cao/parts";
import { CritLabel, KpiRow, Ring, accentOf } from "../bao-cao/visual";
import { listCustomAwards } from "@/server/services/custom-awards";
import { canAdmin } from "@/lib/auth";
import { AwardEditor } from "./award-editor";
import { MUC } from "../bao-cao/muc";

/**
 * Tổng quan (trang gốc):
 *  - dải tổng quan đợt: số đối tượng, % đã chốt toàn đợt, chờ duyệt
 *  - thẻ giải 1–4 (theo Kết quả đánh giá) + giải bổ sung của đợt (quản trị thêm bằng dấu +); bấm thẻ → kết quả của giải
 *  - mỗi giải 1 cột: thẻ giải + tên các tiêu chí chấm (số liệu xem ở Kết quả đánh giá)
 */
export async function OverviewView({ sp }: { sp: { periodId?: string } }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect(await fallbackHome(a));
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  const r = pid ? await periodReport(a, pid) : null;
  const scope = r?.all ? "Toàn công ty" : "Phiếu bạn được giao chấm";
  const allow = await mucFor(a);
  // Giải thưởng bổ sung của đợt (quản trị mục Đợt xét thêm bằng dấu +)
  const extra = r && pid ? await listCustomAwards(pid) : [];
  const admin = canAdmin(a, "dot-xet");
  const href = (slug: string) => `/bao-cao/${slug}?periodId=${pid}`;
  const sums = r ? MUC.filter((m) => allow.includes(m.key)).map((m) => ({ m, s: m.summary(r), has: m.has(r), cs: m.criteria(r) })) : [];
  const all = sumProgress(sums.map((x) => x.s.p));
  const objects = sums.reduce((t, x) => t + x.s.n, 0);
  const done = pct(all.FINALIZED, all.total);

  return (
    <div className="space-y-4">
      {/* Dải tổng quan đợt */}
      <section className="ov-hero">
        <div className="min-w-0 flex-1">
          <div className="ov-eyebrow">Tổng quan đợt xét</div>
          <h1 className="ov-title">{r?.period.name ?? "Chưa có đợt xét"}</h1>
          {r && <p className="ov-meta"><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b>{scope}</b></span></p>}
          {periods.length > 1 && pid && <div className="mt-3"><PeriodPicker periods={periods} value={pid} action="/tong-quan" /></div>}
        </div>
      </section>
      {r && <KpiRow kpis={[
        { v: objects.toLocaleString("vi-VN"), l: "Đối tượng được đánh giá", icon: "people", tone: "accent" },
        { v: (all.IN_REVIEW + all.PENDING_FINAL).toLocaleString("vi-VN"), l: "Phiếu chờ duyệt", sub: `BKS ${all.IN_REVIEW} · Lãnh đạo ${all.PENDING_FINAL}`, icon: "clock", tone: "amber" },
        { v: `${done}%`, ring: done, l: "Đã chốt", sub: `${all.FINALIZED}/${all.total} phiếu`, tone: "green" },
      ]} />}

      {!r ? <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div> : (
        <>
          {/* Mỗi giải 1 cột dọc: thẻ giải (số liệu chính) + danh sách tiêu chí chấm (chỉ tên — bấm vào xem kết quả có số liệu) */}
          <div className="aw-grid" style={{ "--n": sums.length + extra.length } as React.CSSProperties}>
            {sums.map(({ m, s, has, cs }) => {
              const c = accentOf(m.no);
              const score = s.avgNum;
              return (
                <div key={m.key} className="aw-col" style={{ "--aw": c } as React.CSSProperties}>
                  <Link href={href(m.slug)} className="aw no-underline">
                    <div className="aw-top"><span className="aw-no">{m.no}</span><span className="aw-kind">{m.no <= 2 ? "Tập thể" : "Cá nhân"}</span><span className="aw-arrow" aria-hidden>→</span></div>
                    <div className="aw-name">{m.award}</div>
                    {has ? (
                      <div className="aw-mid">
                        <Ring v={score ?? 0} size={68} stroke={7} color={c} track="var(--shell-line)"><b className="text-[15px]">{score === null ? "–" : fmt(score, 1)}</b></Ring>
                        <div className="min-w-0">
                          <div className="aw-n"><b>{s.n.toLocaleString("vi-VN")}</b> {s.unit}</div>
                          <div className="aw-sub">{s.avgLabel}</div>
                        </div>
                      </div>
                    ) : <div className="aw-empty">Đợt này chưa có phiếu</div>}
                    {s.p && s.p.total > 0 && (
                      <div className="aw-prog">
                        <div className="aw-bar"><span style={{ width: `${pct(s.p.FINALIZED, s.p.total)}%` }} /></div>
                        <div className="aw-prog-l"><span>Đã chốt</span><b>{s.p.FINALIZED}/{s.p.total}</b></div>
                      </div>
                    )}
                  </Link>
                  <Link href={href(m.slug)} className="aw-crit no-underline" title="Xem kết quả (có số liệu từng tiêu chí)">
                    <div className="aw-crit-head"><span>Tiêu chí chấm</span><span aria-hidden>→</span></div>
                    {cs.length ? (
                      <ol>{cs.map((x) => <li key={x.id}><b>{x.code}</b><CritLabel text={x.label} /></li>)}</ol>
                    ) : <p className="crit-none !m-0">{has ? "Mẫu phiếu không có tiêu chí chấm theo điểm." : "Đợt này chưa có phiếu."}</p>}
                  </Link>
                </div>
              );
            })}
            {extra.map((x, k) => {
              const no = MUC.length + 1 + k;
              return (
                <div key={x.id} className="aw-col" style={{ "--aw": accentOf(no) } as React.CSSProperties}>
                  <div className="aw">
                    <div className="aw-top"><span className="aw-no">{no}</span><span className="aw-kind">{x.kind === "TAP_THE" ? "Tập thể" : "Cá nhân"}</span>{admin && <span className="ml-auto"><AwardEditor periodId={pid!} award={x} mode="edit" /></span>}</div>
                    <div className="aw-name">{x.name}</div>
                    <div className="aw-empty">Chưa có phiếu chấm — bổ sung sau</div>
                  </div>
                  <div className="aw-crit">
                    <div className="aw-crit-head"><span>Tiêu chí chấm</span></div>
                    {x.criteria.length ? <ol>{x.criteria.map((c, i) => <li key={i}><b>{c.code}</b><CritLabel text={c.name} /></li>)}</ol> : <p className="crit-none !m-0">Chưa có tiêu chí.</p>}
                  </div>
                </div>
              );
            })}
            {admin && pid && <AwardEditor periodId={pid} mode="add" />}
          </div>
        </>
      )}
    </div>
  );
}
