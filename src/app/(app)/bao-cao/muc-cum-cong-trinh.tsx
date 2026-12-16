/** Mục 3 — KQĐG Cụm công trình (KPI tập thể cụm, mẫu V8): như "Mục 1. Kết quả xét thi đua và xếp hạng" của file Excel */
import Link from "next/link";
import { Cols } from "@/components/cols";
import { ClassBar, ClassLabel, ProgressCard, Rank, Score, StatTile, StatusBadge, fmt, pct } from "./parts";
import { HBarChart } from "./charts";
import { Empty, SecHead, avg, tone, type SecDef, type SecProps } from "./sections";

const N = ({ v, d = 1, unit = "" }: { v: number | null | undefined; d?: number; unit?: string }) => (v === null || v === undefined ? <span className="text-[var(--shell-muted)]">—</span> : <span className="tabular-nums">{fmt(v, d)}{unit}</span>);
const pctOf = (v: unknown) => (typeof v === "number" ? v * 100 : null);

function Overview({ r, pid }: SecProps) {
  const s = r.site!, w = s.weights;
  const rows = [...s.rows].sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999));
  const scored = rows.filter((x) => x.a !== null);
  const parts = [
    { id: "1", label: `TC 01 – Sản lượng (/${w.tc1})`, v: avg(rows.map((x) => (w.tc1 && x.h !== null ? (x.h / w.tc1) * 100 : null))), cls: tone(avg(rows.map((x) => (w.tc1 && x.h !== null ? (x.h / w.tc1) * 100 : null)))) },
    { id: "2", label: `TC 02 – Phạt CĐT (/${w.tc2})`, v: avg(rows.map((x) => (w.tc2 && x.i !== null ? (x.i / w.tc2) * 100 : null))), cls: tone(avg(rows.map((x) => (w.tc2 && x.i !== null ? (x.i / w.tc2) * 100 : null)))) },
    { id: "3", label: `TC 03 – AT-CL-TĐ-HQ (/${w.tc3})`, v: avg(rows.map((x) => (w.tc3 && x.j !== null ? (x.j / w.tc3) * 100 : null))), cls: tone(avg(rows.map((x) => (w.tc3 && x.j !== null ? (x.j / w.tc3) * 100 : null)))) },
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Số cụm" value={rows.length} sub={`${s.progress.FINALIZED} đã chốt`} />
        <StatTile label="Đã chốt" value={`${pct(s.progress.FINALIZED, s.progress.total)}%`} sub={`BKS ${s.progress.IN_REVIEW} · Lãnh đạo ${s.progress.PENDING_FINAL}`} />
        <StatTile label="Điểm A bình quân" value={fmt(avg(scored.map((x) => x.a)), 1)} sub={`Tỷ lệ phạt bình quân ${fmt(pctOf(s.avgPenaltyRate), 3)}%`} />
        <StatTile label="Lỗi nghiêm trọng" value={rows.filter((x) => x.flag).length} sub="cụm bị gắn cờ" tone={rows.some((x) => x.flag) ? "warn" : "ok"} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="card space-y-3"><h3 className="!mb-0">Tỷ lệ đạt bình quân theo tiêu chí <span className="text-sm font-normal text-[var(--shell-muted)]">(% điểm tối đa)</span></h3><HBarChart rows={parts} unit="%" /></section>
        <section className="card space-y-3"><h3 className="!mb-0">Điểm A từng cụm</h3>{scored.length ? <HBarChart rows={scored.slice(0, 10).map((x) => ({ id: x.id, label: x.snapshot.name, sub: x.snapshot.code, v: x.a, cls: x.classification }))} /> : <p className="text-sm text-[var(--shell-muted)]">Chưa có điểm.</p>}
          {scored.length > 10 && <p className="text-xs text-[var(--shell-muted)]">10 / {scored.length} cụm cao điểm nhất.</p>}</section>
      </div>
      <section className="card space-y-2">
        <div className="flex items-center justify-between gap-2"><h3 className="!mb-0">Xếp hạng cụm</h3><Link href={`/bao-cao?periodId=${pid}&muc=cum`} className="text-xs font-semibold no-underline">Xem tất cả →</Link></div>
        <ClassBar classes={s.classes} />
        <Table rows={rows.slice(0, 8)} w={w} short />
      </section>
    </div>
  );
}

