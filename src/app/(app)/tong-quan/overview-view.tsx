import Link from "next/link";
import { lateText, lateWork } from "@/server/services/overdue";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { fmtDate, PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview, mucFor } from "@/server/services/access";
import { fallbackHome } from "@/server/services/account-scope";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker, fmt, pct, sumProgress } from "../bao-cao/parts";
import { CritLabel, KpiRow, Ring, accentOf } from "../bao-cao/visual";
import { MAIN_AWARDS, otherAwardCounts, otherAwardTitles } from "@/server/services/other-awards";
import { awardTitles } from "@/server/services/award-titles";
import { MUC } from "../bao-cao/muc";
import { bchWeightTable } from "@/server/services/bch-kpi";
import { BchWeights } from "../kpi-bch/weights";

/**
 * Tổng quan (trang gốc):
 *  - dải tổng quan đợt: số đối tượng, % đã chốt toàn đợt, chờ duyệt
 *  - thẻ giải 1–4 (theo Kết quả đánh giá) + Giải cá nhân khác (danh hiệu phụ trong BTH Cấp 1 — bấm → BTH gộp); bấm thẻ → kết quả của giải
 *  - mỗi giải 1 cột: thẻ giải + tên các tiêu chí chấm (số liệu xem ở Kết quả đánh giá)
 */
