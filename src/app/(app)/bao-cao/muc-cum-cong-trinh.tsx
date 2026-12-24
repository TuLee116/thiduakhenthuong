/** Mục 1 — KQĐG Cụm công trình (KPI tập thể cụm, mẫu V8): như "Mục 1. Kết quả xét thi đua và xếp hạng" của file Excel */
import { Cols } from "@/components/cols";
import { ClassLabel, Rank, Score, StatusBadge, fmt } from "./parts";
import { HBarChart } from "./charts";
import { CritList, Panel } from "./visual";
import { Empty, SecHead, SheetLink, avg, natural, type Crit, type SecDef, type SecProps } from "./sections";
import type { PeriodReport } from "@/server/services/reports";

const N = ({ v, d = 1, unit = "" }: { v: number | null | undefined; d?: number; unit?: string }) => (v === null || v === undefined ? <span className="text-[var(--shell-muted)]">—</span> : <span className="tabular-nums">{fmt(v, d)}{unit}</span>);
const pctOf = (v: unknown) => (typeof v === "number" ? v * 100 : null);

function criteria(r: PeriodReport): Crit[] {
  const s = r.site;
  if (!s) return [];
  const w = s.weights, rows = s.rows;
  const one = (id: string, code: string, label: string, max: number, get: (x: Row) => number | null): Crit => {
    const score = avg(rows.map(get));
    return { id, code, label, max, score, rate: score !== null && max ? Math.round((score / max) * 1000) / 10 : null };
  };
  return [
    one("1", "TC 01", "Theo sản lượng (thực hiện / cam kết)", w.tc1, (x) => x.h),
    one("2", "TC 02", "Biên bản phạt của CĐT (tỷ lệ phạt / sản lượng)", w.tc2, (x) => x.i),
    one("3", "TC 03", "An toàn – Chất lượng – Tiến độ – Hiệu quả", w.tc3, (x) => x.j),
  ];
}

function Overview({ r }: SecProps) {
  const s = r.site!;
  const rows = [...s.rows].sort((x, y) => (x.overallRank ?? 999) - (y.overallRank ?? 999));
  const scored = rows.filter((x) => x.a !== null);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Tiêu chí chấm" sub="điểm bình quân / tối đa · tỷ lệ đạt"><CritList cs={criteria(r)} /></Panel>
        <Panel title="Tổng điểm từng cụm">{scored.length ? <HBarChart rows={scored.slice(0, 10).map((x) => ({ id: x.id, label: x.snapshot.name, sub: x.snapshot.code, v: x.a, cls: x.classification }))} /> : <p className="text-sm text-[var(--shell-muted)]">Chưa có điểm.</p>}
          {scored.length > 10 && <p className="text-xs text-[var(--shell-muted)]">10 / {scored.length} cụm cao điểm nhất.</p>}</Panel>
      </div>
    </div>
  );
}

