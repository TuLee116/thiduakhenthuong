"use client";
/** Giới hạn trần đề xuất (BKS đặt): dải "đã dùng / trần" trên BTH + bảng đặt giới hạn cho BKS */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import type { AwardOpt } from "./awards";

type Caps = { people: number | null; awards: Record<string, number> };
type Use = { people: number; awards: Record<string, number> };
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use };
export const NO_CAPS: Caps = { people: null, awards: {} };

/** Cột trần: "people" + mã từng danh hiệu (theo danh sách BKS đặt; danh hiệu đã ẩn vẫn hiện nếu còn trần / còn người) */
type Col = { k: string; name: string };
const capOf = (c: Caps, k: string) => (k === "people" ? c.people : k in c.awards ? c.awards[k] : null);
const usedOf = (u: Use, k: string) => (k === "people" ? u.people : u.awards[k] ?? 0);
const colsOf = (awards: AwardOpt[], ...cs: Caps[]): Col[] => [
  { k: "people", name: "Số người" },
  ...awards.filter((a) => a.active || cs.some((c) => a.code in c.awards)).map((a) => ({ k: a.code, name: a.short })),
];

/** Còn suất (cả đơn vị và toàn đợt) — phía máy chủ vẫn kiểm tra lại */
export const hasRoom = (l: LimitView | null, k: string) => {
  if (!l) return true;
  const ok = (c: Caps, u: Use) => { const cap = capOf(c, k); return cap === null || usedOf(u, k) < cap; };
  return ok(l.unit, l.unitUse) && ok(l.total, l.totalUse);
};
const any = (c: Caps) => c.people !== null || Object.keys(c.awards).length > 0;

