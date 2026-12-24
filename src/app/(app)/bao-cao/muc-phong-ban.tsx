/** Mục 2 — KQĐG Phòng ban: KPI tập thể Khối / Phòng / Ban (mẫu 7 Khối) + phiếu tự luận tập thể (nếu đợt dùng) */
import { Cols } from "@/components/cols";
import { ClassBar, ClassLabel, Rank, Score, StatusBadge, fmt, sumProgress } from "./parts";
import { HBarChart } from "./charts";
import { CritList, Panel } from "./visual";
import { Empty, SecHead, SheetLink, avg, natural, type Crit, type SecDef, type SecProps } from "./sections";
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

function Overview({ r }: SecProps) {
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

function Report({ r, pid, keep, order }: SecProps) {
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
  summary: (r) => ({ n: (r.block?.rows.length ?? 0) + (r.essayUnit?.rows.length ?? 0), unit: "khối / phòng ban", p: r.block || r.essayUnit ? sumProgress([r.block?.progress, r.essayUnit?.progress]) : null, ...(r.block?.rows.length ? { avgNum: r.block.totals.average ?? null, avgLabel: "Tổng điểm bình quân", extra: { v: r.block.totals.eligible ?? 0, l: (r.block.labels?.pass ?? "Được xét thi đua").toLowerCase(), sub: r.block.threshold ? `ngưỡng ${r.block.threshold} điểm` : undefined } } : { avgNum: avg(r.essayUnit?.rows.map((x) => x.percent) ?? []), avgLabel: "Tỷ lệ bình quân (%)" }) }),
  has: (r) => !!r.block || !!r.essayUnit, count: (r) => (r.block?.rows.length ?? 0) + (r.essayUnit?.rows.length ?? 0),
  Overview, Report,
};
