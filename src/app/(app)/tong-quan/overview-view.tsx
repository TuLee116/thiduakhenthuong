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
                    <div className="aw-top"><span className="aw-name">{m.award}</span><span className="aw-arrow" aria-hidden>→</span></div>
                    {has ? (
                      <div className="aw-mid">
                        <Ring v={score ?? 0} size={68} stroke={7} color={c} track="var(--shell-line)"><b className="text-[15px]">{score === null ? "–" : fmt(score, 1)}</b></Ring>
                        <div className="min-w-0">
                          <div className="aw-n"><b>{s.n.toLocaleString("vi-VN")}</b> {s.unit}</div>
                          <div className="aw-sub">{r?.all ? s.avgLabel : "Điểm bạn chấm (bình quân)"}</div>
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
                    <div className="aw-top"><span className="aw-name">{x.name}</span>{admin && <span className="ml-auto"><AwardEditor periodId={pid!} award={x} mode="edit" /></span>}</div>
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
          {r.all && <TopUnits r={r} allow={allow} />}
        </>
      )}
    </div>
  );
}

type Lead = { id: string; name: string; code?: string; total: number; unit: string; cls: string | null; href: string; tcs: { code: string; name: string; v: number | null; max: number }[]; stats: { l: string; v: string; sub?: string }[] };
const num = (v: unknown) => (typeof v === "number" ? v : null);
const ty = (v: unknown) => (num(v) === null ? "—" : fmt(num(v), 1));

/**
 * Đơn vị dẫn đầu — dựa trên khối "DẪN ĐẦU" của sheet 1. Dashboard (file Excel), trình bày hiện đại:
 * đầu thẻ navy (huy chương hạng 1, tên, xếp loại, vòng tổng điểm) · thanh điểm từng tiêu chí · ô số liệu sản lượng.
 * Mỗi giải tập thể 1 thẻ, 1 đơn vị hạng 1. Chỉ người xem toàn công ty.
 */
