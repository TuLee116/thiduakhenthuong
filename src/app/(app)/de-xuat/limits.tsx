"use client";
/** Giới hạn trần đề xuất (BKS đặt): dải "đã dùng / trần" trên BTH + bảng đặt giới hạn cho BKS */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import type { AwardOpt } from "./awards";

/** Dải cấp bậc × giải: tối đa max người cấp bậc from → to (grades = các mã trong dải) cho giải award ("" = mọi giải) */
export type RangeCap = { from: string; to: string; award: string; max: number; grades: string[] };
type Caps = { people: number | null; awards: Record<string, number>; grades?: Record<string, number>; ranges?: RangeCap[] };
type Use = { people: number; awards: Record<string, number>; grades?: Record<string, number>; ranges?: number[] };
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use; me?: Caps; meUse?: Use };
export const NO_CAPS: Caps = { people: null, awards: {}, grades: {}, ranges: [] };
export const rangeName = (r: { from: string; to: string }) => (r.from === r.to ? r.from : `${r.from} → ${r.to}`);

/** Người đã chọn (để đếm dải phía giao diện — máy chủ vẫn kiểm tra lại) */
export type Pick = { userId: string; grade: string | null; award: string };
export const rangeUsed = (r: RangeCap, picks: Pick[], skip?: string) =>
  picks.filter((x) => x.userId !== skip && !!x.grade && r.grades.includes(x.grade) && (!r.award || x.award === r.award)).length;
/** Dải "mọi giải" đã đủ cho cấp bậc grade → không chọn thêm người */
export const rangeFullFor = (l: LimitView | null, grade: string | null, picks: Pick[]) =>
  !!grade && (l?.me?.ranges ?? []).find((r) => !r.award && r.grades.includes(grade) && rangeUsed(r, picks) >= r.max) || null;
/** Dải của giải award đã đủ cho cấp bậc grade (không tính chính người đang đổi) */
export const rangeFullAward = (l: LimitView | null, grade: string | null, award: string, picks: Pick[], self: string) =>
  !!grade && (l?.me?.ranges ?? []).find((r) => r.award === award && r.grades.includes(grade) && rangeUsed(r, picks, self) >= r.max) || null;

/** Khung "Giới hạn chọn của bạn" (Bước 1 — khung Đã chọn) */
export function RangeQuota({ l, picks, awards }: { l: LimitView | null; picks: Pick[]; awards: AwardOpt[] }) {
  const rs = l?.me?.ranges ?? [];
  if (!rs.length) return null;
  const aname = (k: string) => (k ? awards.find((a) => a.code === k)?.name ?? k : "Mọi giải");
  return (
    <aside className="rq" aria-label="Giới hạn chọn cá nhân do BKS đặt">
      <div className="rq-h">Giới hạn chọn của bạn<span>BKS đặt</span></div>
      <ul className="rq-list">
        {rs.map((r, i) => {
          const used = rangeUsed(r, picks);
          const cls = used > r.max ? "is-over" : used === r.max ? "is-full" : "";
          return (
            <li key={i} className={cls}>
              <div className="rq-k"><span className="rq-g">Cấp bậc {rangeName(r)}</span><span className="rq-a">{aname(r.award)}</span></div>
              <div className="rq-v"><b>{used}</b>/{r.max}</div>
              <div className="rq-bar" aria-hidden><i style={{ width: `${r.max ? Math.min(100, (used / r.max) * 100) : 100}%` }} /></div>
            </li>
          );
        })}
      </ul>
      <p className="rq-note">“Mọi giải” đếm khi chọn người · giải cụ thể đếm khi chọn nội dung khen thưởng ở Bước 2.</p>
    </aside>
  );
}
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
const anyR = (c: Caps | undefined) => any(c) || !!c?.ranges?.length;

