/** Mục 3 — KQĐG Cá nhân công trình (KPI cá nhân theo chức danh — 33 chức danh BCH) */
import Link from "next/link";
import { Cols } from "@/components/cols";
import { Award, ClassLabel, Rank, Score, StatusBadge, fmt } from "./parts";
import { Histogram } from "./charts";
import { CritList, Panel } from "./visual";
import { Empty, SecHead, avg, natural, type Crit, type SecDef, type SecProps } from "./sections";
import type { PeriodReport } from "@/server/services/reports";
import { fmtW } from "@/lib/weight-fmt";

const GROUPS = [["I", "An toàn"], ["II", "Chất lượng"], ["III", "Tiến độ"], ["IV", "Hiệu quả"]] as const;
const Kn = ({ parts, coverage }: { parts: { assessor: string; weight: number }[]; coverage: number }) =>
  parts.length ? <div className="truncate text-xs text-indigo-700 dark:text-indigo-300" title={parts.map((y) => `${y.assessor} ${fmtW(y.weight)}`).join(" · ")}>Kiêm nhiệm: {parts.map((y) => `${y.assessor} ${fmtW(y.weight)}`).join(" · ")}{coverage < 99.9 ? " · thiếu phần" : ""}</div> : null;
/** Điểm nhóm kèm điểm tối đa của nhóm (tối đa khác nhau theo chức danh) */
const G = ({ v, max }: { v: number | null | undefined; max: number | undefined }) =>
  v === null || v === undefined ? <span className="text-[var(--shell-muted)]">—</span> : <span className="tabular-nums"><b>{fmt(v)}</b>{max ? <small className="text-[var(--shell-muted)]">/{fmt(max, 1)}</small> : null}</span>;

/** Nhóm tiêu chí I–IV: điểm tối đa khác nhau theo chức danh → tỷ lệ đạt = BQ (điểm nhóm ÷ tối đa nhóm của từng người) */
function criteria(r: PeriodReport): Crit[] {
  const b = r.bch;
  if (!b) return [];
  return GROUPS.map(([k, name]) => {
    const has = b.rows.filter((x) => typeof x.groups?.[k] === "number" && x.groupMax?.[k]);
    const rg = b.groupRange?.[k];
    const maxs = [...new Set([...b.rows.map((x) => x.groupMax?.[k]), ...(rg ? [rg.min, rg.max] : [])].filter((m): m is number => !!m))];
    return { id: k, code: `Nhóm ${k}`, label: name, max: maxs.length === 1 ? maxs[0] : null, maxNote: maxs.length > 1 ? `${fmt(Math.min(...maxs), 1)}–${fmt(Math.max(...maxs), 1)}` : undefined,
      score: avg(has.map((x) => x.groups![k])), rate: avg(has.map((x) => (x.groups![k]! / x.groupMax![k]) * 100)) };
  });
}

function Overview({ r }: SecProps) {
  const b = r.bch!;
  const rows = b.rows;
  const scored = rows.filter((x) => x.a !== null);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Tiêu chí chấm" sub="điểm bình quân / tối đa · tỷ lệ đạt"><CritList cs={criteria(r)} /></Panel>
        <Panel title="Phân bố điểm A"><Histogram values={scored.map((x) => x.a as number)} /></Panel>
      </div>
    </div>
  );
}

function Report({ r, pid, keep, order }: SecProps) {
  const b = r.bch!;
  const list = b.rows.filter((x) => keep(x.status, x.snapshot.fullName, x.snapshot.title.name, x.snapshot.site?.code, x.snapshot.site?.name));
  const titles = [...new Set(list.map((x) => x.snapshot.title.no))].sort((x, y) => x - y);
  const own = !!r.own; // Cấp 1: chỉ trường dữ liệu mình chấm — không hạng, xếp loại, xét thi đua
  return (
    <section className="crit-card space-y-3">
      <SecHead title="Bảng kết quả chi tiết" sub="KPI cá nhân theo chức danh" href={`/kpi-bch/tong-hop?periodId=${pid}`} />
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "92rem" }}>
        <Cols w={[...(own ? [] : ["4rem"]), "15rem", "8rem", ...GROUPS.map(() => "6.5rem"), "8.5rem", ...(own ? [] : ["8.5rem", "9rem"]), "10rem"]} />
        <thead><tr>{!own && <th>Hạng</th>}<th>Họ tên</th><th>Cụm</th>{GROUPS.map(([k, n]) => <th key={k} className="text-right">{k}<span className="th-sub">{n}</span></th>)}<th className="text-right">Tổng điểm<span className="th-sub">/100 sau ĐKKC</span></th>{!own && <><th>Xếp loại</th><th>Xét thi đua</th></>}<th>Trạng thái</th></tr></thead>
        <tbody>
          {titles.map((no) => {
            const rows = list.filter((x) => x.snapshot.title.no === no)
              .sort((x, y) => (order === "list" ? natural(x.snapshot.code, y.snapshot.code) || natural(x.snapshot.fullName, y.snapshot.fullName) : x.rank - y.rank));
            return [
              <tr key={`g${no}`} className="grp"><td colSpan={11}>{String(no).padStart(2, "0")}. {rows[0].snapshot.title.name} <span className="font-normal text-[var(--shell-muted)]">· {rows.length} người</span></td></tr>,
              ...rows.map((x) => (
                <tr key={x.id}>
                  {!own && <td><Rank n={x.a === null ? null : x.rank} /></td>}
                  <td><Link href={`/kpi-bch/${x.id}`} className="row-link">{x.snapshot.fullName}</Link><Kn parts={x.parts} coverage={x.coverage} /></td>
                  <td className="text-[13px]">{x.parts.length ? <span className="text-[var(--shell-muted)]">{x.parts.length} phần</span> : <span title={x.snapshot.site?.code}>{x.snapshot.site?.name ?? "—"}</span>}</td>
                  {GROUPS.map(([k]) => <td key={k} className="text-right"><G v={x.groups?.[k]} max={x.groupMax?.[k]} /></td>)}
                  <td><Score v={x.a} /></td>{!own && <><td><ClassLabel label={x.classification} /></td><td><Award a={x.award} /></td></>}<td><StatusBadge s={x.status} /></td>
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
  key: "ct", no: 3, title: "Giải Cá nhân Công trình", slug: "ca-nhan-cong-trinh", award: "Giải Cá nhân Công trình", criteria,
  summary: (r) => ({ n: r.bch?.rows.length ?? 0, unit: "cá nhân", p: r.bch?.progress ?? null, avgNum: avg(r.bch?.rows.map((x) => x.a) ?? []), avgLabel: "Tổng điểm KPI bình quân (/100)", extra: { v: r.bch?.rows.filter((x) => x.award?.eligible).length ?? 0, l: "được xét thi đua", sub: r.bch ? `ĐKKC ${r.bch.totals.dkkc} · Lỗi KPI CT ${r.bch.totals.lt}` : undefined } }),
  has: (r) => !!r.bch, count: (r) => r.bch?.rows.length ?? 0,
  Overview, Report,
};
