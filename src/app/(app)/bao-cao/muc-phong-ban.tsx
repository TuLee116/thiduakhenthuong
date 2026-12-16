/** Mục 4 — KQĐG Phòng ban: KPI tập thể Khối / Phòng / Ban (mẫu 7 Khối) + phiếu tự luận tập thể (nếu đợt dùng) */
import Link from "next/link";
import { Cols } from "@/components/cols";
import { ClassBar, ClassLabel, ProgressCard, Rank, Score, StatTile, StatusBadge, fmt, pct, sumProgress } from "./parts";
import { HBarChart } from "./charts";
import { Empty, SecHead, avg, tone, type SecDef, type SecProps } from "./sections";

const N = ({ v, d = 2, unit = "" }: { v: number | null | undefined; d?: number; unit?: string }) => (v === null || v === undefined ? <span className="text-[var(--shell-muted)]">—</span> : <span className="tabular-nums">{fmt(v, d)}{unit}</span>);
type Block = NonNullable<SecProps["r"]["block"]>;
const Result = ({ x }: { x: Block["rows"][number] }) =>
  x.pending ? <span className="text-[var(--shell-muted)]">Chưa đánh giá</span> : !x.result ? <span className="text-[var(--shell-muted)]">—</span>
    : <span className={x.eligible ? "font-semibold text-emerald-700" : "text-red-700"}>{x.result}</span>;

/** Mục 1 file Excel: điểm từng tiêu chí, tổng điểm, kết quả, xếp hạng */
function BlockTable({ b, rows, short = false }: { b: Block; rows: Block["rows"]; short?: boolean }) {
  const parts = b.parts ?? [];
  return (
    <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: `${(short ? 46 : 58) + parts.length * 9}rem` }}>
      <Cols w={["4rem", "16rem", ...parts.map(() => "9rem"), "8.5rem", "13rem", ...(short ? [] : ["12rem"])]} />
      <thead><tr><th>Hạng</th><th>Khối</th>{parts.map((p) => <th key={p.no} className="text-right" title={p.name}>Tiêu chí {String(p.no).padStart(2, "0")}<span className="th-sub">{p.name.replace(/^Tiêu chí \d+ – /, "")} (/{p.weight})</span></th>)}<th className="text-right">Tổng điểm<span className="th-sub">/100</span></th><th>Kết quả</th>{!short && <th>Trạng thái</th>}</tr></thead>
      <tbody>
        {rows.map((x) => (
          <tr key={x.id}>
            <td><Rank n={x.rank || null} /></td>
            <td><Link href={`/kpi-khoi/${x.id}`} className="row-link">{x.snapshot.name}</Link><div className="text-xs text-[var(--shell-muted)]">{x.snapshot.code}</div></td>
            {parts.map((p) => <td key={p.no} className="text-right font-semibold"><N v={x.parts?.[p.no]} /></td>)}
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
        <tbody>{rows.map((x) => <tr key={x.id}><td><Rank n={x.percent === null ? null : x.rank} /></td><td><Link href={`/phieu-tu-luan/${x.id}`} className="row-link">{x.snapshot.name}</Link></td><td className="text-right tabular-nums">{x.max && x.total !== null ? `${fmt(x.total)}/${x.max}` : "—"}</td><td><Score v={x.percent} d={1} unit="%" /></td><td><ClassLabel label={x.classification} /></td><td><StatusBadge s={x.status} /></td></tr>)}
          {!rows.length && <Empty cols={6} />}</tbody>
      </table></div>
    </div>
  );
}

function Overview({ r, pid }: SecProps) {
  const b = r.block;
  const p = sumProgress([b?.progress, r.essayUnit?.progress]);
  const done = b?.rows.filter((x) => !x.pending && x.total !== null) ?? [];
  const parts = (b?.parts ?? []).map((pp) => ({ id: String(pp.no), label: `TC ${String(pp.no).padStart(2, "0")} (/${pp.weight})`, v: avg((b?.rows ?? []).map((x) => (typeof x.parts?.[pp.no] === "number" && pp.weight ? (x.parts[pp.no] / pp.weight) * 100 : null))), cls: tone(avg((b?.rows ?? []).map((x) => (typeof x.parts?.[pp.no] === "number" && pp.weight ? (x.parts[pp.no] / pp.weight) * 100 : null)))) }));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Số Khối / phòng ban" value={(b?.rows.length ?? 0) + (r.essayUnit?.rows.length ?? 0)} sub={`${p.FINALIZED} đã chốt`} />
        <StatTile label="Đã chốt" value={`${pct(p.FINALIZED, p.total)}%`} sub={`BKS ${p.IN_REVIEW} · Lãnh đạo ${p.PENDING_FINAL}`} />
        <StatTile label="Tổng điểm bình quân" value={fmt(b?.totals.average ?? null, 1)} sub={`${done.length} Khối đã có kết quả`} />
        <StatTile label={b?.labels?.pass ?? "Được xét thi đua"} value={b?.totals.eligible ?? 0} sub={b?.threshold ? `ngưỡng ${b.threshold} điểm` : undefined} tone="ok" />
      </div>
      {b && (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            <section className="card space-y-3"><h3 className="!mb-0">Tỷ lệ đạt bình quân theo tiêu chí <span className="text-sm font-normal text-[var(--shell-muted)]">(% điểm tối đa)</span></h3><HBarChart rows={parts} unit="%" /></section>
            <section className="card space-y-3"><h3 className="!mb-0">Tổng điểm từng Khối</h3>{done.length ? <HBarChart rows={done.map((x) => ({ id: x.id, label: x.snapshot.name, v: x.total, cls: x.eligible ? "Tốt" : "Cần cải thiện" }))} /> : <p className="text-sm text-[var(--shell-muted)]">Chưa có Khối nào có kết quả.</p>}</section>
          </div>
          <section className="card space-y-2">
            <div className="flex items-center justify-between gap-2"><h3 className="!mb-0">Kết quả xét thi đua và xếp hạng</h3><Link href={`/bao-cao?periodId=${pid}&muc=pb`} className="text-xs font-semibold no-underline">Xem chi tiết →</Link></div>
            <BlockTable b={b} rows={b.rows} short />
          </section>
        </>
      )}
      {!b && r.essayUnit && <section className="card"><EssayUnit r={r} keep={() => true} /></section>}
    </div>
  );
}

