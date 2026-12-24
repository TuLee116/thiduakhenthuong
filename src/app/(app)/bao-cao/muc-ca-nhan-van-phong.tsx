import { Fragment } from "react";
/** Mục 4 — Giải Cá nhân Khối Phòng/Ban: phiếu tự luận cá nhân (nếu đợt dùng) hoặc danh sách đề xuất BTH văn phòng (xếp hạng + ưu tiên Cấp 1) */
import Link from "next/link";
import { Cols } from "@/components/cols";
import { ClassLabel, Rank, Score, StatusBadge, fmt } from "./parts";
import { Histogram } from "./charts";
import { CritList, Panel } from "./visual";
import { Empty, SecHead, SheetLink, avg, natural, type Crit, type SecDef, type SecProps } from "./sections";
import type { PeriodReport } from "@/server/services/reports";
import { fmtW } from "@/lib/weight-fmt";
import { HeroDialog } from "@/components/hero-dialog";
import { PurgeBth } from "./purge-bth";

const Kn = ({ parts, coverage }: { parts: { assessor: string; weight: number }[]; coverage: number }) =>
  parts.length ? <div className="truncate text-xs text-indigo-700 dark:text-indigo-300" title={parts.map((y) => `${y.assessor} ${fmtW(y.weight)}`).join(" · ")}>Kiêm nhiệm: {parts.map((y) => `${y.assessor} ${fmtW(y.weight)}`).join(" · ")}{coverage < 99.9 ? " · thiếu phần" : ""}</div> : null;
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

/* ── Đợt không dùng phiếu tự luận: danh sách đề xuất từ BTH văn phòng ── */
type Nom = NonNullable<PeriodReport["officeNom"]>["rows"][number];
const hasEssay = (r: PeriodReport) => !!r.essayInd?.rows.length;
const BTH_ST: Record<Nom["listStatus"], [string, string, string]> = { DRAFT: ["Cấp 1 đang lập", "bg-slate-100 text-slate-700", "DRAFT"], RETURNED: ["Bị trả lại", "bg-amber-100 text-amber-800", "RETURNED"], SUBMITTED: ["Chờ BKS duyệt", "bg-blue-100 text-blue-800", "IN_REVIEW"], PENDING_FINAL: ["Chờ Lãnh đạo chốt", "bg-indigo-100 text-indigo-800", "PENDING_FINAL"], FINALIZED: ["Đã chốt", "bg-emerald-100 text-emerald-800", "FINALIZED"] };
const NOTE_CLS: Record<string, string> = { "Đồng ý": "text-emerald-700", "Không đồng ý": "text-red-700", "Xem xét lại": "text-amber-700" };

