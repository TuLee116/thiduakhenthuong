/** Mục 2 — KQĐG Phòng ban: KPI tập thể Khối / Phòng / Ban (mẫu 7 Khối) + phiếu tự luận tập thể (nếu đợt dùng) */
import { Cols } from "@/components/cols";
import { ClassBar, ClassLabel, Rank, Score, StatusBadge, fmt, sumProgress } from "./parts";
import { HBarChart } from "./charts";
import { CritList, Panel } from "./visual";
import { Empty, SecHead, SheetLink, avg, natural, type Crit, type SecDef, type SecProps } from "./sections";
import { getActor } from "@/lib/auth";
import { fmtDateTime } from "@/lib/labels";
import { ballotDetails } from "@/server/services/votes";
import type { PeriodReport } from "@/server/services/reports";

const N = ({ v, d = 2, unit = "" }: { v: number | null | undefined; d?: number; unit?: string }) => (v === null || v === undefined ? <span className="text-[var(--shell-muted)]">—</span> : <span className="tabular-nums">{fmt(v, d)}{unit}</span>);
type Block = NonNullable<SecProps["r"]["block"]>;
const Result = ({ x }: { x: Block["rows"][number] }) =>
  x.pending ? <span className="text-[var(--shell-muted)]">Chưa đánh giá</span> : !x.result ? <span className="text-[var(--shell-muted)]">—</span>
    : <span className={x.eligible ? "font-semibold text-emerald-700" : "text-red-700"}>{x.result}</span>;

/** Mục 1 file Excel: điểm từng tiêu chí, tổng điểm, kết quả, xếp hạng */
function BlockTable({ r, b, rows, short = false }: { r: PeriodReport; b: Block; rows: Block["rows"]; short?: boolean }) {
  const parts = b.parts ?? [];
  return (
    <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: `${(short ? 46 : 58) + parts.length * 9}rem` }}>
      <Cols w={["4rem", "16rem", ...parts.map(() => "9rem"), "8.5rem", "13rem", ...(short ? [] : ["12rem"])]} />
      <thead><tr><th>Hạng</th><th>Khối</th>{parts.map((p) => <th key={p.no} className={`text-right tc-h tc-h${Math.min(p.no, 3)}`} title={p.name}>Tiêu chí {String(p.no).padStart(2, "0")}<span className="th-sub">{p.name.replace(/^Tiêu chí \d+ – /, "")} (/{p.weight})</span></th>)}<th className="text-right tc-h tc-h0">Tổng điểm<span className="th-sub">/100</span></th><th>Kết quả</th>{!short && <th>Trạng thái</th>}</tr></thead>
      <tbody>
        {rows.map((x) => (
          <tr key={x.id}>
            <td><Rank n={x.rank || null} /></td>
            <td><SheetLink r={r} status={x.status} href={`/kpi-khoi/${x.id}`}>{x.snapshot.name}</SheetLink><div className="text-xs text-[var(--shell-muted)]">{x.snapshot.code}</div></td>
            {parts.map((p) => <td key={p.no} className={`text-right font-semibold tc-d${Math.min(p.no, 3)}`}><N v={x.parts?.[p.no]} /></td>)}
            <td><Score v={x.pending ? null : x.total} d={1} /></td><td><Result x={x} /></td>{!short && <td><StatusBadge s={x.status} /></td>}
          </tr>
        ))}
        {!rows.length && <Empty cols={(short ? 4 : 5) + parts.length} />}
      </tbody>
    </table></div>
  );
}