/** Dải trần trên BTH: chỉ hiện mục có đặt trần; đủ = vàng, vượt = đỏ */
export function LimitBar({ l, unitName, awards, meLabel = "BTH của bạn", ranges = true }: { l: LimitView | null; unitName: string; awards: AwardOpt[]; meLabel?: string; ranges?: boolean }) {
  const showMe = ranges ? anyR(l?.me) : any(l?.me);
  if (!l || (!any(l.unit) && !any(l.total) && !showMe)) return null;
  const rchips = (c: Caps, u: Use) => (ranges ? c.ranges ?? [] : []).map((r, i) => {
    const used = u.ranges?.[i] ?? 0;
    return <span key={`r${i}`} className={`lim-chip ${used > r.max ? "lim-over" : used === r.max ? "lim-full" : ""}`}>Cấp bậc {rangeName(r)} · {r.award ? awards.find((a) => a.code === r.award)?.short ?? r.award : "mọi giải"} <b>{used}/{r.max}</b></span>;
  });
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
      {showMe && l.me && l.meUse && <span className="lim-g"><i>{meLabel}</i>{chips(l.me, l.meUse)}{rchips(l.me, l.meUse)}</span>}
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
      <RangeSection p={p} awards={awards} />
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

/** Giới hạn chọn cá nhân theo DẢI CẤP BẬC × GIẢI cho Cấp 1: mức chung + mức riêng từng Cấp 1 */
function RangeSection({ p, awards }: { p: LimitPeriod; awards: AwardOpt[] }) {
  const [extra, setExtra] = useState<string[]>([]);
  const [add, setAdd] = useState("");
  const own = p.proposers.filter((u) => u.own?.ranges?.length || extra.includes(u.id));
  const free = p.proposers.filter((u) => !u.own?.ranges?.length && !extra.includes(u.id));
  if (!p.editable && !p.pdef.ranges?.length && !own.length) return null;
  return (
    <div className="rg-sec">
      <div className="rg-sec-h"><b>Giới hạn chọn cá nhân theo cấp bậc × giải — mỗi Cấp 1</b><span>Chọn được từ cấp bậc … đến cấp bậc … cho giải … tối đa bao nhiêu người · hiện ở Bước 1 của Cấp 1 · “Mọi giải” = đếm ngay khi chọn người</span></div>
      <RangeEditor p={p} awards={awards} unitId="@" label="Mỗi Cấp 1 (mức chung)" ranges={p.pdef.ranges ?? []} />
      {own.map((u) => <RangeEditor key={u.id} p={p} awards={awards} unitId={`@${u.id}`} label={u.name} sub="mức riêng — thay mức chung" ranges={u.own?.ranges ?? []} used={u.own?.ranges?.length ? u.use.ranges : undefined} />)}
      {p.editable && free.length > 0 && (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <select className="input !w-auto !py-1 text-sm" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="Chọn Cấp 1 đặt dải riêng">
            <option value="">— Dải riêng cho Cấp 1… —</option>
            {free.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button type="button" className="btn btn-sm" disabled={!add} onClick={() => { setExtra((x) => [...x, add]); setAdd(""); }}>+ Thêm</button>
        </div>
      )}
    </div>
  );
}

type RRow = { from: string; to: string; award: string; max: string };
function RangeEditor({ p, awards, unitId, label, sub, ranges, used }: { p: LimitPeriod; awards: AwardOpt[]; unitId: string; label: string; sub?: string; ranges: RangeCap[]; used?: number[] }) {
  const router = useRouter();
  const init: RRow[] = ranges.map((r) => ({ from: r.from, to: r.to, award: r.award, max: String(r.max) }));
  const [rows, setRows] = useState<RRow[]>(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const dirty = JSON.stringify(rows) !== JSON.stringify(init);
  const bad = rows.some((r) => !r.from || !r.to || !/^\d{1,4}$/.test(r.max.trim()));
  const first = p.grades[0]?.code ?? "";
  const set = (i: number, k: keyof RRow, v: string) => setRows((x) => x.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await api("/api/khen-thuong/gioi-han/dai", { body: { periodId: p.periodId, unitType: p.unitType, unitId, ranges: rows.map((r) => ({ from: r.from, to: r.to, award: r.award, max: Number(r.max) })) } });
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const gsel = (v: string, on: (v: string) => void, aria: string) => (
    <select className="input !py-1 text-sm" value={v} disabled={!p.editable} onChange={(e) => on(e.target.value)} aria-label={aria}>
      {p.grades.map((g) => <option key={g.code} value={g.code}>{g.code} — {g.name}</option>)}
    </select>
  );
  return (
    <div className="rg-box">
      <div className="rg-box-h"><b>{label}</b>{sub && <span>{sub}</span>}</div>
      <div className="tbl-wrap"><table className="xl rg-tbl">
        <thead><tr className="xl-h"><th>Từ cấp bậc</th><th>Đến cấp bậc</th><th>Giải thưởng</th><th className="w-24">Tối đa (người)</th>{used && <th className="w-20">Đã chọn</th>}{p.editable && <th className="w-10" />}</tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const u = used && i < init.length && JSON.stringify(r) === JSON.stringify(init[i]) ? used[i] : null;
            return (
              <tr key={i}>
                <td className="xl-in">{gsel(r.from, (v) => set(i, "from", v), "Từ cấp bậc")}</td>
                <td className="xl-in">{gsel(r.to, (v) => set(i, "to", v), "Đến cấp bậc")}</td>
                <td className="xl-in">
                  <select className="input !py-1 text-sm" value={r.award} disabled={!p.editable} onChange={(e) => set(i, "award", e.target.value)} aria-label="Giải thưởng">
                    <option value="">Mọi giải (đếm khi chọn người)</option>
                    {awards.filter((a) => a.active || a.code === r.award).map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
                  </select>
                </td>
                <td className="xl-in">{p.editable ? <input inputMode="numeric" value={r.max} onChange={(e) => set(i, "max", e.target.value)} aria-label="Tối đa" /> : r.max}</td>
                {used && <td className={`tabular-nums ${u !== null && u > Number(r.max) ? "lim-over" : ""}`}>{u ?? "—"}</td>}
                {p.editable && <td><button type="button" className="btn btn-sm" title="Xoá dòng" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>✕</button></td>}
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={6} className="text-sm text-[var(--shell-muted)]">Chưa đặt — không giới hạn theo cấp bậc × giải.</td></tr>}
        </tbody>
      </table></div>
      {p.editable && (
        <div className="mt-2 flex items-center gap-2">
          <button type="button" className="btn btn-sm" onClick={() => setRows((x) => [...x, { from: first, to: first, award: "", max: "1" }])}>+ Thêm dòng</button>
          <button type="button" className="btn btn-sm btn-primary" disabled={busy || !dirty || bad} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>
          {bad && <span className="text-xs text-red-700">Nhập số nguyên ≥ 0 ở cột Tối đa</span>}
        </div>
      )}
      {err && <ErrorBox error={err} />}
    </div>
  );
}