function Counts({ rows }: { rows: { label: string; n: number }[] }) {
  const max = Math.max(1, ...rows.map((x) => x.n));
  return (
    <ul className="space-y-2 text-sm">
      {rows.map((x) => (
        <li key={x.label} className="grid grid-cols-[minmax(0,12rem)_1fr_2.5rem] items-center gap-3">
          <span className="truncate" title={x.label}>{x.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-[var(--shell-line)]"><i className="block h-full rounded-full bg-[var(--aw,#4f46e5)]" style={{ width: `${(x.n / max) * 100}%` }} /></span>
          <b className="text-right tabular-nums">{x.n}</b>
        </li>
      ))}
      {!rows.length && <li className="text-[var(--shell-muted)]">Chưa có dữ liệu.</li>}
    </ul>
  );
}
const tally = (xs: string[]) => [...xs.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);

function NomOverview({ r }: SecProps) {
  const rows = r.officeNom?.rows ?? [];
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Theo nội dung khen thưởng" sub="số cá nhân được đề xuất"><Counts rows={tally(rows.map((x) => x.award || "Chưa chọn danh hiệu"))} /></Panel>
      <Panel title="Theo Khối / Phòng ban" sub="số cá nhân được đề xuất"><Counts rows={tally(rows.map((x) => x.unit))} /></Panel>
    </div>
  );
}

/** Ý kiến 1 cấp: Đồng ý / … + điều chỉnh ưu tiên kèm lý do */
export function Opinion({ o }: { o: { note: string | null; priority: number | null; reason: string | null } | null }) {
  if (!o?.note && !o?.priority) return <span className="text-[var(--shell-muted)]">—</span>;
  return (
    <div className="text-xs leading-snug">
      {o.note && <b className={`text-sm ${NOTE_CLS[o.note] ?? ""}`}>{o.note}</b>}
      {o.priority && <div>→ <b>Ưu tiên {o.priority}</b></div>}
      {o.reason && <div className="text-[var(--shell-muted)]">{o.reason}</div>}
    </div>
  );
}

function NomReport({ r, keep, order }: SecProps) {
  const all = r.all;
  const list = (r.officeNom?.rows ?? []).filter((x) => keep(BTH_ST[x.listStatus][2], x.name, x.unit, x.dept, x.position, x.proposer, x.award))
    .sort((a, b) => natural(a.unit, b.unit) || natural(a.proposer, b.proposer) || (order === "list" ? natural(a.name, b.name) : a.rank - b.rank));
  const cols = all ? 9 : 7;
  return (
    <section className="crit-card space-y-3">
      <SecHead title="Danh sách đề xuất khen thưởng" sub="Theo BTH văn phòng · xếp hạng 1, 2, 3… do Cấp 1 sắp trong từng Khối / Phòng ban, kèm ưu tiên — dùng khi điều chỉnh số lượng" />
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: all ? "88rem" : "70rem" }}>
        <Cols w={["5.5rem", null, "12rem", "10rem", "13rem", "6.5rem", ...(all ? ["10rem", "10rem"] : []), "8.5rem"]} />
        <thead><tr><th className="text-center">Xếp hạng</th><th>Họ tên</th><th>Khối / Phòng ban</th><th>Người đề xuất</th><th>Nội dung khen thưởng</th><th className="text-center">Ưu tiên</th>{all && <><th>Cấp 2 · BKS</th><th>Cấp 3 · Lãnh đạo</th></>}<th>BTH</th></tr></thead>
        <tbody>{list.map((x, i) => (<Fragment key={x.id}>
          {/* Chia theo Khối / Phòng ban (mỗi BTH 1 nhóm) */}
          {(i === 0 || list[i - 1].listId !== x.listId) && (() => { const g = list.filter((y) => y.listId === x.listId); return (
            <tr className="rp-grp"><td colSpan={cols}><b>{x.unit}</b><span className="ml-2 text-xs text-[var(--shell-muted)]">{g.length} người · Cấp 1: {x.proposer} · {BTH_ST[x.listStatus][0]}</span></td></tr>
          ); })()}
          <tr>
            <td className="text-center"><span className={`rk rk-${x.rank}`}>{x.rank}</span></td>
            <td><Link href={`/de-xuat/${x.id}`} className="row-link">{x.name}</Link><div className="truncate text-xs text-[var(--shell-muted)]">{x.position}{x.grade ? ` · ${x.grade}` : ""}</div>{x.short && <span className="nb-new">Chưa đủ 6 tháng</span>}</td>
            <td className="truncate text-[13px]" title={`${x.unit}${x.dept ? ` · ${x.dept}` : ""}`}>{x.unit}{x.dept && <div className="truncate text-xs text-[var(--shell-muted)]">{x.dept}</div>}</td>
            <td className="truncate text-[13px]">{x.proposer}</td>
            <td>{x.award || <span className="text-amber-700">Chưa chọn</span>}</td>
            <td className="text-center font-semibold">{x.priority ? `Ưu tiên ${x.priority}` : "—"}</td>
            {all && <><td><Opinion o={x.review} /></td><td><Opinion o={x.final} /></td></>}
            <td><span className={`badge ${BTH_ST[x.listStatus][1]}`}>{BTH_ST[x.listStatus][0]}</span></td>
          </tr>
        </Fragment>))}
          {!list.length && <Empty cols={cols} />}</tbody>
      </table></div>
    </section>
  );
}

function Overview(p: SecProps) {
  if (!hasEssay(p.r)) return <NomOverview {...p} />;
  const { r } = p;
  const e = r.essayInd!;
  const rows = e.rows;
  const scored = rows.filter((x) => x.percent !== null);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Tiêu chí chấm" sub="điểm bình quân / tối đa · tỷ lệ đạt"><CritList cs={criteria(r)} /></Panel>
        <Panel title="Phân bố điểm" sub="% điểm tối đa"><Histogram values={scored.map((x) => x.percent as number)} /></Panel>
      </div>
    </div>
  );
}

