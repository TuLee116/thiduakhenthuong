import { SubmitButton } from "@/components/submit-button";
import Form from "next/form";
import Link from "next/link";
import type { EvalStatus } from "@prisma/client";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { canOpen, POLICY_KEYS } from "@/server/services/access";
import { bksOverview } from "@/server/services/overview";
import { TARGET_LABEL, VOTE_STATUS, type RankRow } from "@/server/services/votes";
import { EVAL_STATUS, PERIOD_STATUS, fmtDate, fmtDateTime, fmtNum } from "@/lib/labels";

export const dynamic = "force-dynamic";

const ORDER: EvalStatus[] = ["DRAFT", "RETURNED", "IN_REVIEW", "PENDING_FINAL", "FINALIZED"];
const BAR: Record<EvalStatus, string> = {
  DRAFT: "bg-slate-300", RETURNED: "bg-amber-400", IN_REVIEW: "bg-blue-500", PENDING_FINAL: "bg-violet-500", FINALIZED: "bg-emerald-500",
};
type Counts = Record<EvalStatus, number> & { total: number; donePct: number };

function Bar({ c }: { c: Counts }) {
  if (!c.total) return <div className="h-2 rounded bg-slate-100" />;
  return (
    <div className="flex h-2 overflow-hidden rounded bg-slate-100" role="img" aria-label={ORDER.map((s) => `${EVAL_STATUS[s].label} ${c[s]}`).join(", ")}>
      {ORDER.map((s) => c[s] > 0 && <div key={s} className={BAR[s]} style={{ width: `${(c[s] / c.total) * 100}%` }} title={`${EVAL_STATUS[s].label}: ${c[s]}`} />)}
    </div>
  );
}

function Tile({ value, label, sub, children }: { value: string; label: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="card space-y-1">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="text-2xl font-semibold text-slate-900">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
      {children}
    </div>
  );
}

const StatusHead = () => <>{ORDER.map((s) => <th key={s} className="text-right">{EVAL_STATUS[s].label}</th>)}<th className="text-right">Tổng</th><th className="text-right">% chốt</th></>;
const StatusCells = ({ c }: { c: Counts }) => <>{ORDER.map((s) => <td key={s} className="text-right tabular-nums">{c[s] || "·"}</td>)}<td className="text-right font-medium tabular-nums">{c.total}</td><td className="text-right tabular-nums">{c.total ? `${fmtNum(c.donePct)}%` : "—"}</td></>;