export function TopUnits({ r, allow }: { r: NonNullable<Awaited<ReturnType<typeof periodReport>>>; allow: string[] }) {
  const on = (slug: string) => MUC.some((m) => m.slug === slug && allow.includes(m.key));
  const cards: { no: number; kind: string; lead: Lead | null; tie: number }[] = [];
  if (r.site && on("cum-cong-trinh")) {
    const sc = r.site.rows.filter((x) => x.a !== null).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999) || (y.a ?? 0) - (x.a ?? 0));
    const w = r.site.weights;
    const x = sc[0];
    const done = x && num(x.plan) && num(x.actualSL) !== null ? ((x.actualSL as number) / (x.plan as number)) * 100 : null;
    cards.push({ no: 1, kind: "Cụm công trình", tie: x ? sc.filter((y) => y.a === x.a).length : 0, lead: x ? { id: x.id, name: x.snapshot.name.replace(/^Cụm\s+/i, ""), code: x.snapshot.code, total: x.a as number, unit: "điểm", cls: x.classification, href: `/kpi-cum/${x.id}`,
      tcs: [
        { code: "Tiêu chí 01", name: "Theo sản lượng", v: num(x.h), max: w.tc1 },
        { code: "Tiêu chí 02", name: "Theo biên bản phạt của CĐT", v: num(x.i), max: w.tc2 },
        { code: "Tiêu chí 03", name: "An toàn – Chất lượng – Tiến độ – Hiệu quả", v: num(x.j), max: w.tc3 },
      ],
      stats: [
        { l: "SL thực hiện", v: ty(x.actualSL), sub: "tỷ đồng" },
        { l: "SL cam kết", v: ty(x.plan), sub: "tỷ đồng" },
        { l: "Hoàn thành", v: done === null ? "—" : `${fmt(done, 1)}%`, sub: "so với cam kết" },
        { l: "Tỷ lệ phạt", sub: "trên sản lượng", v: num(x.penaltyRate) === null ? "—" : `${fmt((x.penaltyRate as number) * 100, 3)}%` },
      ] } : null });
  }
  if (on("phong-ban") && r.block) {
    const parts = r.block.parts ?? [];
    const sc = r.block.rows.filter((x) => !x.pending && x.total !== null).sort((x, y) => (y.total ?? 0) - (x.total ?? 0));
    const x = sc[0];
    cards.push({ no: 2, kind: "Phòng ban", tie: x ? sc.filter((y) => y.total === x.total).length : 0, lead: x ? { id: x.id, name: x.snapshot.name, code: x.snapshot.code, total: x.total as number, unit: "điểm", cls: x.result, href: `/kpi-khoi/${x.id}`,
      tcs: parts.map((p) => ({ code: `Tiêu chí ${String(p.no).padStart(2, "0")}`, name: p.name.replace(/^Tiêu chí \d+\s*[–-]\s*/, ""), v: num(x.parts?.[p.no]), max: p.weight })), stats: [] } : null });
  } else if (on("phong-ban") && r.essayUnit) {
    const sc = r.essayUnit.rows.filter((x) => x.percent !== null).sort((x, y) => (y.percent ?? 0) - (x.percent ?? 0));
    const x = sc[0];
    cards.push({ no: 2, kind: "Phòng ban", tie: x ? sc.filter((y) => y.percent === x.percent).length : 0, lead: x ? { id: x.id, name: x.snapshot.name, total: x.percent as number, unit: "%", cls: x.classification, href: `/phieu-tu-luan/${x.id}`, tcs: [],
      stats: [{ l: "Điểm đạt", v: x.max && x.total !== null ? `${fmt(x.total, 1)} / ${fmt(x.max, 0)}` : "—" }] } : null });
  }
  if (!cards.length) return null;
  return (
    <section className="ld-wrap">
      <div className="ld-title"><span className="ld-title-ic" aria-hidden>🏆</span>Đơn vị dẫn đầu</div>
      <div className="ld-grid">
        {cards.map((c) => c.lead ? (
          <Link key={c.no} href={c.lead.href} className="ld no-underline" title="Mở phiếu chi tiết">
            <div className="ld-head">
              <div className="ld-medal" aria-label="Hạng 1"><span>1</span></div>
              <div className="ld-id">
                <div className="ld-eyebrow">★ Hạng 1 · {c.kind}</div>
                <div className="ld-name">{c.lead.name}</div>
                <div className="ld-tags">{c.lead.cls && <span className="ld-cls">{c.lead.cls}</span>}{c.lead.code && <span className="ld-code">{c.lead.code}</span>}{c.tie > 1 && <span className="ld-code">Đồng điểm {c.tie} đơn vị</span>}</div>
              </div>
              <Ring v={c.lead.total} size={104} stroke={9} color="url(#ld-gold)" track="rgba(255,255,255,.14)">
                <b className="ld-score">{fmt(c.lead.total, 1)}</b><small className="ld-score-u">/ 100 {c.lead.unit}</small>
              </Ring>
            </div>
            {c.lead.tcs.length > 0 && <div className="ld-tcs">{c.lead.tcs.map((t) => {
              const f = t.v === null || !t.max ? 0 : Math.max(0, Math.min(100, (t.v / t.max) * 100));
              return (
                <div key={t.code} className="ld-tc">
                  <div className="ld-tc-top"><span><b>{t.code}</b> {t.name}</span><em>{fmt(t.v, 1)}<small> / {fmt(t.max, 0)}</small></em></div>
                  <div className="ld-bar"><span style={{ width: `${f}%` }} className={f >= 99.9 ? "is-full" : ""} /></div>
                </div>
              );
            })}</div>}
            {c.lead.stats.length > 0 && <div className="ld-stats">{c.lead.stats.map((x) => <div key={x.l} className="ld-stat"><span>{x.l}</span><b>{x.v}</b><small>{x.sub ?? "\u00a0"}</small></div>)}</div>}
            <div className="ld-foot">Xem phiếu chi tiết →</div>
          </Link>
        ) : (
          <div key={c.no} className="ld ld--empty"><div className="ld-eyebrow">{c.kind} dẫn đầu</div><p>Chưa có đơn vị được xếp hạng</p></div>
        ))}
      </div>
      <svg width="0" height="0" aria-hidden style={{ position: "absolute" }}><defs><linearGradient id="ld-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe08a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient></defs></svg>
    </section>
  );
}