/** Mục 2 file Excel: Tiêu chí bình chọn của cán bộ điều hành */
function VoteTable({ b }: { b: Block }) {
  const rows = b.rows.filter((x) => x.bc);
  if (!rows.length) return null;
  const max = rows[0].bc!.max;
  return (
    <div className="space-y-2">
      <h3 className="!mb-0">Tiêu chí bình chọn – Đánh giá của cán bộ điều hành</h3>
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "52rem" }}>
        <Cols w={[null, "8rem", "7rem", "7rem", "8rem", "8rem", "11rem"]} />
        <thead><tr><th>Khối</th><th className="text-right">Số cán bộ<span className="th-sub">đã bình chọn</span></th><th className="text-right">Phiếu<span className="th-sub">Xuất sắc</span></th><th className="text-right">Phiếu<span className="th-sub">Tốt</span></th><th className="text-right">Tỷ lệ<span className="th-sub">quy đổi</span></th><th className="text-right">Điểm<span className="th-sub">/{max}</span></th><th>Tình trạng</th></tr></thead>
        <tbody>{rows.map((x) => (
          <tr key={x.id}>
            <td>{x.snapshot.name}</td>
            <td className="text-right"><N v={x.votes?.total} d={0} /></td><td className="text-right"><N v={x.votes?.xs} d={0} /></td><td className="text-right"><N v={x.votes?.tot} d={0} /></td>
            <td className="text-right"><N v={x.bc!.ratio === null ? null : x.bc!.ratio * 100} d={1} unit="%" /></td><td className="text-right font-semibold"><N v={x.bc!.points} /></td>
            <td className="text-sm">{x.votes && x.bc!.ratio !== null ? "Đã có số liệu" : <span className="text-[var(--shell-muted)]">Chưa nhập đủ</span>}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </div>
  );
}

/** Phiếu tự luận tập thể phòng ban (đợt dùng mẫu tự luận tập thể) */
function EssayUnit({ r, keep }: Pick<SecProps, "r" | "keep">) {
  const e = r.essayUnit;
  if (!e) return null;
  const rows = e.rows.filter((x) => keep(x.status, x.snapshot.name));
  return (
    <div className="space-y-2">
      <h3 className="!mb-0">Phiếu tự luận tập thể phòng ban <span className="font-normal text-[var(--shell-muted)]">· {rows.length}</span></h3>
      <ClassBar classes={e.classes} />
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "50rem" }}>
        <Cols w={["4rem", null, "7rem", "10rem", "9rem", "11rem"]} />
        <thead><tr><th>Hạng</th><th>Phòng ban</th><th className="text-right">Điểm</th><th className="text-right">Tỷ lệ</th><th>Xếp loại</th><th>Trạng thái</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.id}><td><Rank n={x.percent === null ? null : x.rank} /></td><td><SheetLink r={r} status={x.status} href={`/phieu-tu-luan/${x.id}`}>{x.snapshot.name}</SheetLink></td><td className="text-right tabular-nums">{x.max && x.total !== null ? `${fmt(x.total)}/${x.max}` : "—"}</td><td><Score v={x.percent} d={1} unit="%" /></td><td><ClassLabel label={x.classification} /></td><td><StatusBadge s={x.status} /></td></tr>)}
          {!rows.length && <Empty cols={6} />}</tbody>
      </table></div>
    </div>
  );
}

function criteria(r: PeriodReport): Crit[] {
  const b = r.block, e = r.essayUnit;
  // Không dùng KPI Khối → tiêu chí theo phiếu tự luận tập thể (các phần của mẫu)
  if (!b?.parts?.length || (!b.rows.length && e?.rows.length)) return (e?.sections ?? []).map((s, i) => {
    const score = avg(e!.rows.map((x) => x.sections?.[i] ?? null));
    return { id: `e${i}`, code: `Phần ${i + 1}`, label: s.title, max: s.max, score, rate: score !== null && s.max ? Math.round((score / s.max) * 1000) / 10 : null };
  });
  return (b.parts ?? []).map((pp) => {
    const score = avg(b.rows.filter((x) => !x.pending).map((x) => (typeof x.parts?.[pp.no] === "number" ? x.parts[pp.no] : null)));
    return { id: String(pp.no), code: `TC ${String(pp.no).padStart(2, "0")}`, label: pp.name.replace(/^Tiêu chí \d+ – /, ""), max: pp.weight, score, rate: score !== null && pp.weight ? Math.round((score / pp.weight) * 1000) / 10 : null };
  });
}

function Overview(p: SecProps) {
  if (p.r.blockVotes && !p.r.block) return null; // năm 2026: chỉ bảng số phiếu
  return <KpiOverview {...p} />;
}

function KpiOverview({ r }: SecProps) {
  const b = r.block;
  const done = b?.rows.filter((x) => !x.pending && x.total !== null) ?? [];
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Tiêu chí chấm" sub="điểm bình quân / tối đa · tỷ lệ đạt"><CritList cs={criteria(r)} /></Panel>
        {b && <Panel title="Tổng điểm từng Khối">{done.length ? <HBarChart rows={done.map((x) => ({ id: x.id, label: x.snapshot.name, v: x.total, cls: x.eligible ? "Tốt" : "Cần cải thiện" }))} /> : <p className="text-sm text-[var(--shell-muted)]">Chưa có Khối nào có kết quả.</p>}</Panel>}
        {!b && r.essayUnit && <Panel title="Tỷ lệ điểm từng phòng ban" sub="% điểm tối đa">{r.essayUnit.rows.some((x) => x.percent !== null) ? <HBarChart rows={r.essayUnit.rows.filter((x) => x.percent !== null).sort((x, y) => (y.percent ?? 0) - (x.percent ?? 0)).map((x) => ({ id: x.id, label: x.snapshot.name, v: x.percent, cls: x.classification }))} unit="%" /> : <p className="text-sm text-[var(--shell-muted)]">Chưa có điểm.</p>}</Panel>}
      </div>
    </div>
  );
}