type Row = NonNullable<SecProps["r"]["site"]>["rows"][number];
function Table({ r, rows, w, short = false, own = false }: { r: PeriodReport; rows: Row[]; w: { tc1: number; tc2: number; tc3: number }; short?: boolean; own?: boolean }) {
  return (
    <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: short ? "84rem" : "95rem" }}>
      <Cols w={[...(own ? [] : ["4rem"]), "18rem", "7.5rem", "7.5rem", "7rem", "7.5rem", "7rem", "7rem", "7.5rem", ...(own ? [] : ["9rem"]), ...(short ? [] : ["10rem"])]} />
      <thead>
        <tr>{!own && <th rowSpan={2}>Hạng</th>}<th rowSpan={2}>Cụm công trình</th><th colSpan={3} className="text-center tc-h tc-h1">TC 01 – Theo sản lượng</th><th colSpan={2} className="text-center tc-h tc-h2">TC 02 – Biên bản phạt CĐT</th><th className="text-center tc-h tc-h3">TC 03</th><th rowSpan={2} className="text-right tc-h tc-h0">Tổng điểm<span className="th-sub">/100</span></th>{!own && <th rowSpan={2}>Kết quả</th>}{!short && <th rowSpan={2}>Trạng thái</th>}</tr>
        <tr><th className="text-right tc-s tc-s1">Cam kết<span className="th-sub">tỷ đồng</span></th><th className="text-right tc-s tc-s1">Thực hiện<span className="th-sub">tỷ đồng</span></th><th className="text-right tc-s tc-s1">Điểm<span className="th-sub">/{w.tc1}</span></th><th className="text-right tc-s tc-s2">Phạt / SL<span className="th-sub">%</span></th><th className="text-right tc-s tc-s2">Điểm<span className="th-sub">/{w.tc2}</span></th><th className="text-right tc-s tc-s3">AT-CL-TĐ-HQ<span className="th-sub">/{w.tc3}</span></th></tr>
      </thead>
      <tbody>
        {rows.map((x) => (
          <tr key={x.id}>
            {!own && <td><Rank n={x.a === null ? null : x.overallRank} /></td>}
            <td><SheetLink r={r} status={x.status} href={`/kpi-cum/${x.id}`}>{x.snapshot.name}</SheetLink><div className="text-xs text-[var(--shell-muted)]">{x.snapshot.code} · {x.snapshot.location}</div>{!own && x.flag && <div className="text-xs font-semibold text-red-700">{x.flag}</div>}</td>
            <td className="text-right tc-d1"><N v={x.plan as number | null} /></td><td className="text-right tc-d1"><N v={x.actualSL as number | null} /></td><td className="text-right font-semibold tc-d1"><N v={x.h} /></td>
            <td className="text-right tc-d2"><N v={pctOf(x.penaltyRate)} d={3} unit="%" /></td><td className="text-right font-semibold tc-d2"><N v={x.i} /></td>
            <td className="text-right font-semibold tc-d3"><N v={x.j} /></td>
            <td><Score v={x.a} d={1} /></td>{!own && <td><ClassLabel label={x.classification} /></td>}{!short && <td><StatusBadge s={x.status} /></td>}
          </tr>
        ))}
        {!rows.length && <Empty cols={short ? 10 : 11} />}
      </tbody>
    </table></div>
  );
}

function Report({ r, pid, keep, order }: SecProps) {
  const s = r.site!;
  const rows = s.rows.filter((x) => keep(x.status, x.snapshot.name, x.snapshot.code, x.snapshot.location))
    .sort((x, y) => (order === "list" ? natural(x.snapshot.code, y.snapshot.code) : (x.overallRank ?? 999) - (y.overallRank ?? 999) || natural(x.snapshot.code, y.snapshot.code)));
  return (
    <section className="crit-card space-y-3">
      <SecHead title="Bảng kết quả chi tiết" sub="KPI tập thể cụm" href={`/kpi-cum/tong-hop?periodId=${pid}`} />
      <Table r={r} rows={rows} w={s.weights} own={!!r.own} />
    </section>
  );
}

export const CUM_CONG_TRINH: SecDef = {
  key: "cum", no: 1, title: "Giải Tập thể Công trình", slug: "cum-cong-trinh", award: "Giải Tập thể Công trình", criteria,
  summary: (r) => ({ n: r.site?.rows.length ?? 0, unit: "cụm công trình", p: r.site?.progress ?? null, avgNum: avg(r.site?.rows.map((x) => x.a) ?? []), avgLabel: "Tổng điểm KPI bình quân (/100)", extra: { v: r.site?.rows.filter((x) => x.flag).length ?? 0, l: "cụm có lỗi nghiêm trọng", sub: r.site?.avgPenaltyRate == null ? undefined : `Tỷ lệ phạt BQ ${fmt(pctOf(r.site.avgPenaltyRate), 3)}%`, warn: !!r.site?.rows.some((x) => x.flag) } }),
  has: (r) => !!r.site, count: (r) => r.site?.rows.length ?? 0,
  Overview, Report,
};
