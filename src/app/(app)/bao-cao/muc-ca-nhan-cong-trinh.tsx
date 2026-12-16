/** Mục 1 — KQĐG Cá nhân công trình (KPI cá nhân theo chức danh — 33 chức danh BCH) */
import Link from "next/link";
import { Cols } from "@/components/cols";
import { Award, ClassBar, ClassLabel, ProgressCard, Rank, Score, StatTile, StatusBadge, fmt, pct } from "./parts";
import { HBarChart, Histogram } from "./charts";
import { Empty, SecHead, avg, tone, type SecDef, type SecProps } from "./sections";

const GROUPS = [["I", "An toàn"], ["II", "Chất lượng"], ["III", "Tiến độ"], ["IV", "Hiệu quả"]] as const;
const Kn = ({ parts, coverage }: { parts: { assessor: string; weight: number }[]; coverage: number }) =>
  parts.length ? <div className="truncate text-xs text-indigo-700 dark:text-indigo-300" title={parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}>Kiêm nhiệm: {parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}{coverage < 99.9 ? " · thiếu phần" : ""}</div> : null;
/** Điểm nhóm kèm điểm tối đa của nhóm (tối đa khác nhau theo chức danh) */
const G = ({ v, max }: { v: number | null | undefined; max: number | undefined }) =>
  v === null || v === undefined ? <span className="text-[var(--shell-muted)]">—</span> : <span className="tabular-nums"><b>{fmt(v)}</b>{max ? <small className="text-[var(--shell-muted)]">/{fmt(max, 1)}</small> : null}</span>;

function Overview({ r, pid }: SecProps) {
  const b = r.bch!;
  const rows = b.rows;
  const scored = rows.filter((x) => x.a !== null);
  // Tỷ lệ đạt bình quân theo nhóm = điểm nhóm ÷ điểm tối đa nhóm
  const groupAvg = GROUPS.map(([k, name]) => ({ id: k, label: `${k}. ${name}`, v: avg(rows.map((x) => (x.groups?.[k] !== null && x.groups?.[k] !== undefined && x.groupMax?.[k] ? (x.groups[k]! / x.groupMax[k]) * 100 : null))), cls: tone(avg(rows.map((x) => (x.groups?.[k] !== null && x.groups?.[k] !== undefined && x.groupMax?.[k] ? (x.groups[k]! / x.groupMax[k]) * 100 : null)))) }));
  const top = [...scored].sort((x, y) => (y.a ?? 0) - (x.a ?? 0)).slice(0, 8);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Số người được đánh giá" value={rows.length} sub={`${b.progress.FINALIZED} đã chốt`} />
        <StatTile label="Đã chốt" value={`${pct(b.progress.FINALIZED, b.progress.total)}%`} sub={`BKS ${b.progress.IN_REVIEW} · Lãnh đạo ${b.progress.PENDING_FINAL}`} />
        <StatTile label="Điểm A bình quân" value={fmt(avg(scored.map((x) => x.a)), 2)} sub={`${scored.length} người có điểm`} />
        <StatTile label="Được xét thi đua" value={rows.filter((x) => x.award?.eligible).length} sub={`ĐKKC: ${b.totals.dkkc} · Lỗi KPI CT: ${b.totals.lt}`} tone="ok" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="card space-y-3"><h3 className="!mb-0">Tỷ lệ đạt bình quân theo nhóm tiêu chí <span className="text-sm font-normal text-[var(--shell-muted)]">(% điểm tối đa)</span></h3><HBarChart rows={groupAvg} unit="%" /></section>
        <section className="card space-y-3"><h3 className="!mb-0">Phân bố điểm A</h3><Histogram values={scored.map((x) => x.a as number)} /></section>
      </div>
      <section className="card space-y-2">
        <div className="flex items-center justify-between gap-2"><h3 className="!mb-0">Điểm cao nhất</h3><Link href={`/bao-cao?periodId=${pid}&muc=ct`} className="text-xs font-semibold no-underline">Xem tất cả →</Link></div>
        <ClassBar classes={b.classes} />
        <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "78rem" }}>
          <Cols w={["3rem", "14rem", "12rem", ...GROUPS.map(() => "6.5rem"), "8rem", "8rem"]} />
          <thead><tr><th>#</th><th>Họ tên</th><th>Chức danh · cụm</th>{GROUPS.map(([k, n]) => <th key={k} className="text-right">{k}. {n}</th>)}<th className="text-right">Điểm A</th><th>Xếp loại</th></tr></thead>
          <tbody>{top.map((x, i) => <tr key={x.id}><td><Rank n={i + 1} /></td><td><Link href={`/kpi-bch/${x.id}`} className="row-link">{x.snapshot.fullName}</Link></td><td className="truncate text-[13px]" title={x.snapshot.title.name}>{x.snapshot.title.name}<div className="text-xs text-[var(--shell-muted)]">{x.snapshot.site?.code ?? "—"}</div></td>
            {GROUPS.map(([k]) => <td key={k} className="text-right"><G v={x.groups?.[k]} max={x.groupMax?.[k]} /></td>)}<td><Score v={x.a} /></td><td><ClassLabel label={x.classification} /></td></tr>)}
            {!top.length && <Empty cols={9} />}</tbody>
        </table></div>
      </section>
    </div>
  );
}

