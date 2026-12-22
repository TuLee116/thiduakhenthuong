"use client";
/** Giới hạn trần đề xuất (BKS đặt): dải "đã dùng / trần" trên BTH + bảng đặt giới hạn cho BKS */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import type { AwardOpt } from "./awards";

type Caps = { people: number | null; awards: Record<string, number>; grades?: Record<string, number> };
type Use = { people: number; awards: Record<string, number>; grades?: Record<string, number> };
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use; me?: Caps; meUse?: Use };
export const NO_CAPS: Caps = { people: null, awards: {}, grades: {} };
type GradeOpt = { code: string; name: string };

/** Cột trần: "people" · "g:<mã cấp bậc>" · mã từng danh hiệu (danh hiệu đã ẩn vẫn hiện nếu còn trần / còn người) */
type Col = { k: string; name: string };
const G = "g:";
const capOf = (c: Caps, k: string) => (k === "people" ? c.people : k.startsWith(G) ? c.grades?.[k.slice(2)] ?? null : k in c.awards ? c.awards[k] : null);
const usedOf = (u: Use, k: string) => (k === "people" ? u.people : k.startsWith(G) ? u.grades?.[k.slice(2)] ?? 0 : u.awards[k] ?? 0);
const colsOf = (awards: AwardOpt[], grades: string[], ...cs: Caps[]): Col[] => [
  { k: "people", name: "Số người" },
  ...grades.map((g) => ({ k: G + g, name: g })),
  ...awards.filter((a) => a.active || cs.some((c) => a.code in c.awards)).map((a) => ({ k: a.code, name: a.short })),
];
const gradeKeys = (...cs: Caps[]) => [...new Set(cs.flatMap((c) => Object.keys(c.grades ?? {})))];

/** Còn suất (đơn vị, toàn đợt, BTH của Cấp 1) — k: "people" | mã danh hiệu | "g:<cấp bậc>" — phía máy chủ vẫn kiểm tra lại */
export const hasRoom = (l: LimitView | null, k: string) => {
  if (!l) return true;
  const ok = (c: Caps | undefined, u: Use | undefined) => { if (!c || !u) return true; const cap = capOf(c, k); return cap === null || usedOf(u, k) < cap; };
  return ok(l.unit, l.unitUse) && ok(l.total, l.totalUse) && ok(l.me, l.meUse);
};
/** Còn chỗ cho 1 người cấp bậc grade (số người + cấp bậc) */
export const hasRoomFor = (l: LimitView | null, grade: string | null) => hasRoom(l, "people") && (!grade || hasRoom(l, G + grade));
const any = (c: Caps | undefined) => !!c && (c.people !== null || Object.keys(c.awards).length > 0 || Object.keys(c.grades ?? {}).length > 0);

/** Dải trần trên BTH: chỉ hiện mục có đặt trần; đủ = vàng, vượt = đỏ */
export function LimitBar({ l, unitName, awards, meLabel = "BTH của bạn" }: { l: LimitView | null; unitName: string; awards: AwardOpt[]; meLabel?: string }) {
  if (!l || (!any(l.unit) && !any(l.total) && !any(l.me))) return null;
  const chips = (c: Caps, u: Use) => colsOf(awards, gradeKeys(c), c).filter(({ k }) => capOf(c, k) !== null).map(({ k, name }) => {
    const cap = capOf(c, k)!, used = usedOf(u, k);
    const cls = used > cap ? "lim-over" : used === cap ? "lim-full" : "";
    return <span key={k} className={`lim-chip ${cls}`}>{k.startsWith(G) ? `Cấp bậc ${name}` : name} <b>{used}/{cap}</b></span>;
  });
  return (
    <div className="lim-bar" aria-label="Giới hạn đề xuất do BKS đặt">
      <span className="lim-t">Giới hạn BKS</span>
      {any(l.unit) && <span className="lim-g"><i>{unitName}</i>{chips(l.unit, l.unitUse)}</span>}
      {any(l.total) && <span className="lim-g"><i>Toàn đợt</i>{chips(l.total, l.totalUse)}</span>}
      {any(l.me) && l.me && l.meUse && <span className="lim-g"><i>{meLabel}</i>{chips(l.me, l.meUse)}</span>}
    </div>
  );
}

