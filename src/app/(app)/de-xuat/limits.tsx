"use client";
/** Giới hạn trần đề xuất (BKS đặt): dải "đã dùng / trần" trên BTH + bảng đặt giới hạn cho BKS */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import type { AwardOpt } from "./awards";

type Caps = { people: number | null; XS: number | null; TOT: number | null; KHAC: number | null };
type Use = { people: number; XS: number; TOT: number; KHAC: number };
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use };
const KEYS = [["people", "Số người"], ["XS", "Xuất sắc"], ["TOT", "Tốt"], ["KHAC", "Khác"]] as const;
type K = (typeof KEYS)[number][0];

/** Còn suất (cả đơn vị và toàn đợt) — phía máy chủ vẫn kiểm tra lại */
export const hasRoom = (l: LimitView | null, k: K) => !l || ((l.unit[k] === null || l.unitUse[k] < l.unit[k]!) && (l.total[k] === null || l.totalUse[k] < l.total[k]!));
/** Tên ngắn danh hiệu theo cấu hình (quản trị đổi tên được) */
const nameOf = (k: K, def: string, awards?: AwardOpt[]) => (k === "people" ? def : awards?.find((a) => a.code === k)?.short ?? def);
const any = (c: Caps) => KEYS.some(([k]) => c[k] !== null);

/** Dải trần trên BTH: chỉ hiện mục có đặt trần; đủ = vàng, vượt = đỏ */
export function LimitBar({ l, unitName, awards }: { l: LimitView | null; unitName: string; awards?: AwardOpt[] }) {
  if (!l || (!any(l.unit) && !any(l.total))) return null;
  const chips = (c: Caps, u: Use) => KEYS.filter(([k]) => c[k] !== null).map(([k, def]) => {
    const name = nameOf(k, def, awards);
    const cls = u[k] > c[k]! ? "lim-over" : u[k] === c[k] ? "lim-full" : "";
    return <span key={k} className={`lim-chip ${cls}`}>{name} <b>{u[k]}/{c[k]}</b></span>;
  });
  return (
    <div className="lim-bar" aria-label="Giới hạn đề xuất do BKS đặt">
      <span className="lim-t">Giới hạn BKS</span>
      {any(l.unit) && <span className="lim-g"><i>{unitName}</i>{chips(l.unit, l.unitUse)}</span>}
      {any(l.total) && <span className="lim-g"><i>Toàn đợt</i>{chips(l.total, l.totalUse)}</span>}
    </div>
  );
}

export type LimitPeriod = {
  periodId: string; periodName: string; unitType: "SITE" | "BLOCK"; editable: boolean; def: Caps; total: Caps; totalUse: Use;
  units: { id: string; name: string; own: Caps | null; use: Use }[];
};

/** BKS đặt giới hạn: dạng bảng tính — mức chung mỗi đơn vị, tổng toàn đợt, mức riêng từng đơn vị (trống = không giới hạn) */
export function LimitPanel({ periods, site, awards }: { periods: LimitPeriod[]; site: boolean; awards?: AwardOpt[] }) {
  if (!periods.length) return null;
  return <>{periods.map((p) => <PeriodLimits key={p.periodId} p={p} site={site} awards={awards} />)}</>;
}