function Report({ r, pid, keep }: SecProps) {
  const b = r.bch!;
  const list = b.rows.filter((x) => keep(x.status, x.snapshot.fullName, x.snapshot.title.name, x.snapshot.site?.code, x.snapshot.site?.name));
  const titles = [...new Set(list.map((x) => x.snapshot.title.no))].sort((x, y) => x - y);
  return (
    <section className="card space-y-3">
      <SecHead title="1. KQĐG Cá nhân công trình" sub="KPI cá nhân theo chức danh" href={`/kpi-bch/tong-hop?periodId=${pid}`} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,22rem)_1fr]"><ProgressCard title="Tiến độ 3 cấp" p={b.progress} empty="Chưa có ai được đề xuất." /><div className="space-y-2 self-center"><ClassBar classes={b.classes} /><p className="text-xs text-[var(--shell-muted)]">Xếp hạng trong từng chức danh · cùng điểm A: KPI cụm → nhóm chính → ít ô BKS điều chỉnh · điểm nhóm I–IV kèm điểm tối đa của chức danh · kết quả chính thức sau khi Lãnh đạo chốt.</p></div></div>
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "92rem" }}>
        <Cols w={["4rem", "15rem", "8rem", ...GROUPS.map(() => "6.5rem"), "8.5rem", "8.5rem", "9rem", "10rem"]} />
        <thead><tr><th>Hạng</th><th>Họ tên</th><th>Cụm</th>{GROUPS.map(([k, n]) => <th key={k} className="text-right">{k}<span className="th-sub">{n}</span></th>)}<th className="text-right">Điểm A<span className="th-sub">/100 sau ĐKKC</span></th><th>Xếp loại</th><th>Xét thi đua</th><th>Trạng thái</th></tr></thead>
        <tbody>
          {titles.map((no) => {
            const rows = list.filter((x) => x.snapshot.title.no === no).sort((x, y) => x.rank - y.rank);
            return [
              <tr key={`g${no}`} className="grp"><td colSpan={11}>{String(no).padStart(2, "0")}. {rows[0].snapshot.title.name} <span className="font-normal text-[var(--shell-muted)]">· {rows.length} người</span></td></tr>,
              ...rows.map((x) => (
                <tr key={x.id}>
                  <td><Rank n={x.a === null ? null : x.rank} /></td>
                  <td><Link href={`/kpi-bch/${x.id}`} className="row-link">{x.snapshot.fullName}</Link><Kn parts={x.parts} coverage={x.coverage} /></td>
                  <td className="text-[13px]">{x.parts.length ? <span className="text-[var(--shell-muted)]">{x.parts.length} phần</span> : <span title={x.snapshot.site?.name}>{x.snapshot.site?.code ?? "—"}</span>}</td>
                  {GROUPS.map(([k]) => <td key={k} className="text-right"><G v={x.groups?.[k]} max={x.groupMax?.[k]} /></td>)}
                  <td><Score v={x.a} /></td><td><ClassLabel label={x.classification} /></td><td><Award a={x.award} /></td><td><StatusBadge s={x.status} /></td>
                </tr>
              )),
            ];
          })}
          {!list.length && <Empty cols={11} />}
        </tbody>
      </table></div>
    </section>
  );
}

export const CA_NHAN_CONG_TRINH: SecDef = {
  key: "ct", no: 1, title: "KQĐG Cá nhân công trình", slug: "ca-nhan-cong-trinh",
  has: (r) => !!r.bch, count: (r) => r.bch?.rows.length ?? 0,
  Overview, Report,
};