function RankTable({ rows }: { rows: RankRow[] }) {
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr><th className="w-12 text-right">Hạng</th><th>Đơn vị</th><th className="text-right">Điểm TB</th><th className="text-right">Số phiếu</th><th className="hidden text-right sm:table-cell">Thấp nhất</th><th className="hidden text-right sm:table-cell">Cao nhất</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.targetId}>
              <td className="text-right font-semibold tabular-nums">{r.rank ?? "—"}</td>
              <td>{r.name}{r.group && <div className="text-xs text-slate-500">{r.group}</div>}</td>
              <td className="text-right font-semibold tabular-nums">{fmtNum(r.avg)}</td>
              <td className="text-right tabular-nums">{r.votes}</td>
              <td className="hidden text-right tabular-nums sm:table-cell">{fmtNum(r.min)}</td>
              <td className="hidden text-right tabular-nums sm:table-cell">{fmtNum(r.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ dot?: string }> }) {
  const a = await guard(requireActor());
  if (!(await canOpen(a, POLICY_KEYS.BKS)))
    return (
      <div className="card space-y-2">
        <h1>Không có quyền truy cập</h1>
        <p className="muted">Màn hình tổng hệ thống chỉ mở cho cấp bậc / chức vụ được phân quyền. Liên hệ quản trị nếu bạn cần truy cập.</p>
        <Link href="/tong-quan" className="btn btn-sm">Về trang tổng quan</Link>
      </div>
    );
  const d = await bksOverview(a, (await searchParams).dot);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>Màn hình tổng hệ thống</h1>
          <p className="muted">Số liệu toàn công ty, chỉ xem. Cập nhật theo thời gian thực.</p>
        </div>
        {d.periods.length > 0 && (
          <Form action="/bks" className="flex items-end gap-2">
            <label className="text-sm">
              <span className="label">Đợt xét</span>
              <select name="dot" className="input" defaultValue={d.period?.id}>
                {d.periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <SubmitButton className="btn">Xem</SubmitButton>
            <Link href={`/bks/don-doc${d.period ? `?dot=${d.period.id}` : ""}`} className="btn btn-primary no-underline">Đôn đốc →</Link>
          </Form>
        )}
      </div>

      {!d.period ? (
        <div className="card text-sm text-slate-500">Chưa có đợt xét nào được mở.</div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className={`badge ${PERIOD_STATUS[d.period.status].cls}`}>{PERIOD_STATUS[d.period.status].label}</span>
            <span>{fmtDate(d.period.startDate)} – {fmtDate(d.period.endDate)}</span>
            <span>· Hạn nộp {fmtDate(d.period.submitDeadline)}</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile value={`${fmtNum(d.individual.donePct)}%`} label="Hồ sơ cá nhân đã chốt" sub={`${d.individual.FINALIZED}/${d.individual.total} hồ sơ`}><Bar c={d.individual} /></Tile>
            <Tile value={`${fmtNum(d.department.donePct)}%`} label="Phiếu phòng ban đã chốt" sub={`${d.department.FINALIZED}/${d.department.total} phiếu`}><Bar c={d.department} /></Tile>
            <Tile value={`${d.users.changed}/${d.users.active}`} label="Tài khoản đã kích hoạt" sub={`${d.users.active ? fmtNum(Math.round((d.users.changed / d.users.active) * 1000) / 10) : 0}% đã đổi mật khẩu`} />
            <Tile value={d.vote ? `${d.vote.voted}/${d.vote.eligible}` : "—"} label="Bình chọn phòng/ban/khối" sub={d.vote ? VOTE_STATUS[d.vote.status].label : "Chưa tạo cho đợt này"} />
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-slate-600">
            {ORDER.map((s) => <span key={s} className="inline-flex items-center gap-1"><span className={`inline-block h-2 w-3 rounded ${BAR[s]}`} />{EVAL_STATUS[s].label}</span>)}
          </div>

          <section className="grid gap-3 md:grid-cols-2">
            {([["Văn phòng (VP)", d.office, "/danhgia/vp"], ["Công trình (CT)", d.cluster, "/danhgia/ct"]] as const).map(([l, c, href]) => (
              <div key={l} className="card space-y-2">
                <div className="flex items-baseline justify-between"><h2>{l}</h2><Link href={href} className="text-xs">Mở màn hình đánh giá →</Link></div>
                <div className="text-sm text-slate-600">{c.total} hồ sơ cá nhân · đã chốt {fmtNum(c.donePct)}%</div>
                <Bar c={c} />
                <div className="grid grid-cols-5 gap-1 text-center text-xs">
                  {ORDER.map((s) => <div key={s}><div className="font-semibold tabular-nums">{c[s]}</div><div className="text-slate-500">{EVAL_STATUS[s].label}</div></div>)}
                </div>
              </div>
            ))}
          </section>

          <section className="space-y-2">
            <h2>Tiến độ theo khối</h2>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Khối</th><th>Loại</th><StatusHead /><th className="w-40">Tiến độ</th></tr></thead>
                <tbody>
                  {d.blocks.flatMap((b) => [
                    <tr key={b.id + "i"}><td rowSpan={2} className="font-medium">{b.name}</td><td className="text-xs">Cá nhân</td><StatusCells c={b.individual} /><td className="align-middle"><Bar c={b.individual} /></td></tr>,
                    <tr key={b.id + "d"}><td className="text-xs">Phòng ban</td><StatusCells c={b.department} /><td className="align-middle"><Bar c={b.department} /></td></tr>,
                  ])}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h2>Tiến độ theo Văn phòng / Khu vực</h2>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Văn phòng / Khu vực</th><th>Cấp</th><StatusHead /><th className="w-40">Tiến độ</th></tr></thead>
                <tbody>
                  {d.locations.map((l) => (
                    <tr key={l.id}><td>{l.name}</td><td className="text-xs">{l.type === "CLUSTER" ? "CT" : "VP"}</td><StatusCells c={l.counts} /><td className="align-middle"><Bar c={l.counts} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="grid gap-3 md:grid-cols-2">
            {([["Xếp loại cá nhân (đã chốt)", d.classIndividual], ["Xếp loại phòng ban (đã chốt)", d.classDepartment]] as const).map(([l, rows]) => {
              const total = rows.reduce((s, r) => s + r.count, 0);
              return (
                <div key={l} className="card space-y-2">
                  <h2>{l}</h2>
                  {!total ? <p className="muted">Chưa có hồ sơ chốt.</p> : rows.map((r) => (
                    <div key={r.label} className="space-y-0.5 text-sm">
                      <div className="flex justify-between"><span>{r.label}</span><span className="tabular-nums">{r.count} · {fmtNum(Math.round((r.count / total) * 1000) / 10)}%</span></div>
                      <div className="h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-brand-600" style={{ width: `${(r.count / total) * 100}%` }} /></div>
                    </div>
                  ))}
                </div>
              );
            })}
          </section>

          <section className="space-y-2">
            <h2>Bình chọn phòng/ban/khối – xếp hạng</h2>
            {!d.vote ? (
              <div className="card text-sm text-slate-500">Đợt này chưa tạo cuộc bình chọn.</div>
            ) : !d.vote.results ? (
              <div className="card text-sm text-slate-600">
                <span className={`badge ${VOTE_STATUS[d.vote.status].cls}`}>{VOTE_STATUS[d.vote.status].label}</span>{" "}
                Đã nhận {d.vote.voted}/{d.vote.eligible} phiếu. Xếp hạng công bố sau khi đóng bình chọn (tránh ảnh hưởng người chưa bầu).
              </div>
            ) : (
              <>
                <p className="muted">{d.vote.name} · đóng lúc {fmtDateTime(d.vote.closedAt)} · {d.vote.results.ballots} phiếu · thang {d.vote.results.campaign.scoreMin}–{d.vote.results.campaign.scoreMax}. Đồng điểm trung bình thì đồng hạng.</p>
                <div className="grid gap-3 lg:grid-cols-2">
                  {(["BLOCK", "DEPARTMENT"] as const).map((t) => {
                    const rows = d.vote!.results!.rows.filter((r) => r.targetType === t);
                    return rows.length ? <div key={t} className="space-y-1"><h3>{TARGET_LABEL[t]}</h3><RankTable rows={rows} /></div> : null;
                  })}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