type Row = NonNullable<SecProps["r"]["site"]>["rows"][number];
function Table({ rows, w, short = false }: { rows: Row[]; w: { tc1: number; tc2: number; tc3: number }; short?: boolean }) {
  return (
    <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: short ? "84rem" : "95rem" }}>
      <Cols w={["4rem", "18rem", "7.5rem", "7.5rem", "7rem", "7.5rem", "7rem", "7rem", "7.5rem", "9rem", ...(short ? [] : ["10rem"])]} />
      <thead>
        <tr><th rowSpan={2}>Hạng</th><th rowSpan={2}>Cụm công trình</th><th colSpan={3} className="text-center">TC 01 – Theo sản lượng</th><th colSpan={2} className="text-center">TC 02 – Biên bản phạt CĐT</th><th className="text-center">TC 03</th><th rowSpan={2} className="text-right">Tổng điểm<span className="th-sub">/100</span></th><th rowSpan={2}>Kết quả</th>{!short && <th rowSpan={2}>Trạng thái</th>}</tr>
        <tr><th className="text-right">Cam kết<span className="th-sub">tỷ đồng</span></th><th className="text-right">Thực hiện<span className="th-sub">tỷ đồng</span></th><th className="text-right">Điểm<span className="th-sub">/{w.tc1}</span></th><th className="text-right">Phạt / SL<span className="th-sub">%</span></th><th className="text-right">Điểm<span className="th-sub">/{w.tc2}</span></th><th className="text-right">AT-CL-TĐ-HQ<span className="th-sub">/{w.tc3}</span></th></tr>
      </thead>
      <tbody>
        {rows.map((x) => (
          <tr key={x.id}>
            <td><Rank n={x.a === null ? null : x.overallRank} /></td>
            <td><Link href={`/kpi-cum/${x.id}`} className="row-link">{x.snapshot.name}</Link><div className="text-xs text-[var(--shell-muted)]">{x.snapshot.code} · {x.snapshot.location}</div>{x.flag && <div className="text-xs font-semibold text-red-700">{x.flag}</div>}</td>
            <td className="text-right"><N v={x.plan as number | null} /></td><td className="text-right"><N v={x.actualSL as number | null} /></td><td className="text-right font-semibold"><N v={x.h} /></td>
            <td className="text-right"><N v={pctOf(x.penaltyRate)} d={3} unit="%" /></td><td className="text-right font-semibold"><N v={x.i} /></td>
            <td className="text-right font-semibold"><N v={x.j} /></td>
            <td><Score v={x.a} d={1} /></td><td><ClassLabel label={x.classification} /></td>{!short && <td><StatusBadge s={x.status} /></td>}
          </tr>
        ))}
        {!rows.length && <Empty cols={short ? 10 : 11} />}
      </tbody>
    </table></div>
  );
}

function Report({ r, pid, keep }: SecProps) {
  const s = r.site!;
  const rows = s.rows.filter((x) => keep(x.status, x.snapshot.name, x.snapshot.code, x.snapshot.location)).sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999));
  return (
    <section className="card space-y-3">
      <SecHead title="3. KQĐG Cụm công trình" sub="KPI tập thể cụm" href={`/kpi-cum/tong-hop?periodId=${pid}`} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,22rem)_1fr]"><ProgressCard title="Tiến độ 3 cấp" p={s.progress} /><div className="space-y-2 self-center"><ClassBar classes={s.classes} /><p className="text-xs text-[var(--shell-muted)]">Tổng điểm = TC 01 sản lượng ({s.weights.tc1}) + TC 02 biên bản phạt CĐT ({s.weights.tc2}) + TC 03 An toàn – Chất lượng – Tiến độ – Hiệu quả ({s.weights.tc3}) · xếp hạng theo điểm A (bằng điểm cùng hạng) · tỷ lệ phạt bình quân {fmt(pctOf(s.avgPenaltyRate), 3)}%.</p></div></div>
      <Table rows={rows} w={s.weights} />
    </section>
  );
}

export const CUM_CONG_TRINH: SecDef = {
  key: "cum", no: 3, title: "KQĐG Cụm công trình", slug: "cum-cong-trinh",
  has: (r) => !!r.site, count: (r) => r.site?.rows.length ?? 0,
  Overview, Report,
};