export async function OverviewView({ sp }: { sp: { periodId?: string } }) {
  const a = await guard(requireActor());
  const [see, periods, allow] = await Promise.all([canSeeOverview(a), reportPeriods(a), mucFor(a)]);
  if (!see) redirect(await fallbackHome(a));
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  // Báo cáo, mục được xem, giải bổ sung, trọng số: tải song song
  const [r, others, counts, weights, titles, late] = await Promise.all([pid ? periodReport(a, pid) : null, otherAwardTitles(), pid ? otherAwardCounts(pid) : ({} as Record<string, number>), allow.includes("ct") ? bchWeightTable() : null, awardTitles(), lateWork(a, false)]);
  // Giải Cá nhân Khối Phòng/Ban theo BTH (không phiếu chấm): thống kê 2 danh hiệu chính thay cho tiêu chí chấm
  const mainTitles = titles.filter((t) => MAIN_AWARDS.includes(t.code));
  const vpCount = (code: string) => r?.officeNom?.rows.filter((x) => x.awardCode === code).length ?? 0;
  const scope = r?.all ? "Toàn công ty" : "Phiếu bạn được giao chấm";
  // Giải cá nhân khác: danh hiệu phụ Cấp 1 chọn trong BTH — chỉ người xem toàn bộ (Cấp 1 không thấy BTH đơn vị khác)
  const other = r?.all ? others.filter((t) => t.active || counts[t.code]) : [];
  const otherN = Object.values(counts).reduce((t, n) => t + n, 0);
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
          <h1 className="ov-title">{r?.period.name ?? "Chưa có đợt xét"}</h1>
          {r && <p className="ov-meta"><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b>{scope}</b></span></p>}
          {periods.length > 1 && pid && <div className="mt-3"><PeriodPicker periods={periods} value={pid} action="/tong-quan" /></div>}
        </div>
      </section>
      {late.map((x) => (
        <details key={x.period} className="warn text-sm">
          <summary className="cursor-pointer"><b>Quá hạn nộp {x.days} ngày</b> (hạn {fmtDate(x.deadline)}) · {x.period}: còn <b>{x.people.length} người đánh giá</b> chưa gửi — bấm xem</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">{x.people.map((p) => <li key={p.id}><b>{p.name}</b>: {lateText(p)}</li>)}</ul>
        </details>
      ))}
      {r && <KpiRow kpis={[
        { v: objects.toLocaleString("vi-VN"), l: "Đối tượng được đánh giá", icon: "people", tone: "accent" },
        { v: (all.IN_REVIEW + all.PENDING_FINAL).toLocaleString("vi-VN"), l: "Phiếu chờ duyệt", sub: `BKS ${all.IN_REVIEW} · Lãnh đạo ${all.PENDING_FINAL}`, icon: "clock", tone: "amber" },
        { v: `${done}%`, ring: done, l: "Đã chốt", sub: `${all.FINALIZED}/${all.total} phiếu`, tone: "green" },
      ]} />}

      {!r ? <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div> : (
        <>
          {/* Mỗi giải 1 cột dọc: thẻ giải (số liệu chính) + danh sách tiêu chí chấm (chỉ tên — bấm vào xem kết quả có số liệu) */}
          <div className="aw-grid" style={{ "--n": sums.length + (other.length ? 1 : 0) } as React.CSSProperties}>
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
                  <div className="aw-crit-wrap">
                  {m.key === "pb" && r?.blockVotes && !r.block ? (
                    <Link href={href(m.slug)} className="aw-crit no-underline" title="Xem bảng số phiếu bình chọn">
                      <div className="aw-crit-head"><span>Số phiếu bình chọn{r.blockVotes.status === "OPEN" ? " · tạm tính" : ""}</span><span aria-hidden>→</span></div>
                      {/* Chỉ tổng số phiếu — chi tiết từng Khối xem ở Kết quả */}
                      <ol>
                        <li className="aw-li"><b>XS</b><CritLabel text="Phiếu Xuất sắc" /><em className="aw-pt text-emerald-700">{r.blockVotes.xs}<small> phiếu</small></em></li>
                        <li className="aw-li"><b>Tốt</b><CritLabel text="Phiếu Tốt" /><em className="aw-pt text-sky-700">{r.blockVotes.tot}<small> phiếu</small></em></li>
                      </ol>
                    </Link>
                  ) : m.key === "vp" && !cs.length && r?.officeNom ? (
                    <Link href={href(m.slug)} className="aw-crit no-underline" title="Xem danh sách đề xuất">
                      <div className="aw-crit-head"><span>Danh hiệu</span><span aria-hidden>→</span></div>
                      <ol>{mainTitles.map((t, k) => <li key={t.code} className="aw-li"><b>{k + 1}</b><CritLabel text={t.name} /><em className="aw-pt" title="Số người được đề xuất">{vpCount(t.code)}<small> người</small></em></li>)}</ol>
                    </Link>
                  ) : <Link href={href(m.slug)} className={`aw-crit no-underline ${m.key === "ct" && weights ? "aw-crit--wt" : ""}`} title="Xem kết quả (có số liệu từng tiêu chí)">
                    <div className="aw-crit-head"><span>Tiêu chí chấm</span><span aria-hidden>→</span></div>
                    {cs.length ? (
                      <>
                        <ol>{cs.map((x) => <li key={x.id} className="aw-li"><b>{x.code}</b><CritLabel text={x.label} /><em className="aw-pt" title="Điểm tối đa của tiêu chí">{x.max !== null ? <>{fmt(x.max, 1)}<small>đ</small></> : x.maxNote ? <>{x.maxNote}<small>đ</small></> : "—"}</em></li>)}</ol>
                        {!(m.key === "ct" && weights) && <CritSplit cs={cs} />}
                      </>
                    ) : <p className="crit-none !m-0">{has ? "Mẫu phiếu không có tiêu chí chấm theo điểm." : "Đợt này chưa có phiếu."}</p>}
                  </Link>}
                  {/* Giải Cá nhân Công trình: thẻ Trọng số 4 nhóm tiêu chí (bấm → bảng giữa màn hình) */}
                  {m.key === "ct" && weights && <div className="aw-wt-slot"><BchWeights data={weights} card /></div>}
                  </div>
                </div>
              );
            })}
            {other.length > 0 && (
              <div className="aw-col" style={{ "--aw": accentOf(MUC.length + 1) } as React.CSSProperties}>
                <Link href={`/tong-quan/giai-khac?periodId=${pid}`} className="aw no-underline">
                  <div className="aw-top"><span className="aw-name">Giải cá nhân khác</span><span className="aw-arrow" aria-hidden>→</span></div>
                  <div className="aw-mid">
                    <div className="min-w-0">
                      <div className="aw-n"><b>{otherN.toLocaleString("vi-VN")}</b> lượt đề xuất</div>
                      <div className="aw-sub">Tự gom từ BTH đề xuất của Cấp 1</div>
                    </div>
                  </div>
                </Link>
                <Link href={`/tong-quan/giai-khac?periodId=${pid}`} className="aw-crit no-underline" title="Xem BTH Giải cá nhân khác">
                  <div className="aw-crit-head"><span>Danh hiệu</span><span aria-hidden>→</span></div>
                  <ol>{other.map((t, k) => <li key={t.code} className="aw-li"><b>{k + 1}</b><CritLabel text={t.name} /><em className="aw-pt" title="Số người được đề xuất">{counts[t.code] ?? 0}<small> người</small></em></li>)}</ol>
                </Link>
              </div>
            )}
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
  /** Mỗi loại: 3 đơn vị dẫn đầu (hạng 1, 2, 3 — đồng điểm thì đồng hạng) */
  const groups: { key: string; kind: string; items: { rank: number; lead: Lead }[] }[] = [];
  const top2 = <T,>(sc: T[], score: (x: T) => number) => sc.slice(0, 3).map((x) => ({ x, rank: 1 + sc.filter((y) => score(y) > score(x)).length }));
  if (r.site && on("cum-cong-trinh")) {
    const sc = r.site.rows.filter((x) => x.a !== null).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999) || (y.a ?? 0) - (x.a ?? 0));
    const w = r.site.weights;
    groups.push({ key: "cum", kind: "Cụm công trình", items: top2(sc, (x) => x.a as number).map(({ x, rank }) => {
      const done = num(x.plan) && num(x.actualSL) !== null ? ((x.actualSL as number) / (x.plan as number)) * 100 : null;
      return { rank, lead: { id: x.id, name: x.snapshot.name.replace(/^Cụm\s+/i, ""), code: x.snapshot.code, total: x.a as number, unit: "điểm", cls: x.classification, href: `/kpi-cum/${x.id}`,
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
        ] } };
    }) });
  }
  if (on("phong-ban") && r.block) {
    const parts = r.block.parts ?? [];
    const sc = r.block.rows.filter((x) => !x.pending && x.total !== null).sort((x, y) => (y.total ?? 0) - (x.total ?? 0));
    groups.push({ key: "pb", kind: "Phòng ban", items: top2(sc, (x) => x.total as number).map(({ x, rank }) => ({ rank, lead: { id: x.id, name: x.snapshot.name, code: x.snapshot.code, total: x.total as number, unit: "điểm", cls: x.result, href: `/kpi-khoi/${x.id}`,
      tcs: parts.map((p) => ({ code: `Tiêu chí ${String(p.no).padStart(2, "0")}`, name: p.name.replace(/^Tiêu chí \d+\s*[–-]\s*/, ""), v: num(x.parts?.[p.no]), max: p.weight })), stats: [] } })) });
  } else if (on("phong-ban") && r.essayUnit) {
    const sc = r.essayUnit.rows.filter((x) => x.percent !== null).sort((x, y) => (y.percent ?? 0) - (x.percent ?? 0));
    groups.push({ key: "pb", kind: "Phòng ban", items: top2(sc, (x) => x.percent as number).map(({ x, rank }) => ({ rank, lead: { id: x.id, name: x.snapshot.name, total: x.percent as number, unit: "%", cls: x.classification, href: `/phieu-tu-luan/${x.id}`, tcs: [],
      stats: [{ l: "Điểm đạt", v: x.max && x.total !== null ? `${fmt(x.total, 1)} / ${fmt(x.max, 0)}` : "—" }] } })) });
  }
  if (!groups.length) return null;
  const card = (kind: string, rank: number, lead: Lead) => (
    <Link key={lead.id} href={lead.href} className={`ld no-underline ${rank === 2 ? "ld--r2" : rank >= 3 ? "ld--r3" : ""}`} title="Mở phiếu chi tiết">
      <div className="ld-head">
        <div className="ld-medal" aria-label={`Hạng ${rank}`}><span>{rank}</span></div>
        <div className="ld-id">
          <div className="ld-eyebrow">★ Hạng {rank} · {kind}</div>
          <div className="ld-name">{lead.name}</div>
          <div className="ld-tags">{lead.cls && <span className="ld-cls">{lead.cls}</span>}{lead.code && <span className="ld-code">{lead.code}</span>}</div>
        </div>
        <Ring v={lead.total} size={104} stroke={9} color={rank === 1 ? "url(#ld-gold)" : rank === 2 ? "url(#ld-silver)" : "url(#ld-bronze)"} track="rgba(255,255,255,.14)">
          <b className="ld-score">{fmt(lead.total, 1)}</b><small className="ld-score-u">/ 100 {lead.unit}</small>
        </Ring>
      </div>
      {lead.tcs.length > 0 && <div className="ld-tcs">{lead.tcs.map((t) => {
        const f = t.v === null || !t.max ? 0 : Math.max(0, Math.min(100, (t.v / t.max) * 100));
        return (
          <div key={t.code} className="ld-tc">
            <div className="ld-tc-top"><span><b>{t.code}</b> {t.name}</span><em>{fmt(t.v, 1)}<small> / {fmt(t.max, 0)}</small></em></div>
            <div className="ld-bar"><span style={{ width: `${f}%` }} className={f >= 99.9 ? "is-full" : ""} /></div>
          </div>
        );
      })}</div>}
      {lead.stats.length > 0 && <div className="ld-stats">{lead.stats.map((x) => <div key={x.l} className="ld-stat"><span>{x.l}</span><b>{x.v}</b><small>{x.sub ?? "\u00a0"}</small></div>)}</div>}
      <div className="ld-foot">Xem phiếu chi tiết →</div>
    </Link>
  );
  return (
    <section className="ld-wrap">
      <div className="ld-title"><span className="ld-title-ic" aria-hidden>🏆</span>Đơn vị dẫn đầu</div>
      {groups.map((g) => (
        <div key={g.key} className="ld-group">
          <div className="ld-group-h">{g.kind} dẫn đầu</div>
          <div className="ld-grid">
            {g.items.map((x) => card(g.kind, x.rank, x.lead))}
            {Array.from({ length: Math.max(0, 3 - g.items.length) }, (_, k) => <div key={`e${k}`} className="ld ld--empty"><div className="ld-eyebrow">Hạng {g.items.length + k + 1} · {g.kind}</div><p>Chưa có đơn vị được xếp hạng</p></div>)}
          </div>
        </div>
      ))}
      <svg width="0" height="0" aria-hidden style={{ position: "absolute" }}><defs>
        <linearGradient id="ld-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe08a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
        <linearGradient id="ld-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f8fafc" /><stop offset="1" stopColor="#94a3b8" /></linearGradient>
        <linearGradient id="ld-bronze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e8b08c" /><stop offset="1" stopColor="#8a3f1c" /></linearGradient>
      </defs></svg>
    </section>
  );
}

