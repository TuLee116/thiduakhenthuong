import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker, fmt, pct, sumProgress } from "../bao-cao/parts";
import type { Crit } from "../bao-cao/sections";
import { MUC } from "../bao-cao/muc";

/** Màu nhận diện từng giải (theo thứ tự, cố định) */
const ACCENT = ["#2563eb", "#0d9488", "#7c3aed", "#d97706"];

/**
 * Tổng quan (trang gốc):
 *  - dải tổng quan đợt: số đối tượng, % đã chốt toàn đợt, chờ duyệt
 *  - 5 thẻ giải (1–4 theo Kết quả đánh giá, 5. Giải khác — bổ sung sau); bấm thẻ → kết quả của giải
 *  - tiêu chí chấm từng giải (lưới 2 cột): điểm bình quân / tối đa, tỷ lệ đạt
 */
export async function OverviewView({ sp }: { sp: { periodId?: string } }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  const r = pid ? await periodReport(a, pid) : null;
  const scope = r ? (r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công`] : []), ...(r.units?.sites ?? []).map((s) => s.name), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ")) : "";
  const href = (slug: string) => `/bao-cao/${slug}?periodId=${pid}`;
  const sums = r ? MUC.map((m) => ({ m, s: m.summary(r), has: m.has(r), cs: m.criteria(r) })) : [];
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
        {r && (
          <div className="ov-kpis">
            <div className="ov-kpi"><span className="ov-kpi-v">{objects.toLocaleString("vi-VN")}</span><span className="ov-kpi-l">đối tượng được đánh giá</span></div>
            <div className="ov-kpi"><span className="ov-kpi-v">{(all.IN_REVIEW + all.PENDING_FINAL).toLocaleString("vi-VN")}</span><span className="ov-kpi-l">phiếu chờ duyệt<br /><small>BKS {all.IN_REVIEW} · Lãnh đạo {all.PENDING_FINAL}</small></span></div>
            <div className="ov-kpi ov-kpi-ring"><Ring v={done} size={76} stroke={8} color="#5eead4" track="rgba(255,255,255,.18)"><b>{done}%</b></Ring><span className="ov-kpi-l">đã chốt<br /><small>{all.FINALIZED}/{all.total} phiếu</small></span></div>
          </div>
        )}
      </section>

      {!r ? <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div> : (
        <>
          {/* 5 thẻ giải */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {sums.map(({ m, s, has }, i) => {
              const c = ACCENT[i % ACCENT.length];
              const score = s.avgNum;
              return (
                <Link key={m.key} href={href(m.slug)} className="aw no-underline" style={{ "--aw": c } as React.CSSProperties}>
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
              );
            })}
            <div className="aw aw-off" aria-disabled>
              <div className="aw-top"><span className="aw-no">5</span><span className="aw-kind">Khác</span></div>
              <div className="aw-name">Giải khác</div>
              <div className="aw-empty">Sẽ bổ sung sau</div>
            </div>
          </div>

          {/* Tiêu chí chấm từng giải */}
          <div className="grid gap-3 xl:grid-cols-2">
            {sums.map(({ m, s, has, cs }, i) => (
              <section key={m.key} className="crit-card" style={{ "--aw": ACCENT[i % ACCENT.length] } as React.CSSProperties}>
                <header className="crit-head">
                  <span className="aw-no">{m.no}</span>
                  <div className="min-w-0"><h2 className="crit-title">{m.award}</h2><span className="crit-sub">Tiêu chí chấm · bình quân {s.n.toLocaleString("vi-VN")} {s.unit}</span></div>
                  <Link href={href(m.slug)} className="crit-link no-underline">Xem kết quả →</Link>
                </header>
                {cs.length ? <CritList cs={cs} /> : <p className="crit-none">{has ? "Mẫu phiếu của đợt không có tiêu chí chấm theo điểm." : "Đợt này chưa có phiếu của giải."}</p>}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Vòng tròn tỷ lệ (0–100) */
function Ring({ v, size, stroke, color, track, children }: { v: number; size: number; stroke: number; color: string; track: string; children: React.ReactNode }) {
  const rr = (size - stroke) / 2, c = 2 * Math.PI * rr, f = Math.max(0, Math.min(100, v)) / 100;
  return (
    <span className="pring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={rr} fill="none" stroke={track} strokeWidth={stroke} />
        {f > 0 && <circle cx={size / 2} cy={size / 2} r={rr} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <span className="pring-in">{children}</span>
    </span>
  );
}

/** Danh sách tiêu chí: mã · tên · điểm BQ/tối đa · thanh tỷ lệ đạt */
function CritList({ cs }: { cs: Crit[] }) {
  const fixed = cs.every((c) => c.max !== null);
  const sumMax = fixed ? cs.reduce((t, c) => t + (c.max ?? 0), 0) : null;
  const sumScore = fixed && cs.every((c) => c.score !== null) ? cs.reduce((t, c) => t + (c.score ?? 0), 0) : null;
  return (
    <div>
      <ul className="crit-list">
        {cs.map((c) => (
          <li key={c.id} title={c.max === null && c.maxNote ? `Điểm tối đa khác nhau theo chức danh: ${c.maxNote}` : undefined}>
            <div className="crit-row">
              <span className="crit-code">{c.code}</span>
              <span className="crit-label">{c.label}</span>
              <span className="crit-score"><b>{fmt(c.score)}</b><small>/{c.max !== null ? fmt(c.max, 1) : c.maxNote ?? "—"}</small></span>
            </div>
            <div className="crit-bar-row">
              <span className="crit-bar">{c.rate !== null && <span style={{ width: `${Math.max(0, Math.min(100, c.rate))}%` }} />}</span>
              <span className="crit-rate">{c.rate !== null ? `${fmt(c.rate, 1)}%` : "Chưa có điểm"}</span>
            </div>
          </li>
        ))}
      </ul>
      {sumMax !== null && <div className="crit-total"><span>Tổng điểm bình quân</span><span><b>{fmt(sumScore)}</b><small>/{fmt(sumMax, 1)}</small></span></div>}
    </div>
  );
}