function Report(p: SecProps) {
  if (!hasEssay(p.r)) return <NomReport {...p} />;
  const { r, keep, order } = p;
  const e = r.essayInd!;
  const secs = e.sections;
  const list = e.rows.filter((x) => keep(x.status, x.snapshot.name, x.snapshot.block, x.snapshot.position))
    .sort((x, y) => (order === "list" ? natural(x.snapshot.block, y.snapshot.block) || natural(x.snapshot.name, y.snapshot.name) : (x.percent === null ? 1 : 0) - (y.percent === null ? 1 : 0) || x.rank - y.rank));
  return (
    <section className="crit-card space-y-3">
      <SecHead title="Bảng kết quả chi tiết" sub="Phiếu tự luận cá nhân" />
      <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: `${58 + secs.length * 7}rem` }}>
        <Cols w={["4rem", null, "12rem", ...secs.map(() => "7rem"), "7rem", "9rem", "9rem", "10rem"]} />
        <thead><tr><th>Hạng</th><th>Họ tên</th><th>Khối / Ban</th>{secs.map((s, i) => <th key={i} className="text-right" title={s.title}>Phần {i + 1}<span className="th-sub">/{fmt(s.max, 1)}</span></th>)}<th className="text-right">Điểm</th><th className="text-right">Tỷ lệ</th><th>Xếp loại</th><th>Trạng thái</th></tr></thead>
        <tbody>{list.map((x) => (
          <tr key={x.id}>
            <td><Rank n={x.percent === null ? null : x.rank} /></td>
            <td><SheetLink r={r} status={x.status} href={`/phieu-tu-luan/${x.id}`}>{x.snapshot.name}</SheetLink>{x.snapshot.position && <div className="truncate text-xs text-[var(--shell-muted)]">{x.snapshot.position}</div>}<Kn parts={x.parts} coverage={x.coverage} /></td>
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

/** Nút "Xoá BTH" ở đầu trang (BKS / quản trị đợt) — chọn BTH theo Khối */
function NomActions({ r }: { r: PeriodReport }) {
  const rows = r.officeNom?.rows ?? [];
  if (hasEssay(r) || !rows.length || !r.all || !(r.access.l2 || r.access.admin) || r.period.status === "PUBLISHED") return null;
  const m = new Map<string, { key: string; unit: string; proposer: string; status: string; ids: string[] }>();
  for (const x of rows) { const g = m.get(x.listId) ?? { key: x.listId, unit: x.unit, proposer: x.proposer, status: BTH_ST[x.listStatus][0], ids: [] }; g.ids.push(x.id); m.set(x.listId, g); }
  return <HeroDialog label="🗑 Xoá BTH" title="Xoá BTH đề xuất · Cá nhân Khối Phòng/Ban"><PurgeBth lists={[...m.values()].sort((a, b) => natural(a.unit, b.unit))} /></HeroDialog>;
}

export const CA_NHAN_VAN_PHONG: SecDef = {
  key: "vp", no: 4, title: "Giải Cá nhân Khối Phòng/Ban", slug: "ca-nhan-van-phong", award: "Giải Cá nhân Khối Phòng/Ban", criteria,
  summary: (r) => hasEssay(r) ? ({ n: r.essayInd?.rows.length ?? 0, unit: "cá nhân", p: r.essayInd?.progress ?? null, avgNum: avg(r.essayInd?.rows.map((x) => x.percent) ?? []), avgLabel: "Tỷ lệ bình quân (%)", extra: { v: r.essayInd?.rows.filter((x) => isGood(x.classification)).length ?? 0, l: "xếp loại Xuất sắc / Tốt" } }) : (() => {
    const o = r.officeNom, rows = o?.rows ?? [];
    return { n: rows.length, unit: "cá nhân được đề xuất", p: null, avgNum: o?.lists ? Math.round((o.sent / o.lists) * 100) : null, avgLabel: `BTH đã gửi BKS (%) · ${o?.sent ?? 0}/${o?.lists ?? 0}`, avgFixed: true, extra: { v: rows.filter((x) => (x.final?.note ?? x.review?.note) === "Đồng ý").length, l: "Đồng ý (sau BKS / Lãnh đạo)", sub: `Lãnh đạo đã chốt ${o?.finalized ?? 0}/${o?.lists ?? 0} BTH` } };
  })(),
  has: (r) => hasEssay(r) || !!r.officeNom?.rows.length, count: (r) => (hasEssay(r) ? r.essayInd!.rows.length : r.officeNom?.rows.length ?? 0),
  Overview, Report, Actions: NomActions,
};