/* ── Năm 2026: thống kê số phiếu bình chọn Xuất sắc / Tốt của cán bộ Ban điều hành (không quy đổi điểm, Lãnh đạo chốt) ── */
type Votes = NonNullable<PeriodReport["blockVotes"]>;
function VoteTally({ v }: { v: Votes }) {
  const max = Math.max(1, ...v.rows.map((x) => x.total));
  return (
    <section className="crit-card space-y-3">
      <SecHead title={`Số phiếu bình chọn${v.status === "OPEN" ? " · tạm tính" : ""}`} sub={`${v.name} · ${v.ballots}/${v.voters} người đã bình chọn · mỗi người chọn 1 Khối Xuất sắc + 1 Khối Tốt · không quy đổi điểm, Ban Lãnh đạo chốt kết quả`} />
      {v.status === "OPEN" && <div className="warn text-sm">Bình chọn đang mở — số phiếu tạm tính, còn thay đổi đến khi đóng bình chọn.</div>}
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "46rem" }}>
        <Cols w={["4rem", null, "8rem", "8rem", "8rem", "14rem"]} />
        <thead><tr><th className="text-center">#</th><th>Khối / Phòng ban</th><th className="text-right">Phiếu Xuất sắc</th><th className="text-right">Phiếu Tốt</th><th className="text-right">Tổng phiếu</th><th>Tỷ trọng</th></tr></thead>
        <tbody>{v.rows.map((x, i) => (
          <tr key={x.id}>
            <td className="text-center text-[var(--shell-muted)]">{i + 1}</td>
            <td className="font-semibold">{x.name}<div className="text-xs font-normal text-[var(--shell-muted)]">{x.code}</div></td>
            <td className="text-right text-base font-bold tabular-nums text-emerald-700">{x.xs}</td>
            <td className="text-right text-base font-bold tabular-nums text-sky-700">{x.tot}</td>
            <td className="text-right font-semibold tabular-nums">{x.total}</td>
            <td><span className="flex h-2.5 overflow-hidden rounded-full bg-[var(--shell-line)]"><i className="block h-full bg-emerald-600" style={{ width: `${(x.xs / max) * 100}%` }} /><i className="block h-full bg-sky-500" style={{ width: `${(x.tot / max) * 100}%` }} /></span></td>
          </tr>
        ))}</tbody>
        <tfoot><tr className="font-bold"><td /><td>Tổng cộng</td><td className="text-right tabular-nums">{v.xs}</td><td className="text-right tabular-nums">{v.tot}</td><td className="text-right tabular-nums">{v.xs + v.tot}</td><td /></tr></tfoot>
      </table></div>
    </section>
  );
}

/** Chi tiết phiếu — chỉ Ban Lãnh đạo và quản trị: từng đơn vị ai bầu · từng người bầu cho ai */
async function BallotDetails({ periodId, v }: { periodId: string; v: Votes }) {
  const a = await getActor();
  const rows = a && (await ballotDetails(a, periodId));
  if (!rows) return null;
  const names = (id: string, k: "xs" | "tot") => rows.filter((r) => r[k]?.id === id);
  const List = ({ xs }: { xs: typeof rows }) => (xs.length ? <ul className="space-y-1">{xs.map((r) => <li key={r.id}><b>{r.name}</b><div className="text-xs text-[var(--shell-muted)]">{r.title}</div></li>)}</ul> : <span className="text-[var(--shell-muted)]">—</span>);
  return (
    <section className="crit-card space-y-4">
      <SecHead title="Chi tiết phiếu bình chọn" sub={`Chỉ Ban Lãnh đạo và quản trị xem được · ${rows.length} phiếu đã gửi`} />
      {!rows.length ? <p className="text-sm text-[var(--shell-muted)]">Chưa có ai gửi phiếu bình chọn.</p> : <>
        <div className="tbl-wrap max-h-[70vh] overflow-auto"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "56rem" }}>
          <Cols w={["3.5rem", null, "16rem", "16rem", "11rem"]} />
          <thead><tr><th className="text-center">#</th><th>Người bình chọn</th><th>Xuất sắc</th><th>Tốt</th><th>Gửi lúc</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.id}><td className="text-center text-[var(--shell-muted)]">{i + 1}</td><td><b>{r.name}</b><div className="text-xs text-[var(--shell-muted)]">{r.title}</div></td>
              {(["xs", "tot"] as const).map((k) => <td key={k} className={`font-semibold ${k === "xs" ? "text-emerald-700" : "text-sky-700"}`}>{r[k]?.name ?? "—"}{r[k]?.comment && <div className="text-xs font-normal text-[var(--shell-muted)]">{r[k]!.comment}</div>}</td>)}
              <td className="text-xs">{fmtDateTime(r.submittedAt)}</td></tr>
          ))}</tbody>
        </table></div>
        {/* Thu gọn sẵn: bảng dài khi đông người bầu */}
        <details>
          <summary className="cursor-pointer text-sm font-bold">Xem theo đơn vị: ai đã chọn</summary>
          <div className="mt-2">
        <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "46rem" }}>
          <Cols w={["16rem", null, null]} />
          <thead><tr><th>Khối / Phòng ban</th><th>Chọn Xuất sắc</th><th>Chọn Tốt</th></tr></thead>
          <tbody>{v.rows.map((x) => <tr key={x.id} className="align-top"><td className="font-semibold">{x.name}<div className="text-xs font-normal text-[var(--shell-muted)]">{x.xs} Xuất sắc · {x.tot} Tốt</div></td><td><List xs={names(x.id, "xs")} /></td><td><List xs={names(x.id, "tot")} /></td></tr>)}</tbody>
        </table></div>
          </div>
        </details>
      </>}
    </section>
  );
}