function PeriodLimits({ p, site, awards }: { p: LimitPeriod; site: boolean; awards?: AwardOpt[] }) {
  const [add, setAdd] = useState("");
  const [extra, setExtra] = useState<string[]>([]);
  const own = p.units.filter((u) => u.own || extra.includes(u.id));
  const free = p.units.filter((u) => !u.own && !extra.includes(u.id));
  const unitWord = site ? "cụm công trình" : "phòng/ban";
  return (
    <details className="crit-card lim-card" open={p.editable && !any(p.def) && !any(p.total)}>
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0">
          <h2 className="crit-title">Giới hạn đề xuất khen thưởng · {p.periodName}</h2>
          <span className="crit-sub">Trần số người và số suất từng nội dung khen thưởng · để trống = không giới hạn · Cấp 1 bị chặn ngay khi chọn vượt trần</span>
        </div>
      </summary>
      <div className="tbl-wrap mt-3"><table className="xl" style={{ minWidth: "56rem" }}>
        <thead>
          <tr><th className="xl-n" /><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th>F</th>{p.editable && <th>G</th>}</tr>
          <tr className="xl-h"><th className="xl-n">1</th><th className="text-left">Phạm vi</th>{KEYS.map(([k, n]) => <th key={k}>{k === "people" ? "Số người tối đa" : `Suất “${nameOf(k, n, awards)}”`}</th>)}<th>Đã dùng<span className="th-sub">người · {KEYS.slice(1).map(([k, n]) => nameOf(k, n, awards)).join(" · ")}</span></th>{p.editable && <th />}</tr>
        </thead>
        <tbody>
          <Row p={p} n={2} unitId="" label={`Mỗi ${unitWord} (mức chung)`} caps={p.def} />
          <Row p={p} n={3} unitId="*" label={`Tổng toàn đợt (mọi ${unitWord})`} caps={p.total} use={p.totalUse} strong />
          {own.map((u, i) => <Row key={u.id} p={p} n={4 + i} unitId={u.id} label={u.name} sub="mức riêng (thay mức chung)" caps={u.own ?? { people: null, XS: null, TOT: null, KHAC: null }} use={u.use} removable />)}
        </tbody>
      </table></div>
      {p.editable && free.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <select className="input !w-auto !py-1 text-sm" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="Chọn đơn vị đặt mức riêng">
            <option value="">— Đặt mức riêng cho {unitWord}… —</option>
            {free.map((u) => <option key={u.id} value={u.id}>{u.name}{u.use.people ? ` (đang ${u.use.people} người)` : ""}</option>)}
          </select>
          <button type="button" className="btn btn-sm" disabled={!add} onClick={() => { setExtra((x) => [...x, add]); setAdd(""); }}>+ Thêm dòng</button>
        </div>
      )}
    </details>
  );
}

function Row({ p, n, unitId, label, sub, caps, use, strong, removable }: { p: LimitPeriod; n: number; unitId: string; label: string; sub?: string; caps: Caps; use?: Use; strong?: boolean; removable?: boolean }) {
  const router = useRouter();
  const init = Object.fromEntries(KEYS.map(([k]) => [k, caps[k] === null ? "" : String(caps[k])])) as Record<K, string>;
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const dirty = KEYS.some(([k]) => v[k] !== init[k]);
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  const bad = KEYS.some(([k]) => v[k].trim() !== "" && !/^\d{1,4}$/.test(v[k].trim()));
  const save = async (vals = v) => {
    setBusy(true); setErr(null);
    try {
      await api("/api/khen-thuong/gioi-han", { body: { periodId: p.periodId, unitType: p.unitType, unitId, maxPeople: num(vals.people), maxXs: num(vals.XS), maxTot: num(vals.TOT), maxKhac: num(vals.KHAC) } });
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const over = (k: K) => use && caps[k] !== null && use[k] > caps[k]!;
  return (
    <>
      <tr className={strong ? "xl-strong" : ""}>
        <td className="xl-n">{n}</td>
        <td className="text-left"><b>{label}</b>{sub && <div className="text-xs text-[var(--shell-muted)]">{sub}</div>}</td>
        {KEYS.map(([k]) => (
          <td key={k} className={`xl-in ${over(k) ? "lim-over" : ""}`}>
            {p.editable ? <input inputMode="numeric" value={v[k]} placeholder="—" onChange={(e) => setV({ ...v, [k]: e.target.value })} aria-label={`${label} · ${k}`} /> : (caps[k] ?? "—")}
          </td>
        ))}
        <td className="tabular-nums text-xs">{use ? `${use.people} · ${use.XS} · ${use.TOT} · ${use.KHAC}` : <span className="text-[var(--shell-muted)]">từng đơn vị</span>}</td>
        {p.editable && (
          <td className="whitespace-nowrap">
            <button type="button" className="btn btn-sm btn-primary" disabled={busy || !dirty || bad} onClick={() => save()}>Lưu</button>
            {removable && <button type="button" className="btn btn-sm ml-1" disabled={busy} title="Bỏ mức riêng — dùng lại mức chung" onClick={() => save({ people: "", XS: "", TOT: "", KHAC: "" })}>✕</button>}
          </td>
        )}
      </tr>
      {(err || bad) && <tr><td /><td colSpan={p.editable ? 7 : 6}>{bad ? <span className="text-xs text-red-700">Nhập số nguyên ≥ 0 (để trống = không giới hạn)</span> : <ErrorBox error={err} />}</td></tr>}
    </>
  );
}