/** Phân bổ điểm: thanh xếp đoạn theo điểm tối đa từng tiêu chí + tổng (để Lãnh đạo thấy tỷ trọng). Điểm khác nhau theo chức danh → ghi chú */
function CritSplit({ cs }: { cs: { id: string; code: string; max: number | null; maxNote?: string }[] }) {
  if (cs.some((x) => x.max === null)) return cs.some((x) => x.maxNote) ? <p className="aw-split-note">Điểm tối đa từng nhóm khác nhau theo chức danh (tổng 100 điểm)</p> : null;
  const total = cs.reduce((t, x) => t + (x.max ?? 0), 0);
  if (!total) return null;
  return (
    <div className="aw-split" aria-label={`Phân bổ điểm: ${cs.map((x) => `${x.code} ${fmt(x.max, 1)}`).join(", ")} — tổng ${fmt(total, 1)}`}>
      <div className="aw-split-h"><span>Phân bổ điểm</span><b>Tổng {fmt(total, 1)} điểm</b></div>
      <div className="aw-split-bar">{cs.map((x, i) => (
        <span key={x.id} style={{ width: `${((x.max ?? 0) / total) * 100}%`, opacity: 1 - (i / Math.max(1, cs.length)) * 0.55 }} title={`${x.code}: ${fmt(x.max, 1)} điểm (${Math.round(((x.max ?? 0) / total) * 100)}%)`}>
          {((x.max ?? 0) / total) * 100 >= 12 ? `${Math.round(((x.max ?? 0) / total) * 100)}%` : ""}
        </span>
      ))}</div>
    </div>
  );
}
