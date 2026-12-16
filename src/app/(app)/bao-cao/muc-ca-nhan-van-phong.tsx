/** Mục 4 — KQĐG Cá nhân văn phòng (phiếu tự luận cá nhân) */
import Link from "next/link";
import { Cols } from "@/components/cols";
import { ClassLabel, Rank, Score, StatTile, StatusBadge, fmt, pct } from "./parts";
import { HBarChart, Histogram } from "./charts";
import { Empty, SecHead, avg, critBars, type Crit, type SecDef, type SecProps } from "./sections";
import type { PeriodReport } from "@/server/services/reports";

const Kn = ({ parts, coverage }: { parts: { assessor: string; weight: number }[]; coverage: number }) =>
  parts.length ? <div className="truncate text-xs text-indigo-700 dark:text-indigo-300" title={parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}>Kiêm nhiệm: {parts.map((y) => `${y.assessor} ${y.weight}%`).join(" · ")}{coverage < 99.9 ? " · thiếu phần" : ""}</div> : null;
const P = ({ v }: { v: number | null | undefined }) => (v === null || v === undefined ? <span className="text-[var(--shell-muted)]">—</span> : <b className="tabular-nums">{fmt(v)}</b>);
const isGood = (c: string | null) => !!c && ["xuất sắc", "tốt"].includes(c.trim().toLowerCase());

function criteria(r: PeriodReport): Crit[] {
  const e = r.essayInd;
  if (!e) return [];
  return e.sections.map((s, i) => {
    const score = avg(e.rows.map((x) => x.sections?.[i] ?? null));
    return { id: String(i), code: `Phần ${i + 1}`, label: s.title, max: s.max, score, rate: score !== null && s.max ? Math.round((score / s.max) * 1000) / 10 : null };
  });
}

function Overview({ r }: SecProps) {
  const e = r.essayInd!;
  const rows = e.rows, secs = e.sections;
  const scored = rows.filter((x) => x.percent !== null);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Số người được đánh giá" value={rows.length} sub={`${e.progress.FINALIZED} đã chốt`} />
        <StatTile label="Đã chốt" value={`${pct(e.progress.FINALIZED, e.progress.total)}%`} sub={`BKS ${e.progress.IN_REVIEW} · Lãnh đạo ${e.progress.PENDING_FINAL}`} />
        <StatTile label="Tỷ lệ điểm bình quân" value={`${fmt(avg(scored.map((x) => x.percent)), 1)}%`} sub={`${scored.length} người có điểm`} />
        <StatTile label="Xuất sắc / Tốt" value={rows.filter((x) => isGood(x.classification)).length} sub="theo xếp loại hiện tại" tone="ok" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="card space-y-3"><h3 className="!mb-0">Tỷ lệ đạt bình quân theo phần <span className="text-sm font-normal text-[var(--shell-muted)]">(% điểm tối đa)</span></h3>{secs.length ? <HBarChart rows={critBars(criteria(r))} unit="%" /> : <p className="text-sm text-[var(--shell-muted)]">Chưa có điểm.</p>}</section>
        <section className="card space-y-3"><h3 className="!mb-0">Phân bố điểm <span className="text-sm font-normal text-[var(--shell-muted)]">(% điểm tối đa)</span></h3><Histogram values={scored.map((x) => x.percent as number)} /></section>
      </div>
    </div>
  );
}

function Report({ r, keep }: SecProps) {
  const e = r.essayInd!;
  const secs = e.sections;
  const list = e.rows.filter((x) => keep(x.status, x.snapshot.name, x.snapshot.block, x.snapshot.position));
  return (
    <section className="card space-y-3">
      <SecHead title="Bảng kết quả chi tiết" sub="Phiếu tự luận cá nhân" />
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: `${58 + secs.length * 7}rem` }}>
        <Cols w={["4rem", null, "12rem", ...secs.map(() => "7rem"), "7rem", "9rem", "9rem", "10rem"]} />
        <thead><tr><th>Hạng</th><th>Họ tên</th><th>Khối / Ban</th>{secs.map((s, i) => <th key={i} className="text-right" title={s.title}>Phần {i + 1}<span className="th-sub">/{fmt(s.max, 1)}</span></th>)}<th className="text-right">Điểm</th><th className="text-right">Tỷ lệ</th><th>Xếp loại</th><th>Trạng thái</th></tr></thead>
        <tbody>{list.map((x) => (
          <tr key={x.id}>
            <td><Rank n={x.percent === null ? null : x.rank} /></td>
            <td><Link href={`/phieu-tu-luan/${x.id}`} className="row-link">{x.snapshot.name}</Link>{x.snapshot.position && <div className="truncate text-xs text-[var(--shell-muted)]">{x.snapshot.position}</div>}<Kn parts={x.parts} coverage={x.coverage} /></td>
            <td className="truncate text-[13px]" title={x.snapshot.block}>{x.snapshot.block}</td>
            {secs.map((_, i) => <td key={i} className="text-right"><P v={x.sections?.[i]} /></td>)}
            <td className="text-right tabular-nums">{x.max && x.total !== null ? `${fmt(x.total)}/${x.max}` : "—"}</td>
            <td><Score v={x.percent} d={1} unit="%" /></td><td><ClassLabel label={x.classification} /></td><td><StatusBadge s={x.status} /></td>
          </tr>
        ))}
          {!list.length && <Empty cols={7 + secs.length} />}</tbody>
      </table></div>
    </section>
  );
}

export const CA_NHAN_VAN_PHONG: SecDef = {
  key: "vp", no: 4, title: "KQĐG Cá nhân văn phòng", slug: "ca-nhan-van-phong", award: "Giải Cá nhân Phòng/Ban", criteria,
  summary: (r) => ({ n: r.essayInd?.rows.length ?? 0, unit: "cá nhân", p: r.essayInd?.progress ?? null, avg: `${fmt(avg(r.essayInd?.rows.map((x) => x.percent) ?? []), 1)}%`, avgLabel: "Tỷ lệ điểm bình quân" }),
  has: (r) => !!r.essayInd, count: (r) => r.essayInd?.rows.length ?? 0,
  Overview, Report,
};