/** Dải trần trên BTH: chỉ hiện mục có đặt trần; đủ = vàng, vượt = đỏ */
export function LimitBar({ l, unitName, awards }: { l: LimitView | null; unitName: string; awards: AwardOpt[] }) {
  if (!l || (!any(l.unit) && !any(l.total))) return null;
  const chips = (c: Caps, u: Use) => colsOf(awards, c).filter(({ k }) => capOf(c, k) !== null).map(({ k, name }) => {
    const cap = capOf(c, k)!, used = usedOf(u, k);
    const cls = used > cap ? "lim-over" : used === cap ? "lim-full" : "";
    return <span key={k} className={`lim-chip ${cls}`}>{name} <b>{used}/{cap}</b></span>;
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
export function LimitPanel({ periods, site, awards, defaultOpen }: { periods: LimitPeriod[]; site: boolean; awards: AwardOpt[]; defaultOpen?: boolean }) {
  if (!periods.length) return null;
  return <>{periods.map((p) => <PeriodLimits key={p.periodId} p={p} site={site} awards={awards} defaultOpen={defaultOpen} />)}</>;
}

function PeriodLimits({ p, site, awards, defaultOpen }: { p: LimitPeriod; site: boolean; awards: AwardOpt[]; defaultOpen?: boolean }) {
  const cols = colsOf(awards, p.def, p.total, ...p.units.flatMap((u) => (u.own ? [u.own] : [])));
  const letter = (i: number) => String.fromCharCode(65 + i);
  const [add, setAdd] = useState("");
  const [extra, setExtra] = useState<string[]>([]);
  // Mở / đóng do người dùng quyết định (không tự đóng lại sau khi Lưu làm mới dữ liệu)
  const [open, setOpen] = useState(() => defaultOpen ?? (p.editable && !any(p.def) && !any(p.total)));
  const own = p.units.filter((u) => u.own || extra.includes(u.id));
  const free = p.units.filter((u) => !u.own && !extra.includes(u.id));
  const unitWord = site ? "cụm công trình" : "phòng/ban";
  return (
    <details className="crit-card lim-card" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0">
          <h2 className="crit-title">Giới hạn đề xuất khen thưởng · {p.periodName}</h2>
          <span className="crit-sub">Trần số người và số suất từng nội dung khen thưởng · để trống = không giới hạn · Cấp 1 bị chặn ngay khi chọn vượt trần</span>
        </div>
      </summary>
      <div className="tbl-wrap mt-3"><table className="xl" style={{ minWidth: `${30 + cols.length * 8}rem` }}>
        <thead>
          <tr><th className="xl-n" />{Array.from({ length: cols.length + 2 + (p.editable ? 1 : 0) }, (_, i) => <th key={i}>{letter(i)}</th>)}</tr>
          <tr className="xl-h"><th className="xl-n">1</th><th className="text-left">Phạm vi</th>{cols.map(({ k, name }) => <th key={k}>{k === "people" ? "Số người tối đa" : `Suất “${name}”`}</th>)}<th>Đã dùng<span className="th-sub">{cols.map((c) => (c.k === "people" ? "người" : c.name)).join(" · ")}</span></th>{p.editable && <th />}</tr>
        </thead>
        <tbody>
          <Row p={p} cols={cols} n={2} unitId="" label={`Mỗi ${unitWord} (mức chung)`} caps={p.def} />
          <Row p={p} cols={cols} n={3} unitId="*" label={`Tổng toàn đợt (mọi ${unitWord})`} caps={p.total} use={p.totalUse} strong />
          {own.map((u, i) => <Row key={u.id} p={p} cols={cols} n={4 + i} unitId={u.id} label={u.name} sub="mức riêng (thay mức chung)" caps={u.own ?? NO_CAPS} use={u.use} removable />)}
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

function Row({ p, cols, n, unitId, label, sub, caps, use, strong, removable }: { p: LimitPeriod; cols: Col[]; n: number; unitId: string; label: string; sub?: string; caps: Caps; use?: Use; strong?: boolean; removable?: boolean }) {
  const router = useRouter();
  const init = Object.fromEntries(cols.map(({ k }) => { const c = capOf(caps, k); return [k, c === null ? "" : String(c)]; })) as Record<string, string>;
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const val = (k: string) => v[k] ?? "";
  const dirty = cols.some(({ k }) => val(k) !== (init[k] ?? ""));
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  const bad = cols.some(({ k }) => val(k).trim() !== "" && !/^\d{1,4}$/.test(val(k).trim()));
  const save = async (vals: Record<string, string> = v) => {
    setBusy(true); setErr(null);
    try {
      const awards = Object.fromEntries(cols.filter((c) => c.k !== "people").map(({ k }) => [k, num(vals[k] ?? "")]));
      await api("/api/khen-thuong/gioi-han", { body: { periodId: p.periodId, unitType: p.unitType, unitId, maxPeople: num(vals.people ?? ""), awards } });
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const over = (k: string) => { const c = capOf(caps, k); return !!use && c !== null && usedOf(use, k) > c; };
  return (
    <>
      <tr className={strong ? "xl-strong" : ""}>
        <td className="xl-n">{n}</td>
        <td className="text-left"><b>{label}</b>{sub && <div className="text-xs text-[var(--shell-muted)]">{sub}</div>}</td>
        {cols.map(({ k, name }) => (
          <td key={k} className={`xl-in ${over(k) ? "lim-over" : ""}`}>
            {p.editable ? <input inputMode="numeric" value={val(k)} placeholder="—" onChange={(e) => setV({ ...v, [k]: e.target.value })} aria-label={`${label} · ${name}`} /> : (capOf(caps, k) ?? "—")}
          </td>
        ))}
        <td className="tabular-nums text-xs">{use ? cols.map(({ k }) => usedOf(use, k)).join(" · ") : <span className="text-[var(--shell-muted)]">từng đơn vị</span>}</td>
        {p.editable && (
          <td className="whitespace-nowrap">
            <button type="button" className="btn btn-sm btn-primary" disabled={busy || !dirty || bad} onClick={() => save()}>Lưu</button>
            {removable && <button type="button" className="btn btn-sm ml-1" disabled={busy} title="Bỏ mức riêng — dùng lại mức chung" onClick={() => save(Object.fromEntries(cols.map(({ k }) => [k, ""])))}>✕</button>}
          </td>
        )}
      </tr>
      {(err || bad) && <tr><td /><td colSpan={cols.length + 2 + (p.editable ? 1 : 0)}>{bad ? <span className="text-xs text-red-700">Nhập số nguyên ≥ 0 (để trống = không giới hạn)</span> : <ErrorBox error={err} />}</td></tr>}
    </>
  );
}