function Report({ r, pid, keep }: SecProps) {
  const b = r.block;
  const rows = b?.rows.filter((x) => keep(x.status, x.snapshot.name, x.snapshot.code)) ?? [];
  return (
    <section className="card space-y-4">
      <SecHead title="4. KQĐG Phòng ban" sub="KPI tập thể Khối / Phòng / Ban" href={b ? `/kpi-khoi/tong-hop?periodId=${pid}` : undefined} />
      {b && (
        <>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,22rem)_1fr]"><ProgressCard title="Tiến độ 3 cấp" p={b.progress} /><div className="space-y-1 self-center text-xs text-[var(--shell-muted)]">
            <p>Tổng điểm (thang 100) = {(b.parts ?? []).map((p) => `${p.name.replace(/^Tiêu chí \d+ – /, "")} (${p.weight})`).join(" + ")}.</p>
            <p>Được xét thi đua từ {b.threshold ?? "—"} điểm · xếp hạng theo tổng điểm (bằng điểm cùng hạng) · Khối chưa đủ số liệu: Chưa đánh giá, không xếp hạng.</p>
            <p><b className="text-[var(--shell-ink)]">Đã đánh giá {b.rows.filter((x) => !x.pending && x.total !== null).length}/{b.rows.length}</b> · {b.labels?.pass ?? "Được xét"}: {b.totals.eligible} · Bình quân: {fmt(b.totals.average, 1)}</p>
          </div></div>
          <BlockTable b={b} rows={rows} />
          <VoteTable b={b} />
        </>
      )}
      <EssayUnit r={r} keep={keep} />
    </section>
  );
}

export const PHONG_BAN: SecDef = {
  key: "pb", no: 4, title: "KQĐG Phòng ban", slug: "phong-ban",
  has: (r) => !!r.block || !!r.essayUnit, count: (r) => (r.block?.rows.length ?? 0) + (r.essayUnit?.rows.length ?? 0),
  Overview, Report,
};