function Report(props: SecProps) {
  if (props.r.blockVotes && !props.r.block) return <div className="space-y-4"><VoteTally v={props.r.blockVotes} /><BallotDetails periodId={props.r.period.id} v={props.r.blockVotes} /></div>;
  return <KpiReport {...props} />;
}

function KpiReport({ r, pid, keep, order }: SecProps) {
  const b = r.block;
  const key = (x: { snapshot: { code?: string | null; key?: string | null } }) => x.snapshot.key ?? x.snapshot.code ?? "";
  const rows = (b?.rows.filter((x) => keep(x.status, x.snapshot.name, x.snapshot.code)) ?? [])
    .sort((x, y) => (order === "list" ? natural(key(x), key(y)) : (x.rank || 99) - (y.rank || 99) || natural(key(x), key(y))));
  return (
    <section className="crit-card space-y-4">
      <SecHead title="Bảng kết quả chi tiết" sub="KPI tập thể Khối / Phòng / Ban" href={b ? `/kpi-khoi/tong-hop?periodId=${pid}` : undefined} />
      {b && (
        <>
          <BlockTable r={r} b={b} rows={rows} />
          <VoteTable b={b} />
        </>
      )}
      <EssayUnit r={r} keep={keep} />
    </section>
  );
}

export const PHONG_BAN: SecDef = {
  key: "pb", no: 2, title: "Giải Tập thể Khối Phòng/Ban", slug: "phong-ban", award: "Giải Tập thể Khối Phòng/Ban", criteria,
  summary: (r) => (r.blockVotes && !r.block ? { n: r.blockVotes.rows.length, unit: "khối / phòng ban", p: null, avgNum: r.blockVotes.voters ? Math.round((r.blockVotes.ballots / r.blockVotes.voters) * 100) : null, avgLabel: `Đã bình chọn (%) · ${r.blockVotes.ballots}/${r.blockVotes.voters}`, avgFixed: true, extra: { v: r.blockVotes.xs, l: "phiếu Xuất sắc", sub: `${r.blockVotes.tot} phiếu Tốt${r.blockVotes.status === "OPEN" ? " · tạm tính" : ""}` } } : { n: (r.block?.rows.length ?? 0) + (r.essayUnit?.rows.length ?? 0), unit: "khối / phòng ban", p: r.block || r.essayUnit ? sumProgress([r.block?.progress, r.essayUnit?.progress]) : null, ...(r.block?.rows.length ? { avgNum: r.block.totals.average ?? null, avgLabel: "Tổng điểm bình quân", extra: { v: r.block.totals.eligible ?? 0, l: (r.block.labels?.pass ?? "Được xét thi đua").toLowerCase(), sub: r.block.threshold ? `ngưỡng ${r.block.threshold} điểm` : undefined } } : { avgNum: avg(r.essayUnit?.rows.map((x) => x.percent) ?? []), avgLabel: "Tỷ lệ bình quân (%)" }) }),
  has: (r) => !!r.block || !!r.essayUnit || !!r.blockVotes, count: (r) => (r.block?.rows.length ?? 0) + (r.essayUnit?.rows.length ?? 0) + (r.block ? 0 : r.blockVotes?.rows.length ?? 0),
  Overview, Report,
};