export type LimitPeriod = {
  periodId: string; periodName: string; unitType: "SITE" | "BLOCK"; editable: boolean; def: Caps; total: Caps; totalUse: Use; pdef: Caps; grades: GradeOpt[];
  units: { id: string; name: string; own: Caps | null; use: Use }[];
  proposers: { id: string; name: string; own: Caps | null; use: Use }[];
};

/** BKS đặt giới hạn: dạng bảng tính — mức chung mỗi đơn vị, tổng toàn đợt, mức riêng từng đơn vị (trống = không giới hạn) */
export function LimitPanel({ periods, site, awards, defaultOpen }: { periods: LimitPeriod[]; site: boolean; awards: AwardOpt[]; defaultOpen?: boolean }) {
  if (!periods.length) return null;
  return <>{periods.map((p) => <PeriodLimits key={p.periodId} p={p} site={site} awards={awards} defaultOpen={defaultOpen} />)}</>;
}

function PeriodLimits({ p, site, awards, defaultOpen }: { p: LimitPeriod; site: boolean; awards: AwardOpt[]; defaultOpen?: boolean }) {
  const allCaps = [p.def, p.total, p.pdef, ...p.units.flatMap((u) => (u.own ? [u.own] : [])), ...p.proposers.flatMap((u) => (u.own ? [u.own] : []))];
  const [addG, setAddG] = useState<string[]>([]);
  const order = p.grades.map((g) => g.code);
  const gs = [...new Set([...gradeKeys(...allCaps), ...addG])].sort((x, y) => order.indexOf(x) - order.indexOf(y));
  const cols = colsOf(awards, gs, ...allCaps);
  const freeG = p.grades.filter((g) => !gs.includes(g.code));
  const letter = (i: number) => String.fromCharCode(65 + i);
  const [add, setAdd] = useState("");
  const [extra, setExtra] = useState<string[]>([]);
  const [addP, setAddP] = useState("");
  const [extraP, setExtraP] = useState<string[]>([]);
  // Mở / đóng do người dùng quyết định (không tự đóng lại sau khi Lưu làm mới dữ liệu)
  const [open, setOpen] = useState(() => defaultOpen ?? (p.editable && !any(p.def) && !any(p.total)));
  const own = p.units.filter((u) => u.own || extra.includes(u.id));
  const free = p.units.filter((u) => !u.own && !extra.includes(u.id));
  const ownP = p.proposers.filter((u) => u.own || extraP.includes(u.id));
  const freeP = p.proposers.filter((u) => !u.own && !extraP.includes(u.id));
  const unitWord = site ? "cụm công trình" : "phòng/ban";
  const span = cols.length + 2 + (p.editable ? 1 : 0);
  const head = (k: string, name: string) => (k === "people" ? "Số người tối đa" : k.startsWith(G) ? <>Cấp bậc <b>{name}</b><span className="th-sub">{p.grades.find((g) => g.code === name)?.name}</span></> : `Suất “${name}”`);
  return (
    <details className="crit-card lim-card" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0">
          <h2 className="crit-title">Giới hạn đề xuất khen thưởng · {p.periodName}</h2>
          <span className="crit-sub">Trần số người, số người theo cấp bậc và số suất từng nội dung khen thưởng · theo {unitWord} và theo từng Cấp 1 · để trống = không giới hạn · Cấp 1 bị chặn ngay khi chọn vượt trần</span>
        </div>
      </summary>
      <div className="tbl-wrap mt-3"><table className="xl" style={{ minWidth: `${30 + cols.length * 8}rem` }}>
        <thead>
          <tr><th className="xl-n" />{Array.from({ length: span }, (_, i) => <th key={i}>{letter(i)}</th>)}</tr>
          <tr className="xl-h"><th className="xl-n">1</th><th className="text-left">Phạm vi</th>{cols.map(({ k, name }) => <th key={k}>{head(k, name)}</th>)}<th>Đã dùng<span className="th-sub">{cols.map((c) => (c.k === "people" ? "người" : c.name)).join(" · ")}</span></th>{p.editable && <th />}</tr>
        </thead>
        <tbody>
          <tr className="lim-sec"><td className="xl-n" /><td colSpan={span}>Theo {unitWord}</td></tr>
          <Row p={p} cols={cols} n={2} unitId="" label={`Mỗi ${unitWord} (mức chung)`} caps={p.def} />
          <Row p={p} cols={cols} n={3} unitId="*" label={`Tổng toàn đợt (mọi ${unitWord})`} caps={p.total} use={p.totalUse} strong />
          {own.map((u, i) => <Row key={u.id} p={p} cols={cols} n={4 + i} unitId={u.id} label={u.name} sub="mức riêng (thay mức chung)" caps={u.own ?? NO_CAPS} use={u.use} removable />)}
          <tr className="lim-sec"><td className="xl-n" /><td colSpan={span}>Theo Cấp 1 (người đề xuất — đếm người trong BTH của chính người đó)</td></tr>
          <Row p={p} cols={cols} n={4 + own.length} unitId="@" label="Mỗi Cấp 1 (mức chung)" caps={p.pdef} useNote="từng Cấp 1" />
          {ownP.map((u, i) => <Row key={u.id} p={p} cols={cols} n={5 + own.length + i} unitId={`@${u.id}`} label={u.name} sub="Cấp 1 · mức riêng (thay mức chung)" caps={u.own ?? NO_CAPS} use={u.use} removable />)}
        </tbody>
      </table></div>
      {p.editable && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {freeG.length > 0 && (
            <span className="flex items-center gap-2">
              <select className="input !w-auto !py-1 text-sm" value="" onChange={(e) => e.target.value && setAddG((x) => [...x, e.target.value])} aria-label="Thêm cột cấp bậc">
                <option value="">+ Cột cấp bậc…</option>
                {freeG.map((g) => <option key={g.code} value={g.code}>{g.code} — {g.name}</option>)}
              </select>
            </span>
          )}
          {free.length > 0 && (
            <span className="flex items-center gap-2">
              <select className="input !w-auto !py-1 text-sm" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="Chọn đơn vị đặt mức riêng">
                <option value="">— Mức riêng cho {unitWord}… —</option>
                {free.map((u) => <option key={u.id} value={u.id}>{u.name}{u.use.people ? ` (đang ${u.use.people} người)` : ""}</option>)}
              </select>
              <button type="button" className="btn btn-sm" disabled={!add} onClick={() => { setExtra((x) => [...x, add]); setAdd(""); }}>+ Thêm dòng</button>
            </span>
          )}
          {freeP.length > 0 && (
            <span className="flex items-center gap-2">
              <select className="input !w-auto !py-1 text-sm" value={addP} onChange={(e) => setAddP(e.target.value)} aria-label="Chọn Cấp 1 đặt mức riêng">
                <option value="">— Mức riêng cho Cấp 1… —</option>
                {freeP.map((u) => <option key={u.id} value={u.id}>{u.name}{u.use.people ? ` (đang ${u.use.people} người)` : ""}</option>)}
              </select>
              <button type="button" className="btn btn-sm" disabled={!addP} onClick={() => { setExtraP((x) => [...x, addP]); setAddP(""); }}>+ Thêm dòng</button>
            </span>
          )}
        </div>
      )}
    </details>
  );
}

function Row({ p, cols, n, unitId, label, sub, caps, use, strong, removable, useNote = "từng đơn vị" }: { p: LimitPeriod; cols: Col[]; n: number; unitId: string; label: string; sub?: string; caps: Caps; use?: Use; strong?: boolean; removable?: boolean; useNote?: string }) {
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
      const awards = Object.fromEntries(cols.filter((c) => c.k !== "people" && !c.k.startsWith(G)).map(({ k }) => [k, num(vals[k] ?? "")]));
      const grades = Object.fromEntries(cols.filter((c) => c.k.startsWith(G)).map(({ k }) => [k.slice(2), num(vals[k] ?? "")]));
      await api("/api/khen-thuong/gioi-han", { body: { periodId: p.periodId, unitType: p.unitType, unitId, maxPeople: num(vals.people ?? ""), awards, grades } });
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
        <td className="tabular-nums text-xs">{use ? cols.map(({ k }) => usedOf(use, k)).join(" · ") : <span className="text-[var(--shell-muted)]">{useNote}</span>}</td>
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
