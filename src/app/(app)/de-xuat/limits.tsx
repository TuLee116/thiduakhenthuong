"use client";
/**
 * Giới hạn đề xuất (BKS đặt) — 1 DANH SÁCH QUY TẮC: phạm vi · cấp bậc từ → đến · giải · tối đa N người.
 * Dải "đã dùng / tối đa" trên BTH, khung "Giới hạn chọn của bạn" ở Bước 1, bảng BKS đặt quy tắc.
 */
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { isOther, shortAward, type AwardOpt } from "./awards";

/** grades null = mọi cấp bậc · award "" = mọi giải (đếm khi chọn người) */
export type RangeCap = { from: string; to: string; award: string; max: number; grades: string[] | null };
type Caps = { people: number | null; awards: Record<string, number>; grades?: Record<string, number>; ranges?: RangeCap[] };
type Use = { people: number; awards: Record<string, number>; grades?: Record<string, number>; ranges?: number[] };
export type LimitView = { unit: Caps; unitUse: Use; total: Caps; totalUse: Use; me?: Caps; meUse?: Use };
export const NO_CAPS: Caps = { people: null, awards: {}, grades: {}, ranges: [] };
export const rangeName = (r: { from: string; to: string }) => (!r.from ? "Mọi cấp bậc" : r.from === r.to || !r.to ? r.from : `${r.from} → ${r.to}`);

/** Người đã chọn trong BTH của mình (đếm phía giao diện — máy chủ vẫn kiểm tra lại) */
export type Pick = { userId: string; grade: string | null; award: string };
const covers = (r: RangeCap, grade: string | null) => !r.grades || (!!grade && r.grades.includes(grade));
export const rangeUsed = (r: RangeCap, picks: Pick[], skip?: string) => picks.filter((x) => x.userId !== skip && covers(r, x.grade) && (!r.award || x.award === r.award)).length;

type Tier = { key: "unit" | "total" | "me"; r: RangeCap; used: number };
/** Quy tắc của 3 tầng kèm số đã dùng: tầng Cấp 1 đếm theo danh sách đang chọn (tức thì), đơn vị / toàn đợt theo máy chủ */
const tiersOf = (l: LimitView | null, picks: Pick[], skip?: string): Tier[] => {
  if (!l) return [];
  const t = (key: Tier["key"], c?: Caps, u?: Use): Tier[] => (c?.ranges ?? []).map((r, i) => ({ key, r, used: key === "me" ? rangeUsed(r, picks, skip) : u?.ranges?.[i] ?? 0 }));
  return [...t("me", l.me, l.meUse), ...t("unit", l.unit, l.unitUse), ...t("total", l.total, l.totalUse)];
};
/** Quy tắc "mọi giải" đã đủ cho cấp bậc grade → không chọn thêm người */
export const fullFor = (l: LimitView | null, grade: string | null, picks: Pick[]) => tiersOf(l, picks).find((x) => !x.r.award && covers(x.r, grade) && x.used >= x.r.max) ?? null;
/** Quy tắc của giải award đã đủ cho cấp bậc grade (không tính chính người đang đổi) */
export const fullAward = (l: LimitView | null, grade: string | null, award: string, picks: Pick[], self: string) =>
  tiersOf(l, picks, self).find((x) => x.r.award === award && covers(x.r, grade) && x.used >= x.r.max) ?? null;
const TIER: Record<Tier["key"], string> = { me: "Của bạn", unit: "Đơn vị", total: "Toàn đợt" };
const shortName = (awards: AwardOpt[], k: string) => { const a = awards.find((x) => x.code === k); return a ? shortAward(a) : k; };
const aname = (awards: AwardOpt[], k: string, short = false) => (k ? (short ? awards.find((a) => a.code === k)?.short : awards.find((a) => a.code === k)?.name) ?? k : "Mọi giải");
export const ruleText = (r: RangeCap, awards: AwardOpt[]) => `${rangeName(r)} · ${aname(awards, r.award, true)}`;

/** Dải "Giới hạn chọn" (Bước 1 — trên 2 khung): mỗi quy tắc 1 thẻ, kèm hướng dẫn đọc */
export function RangeQuota({ l, picks, awards, unit = true, unitName, other = null }: { /** Giải khác: người đang giữ suất (1 người / 1 giải mỗi Cấp 1); null = không có giải khác */ other?: { name: string; award: string }[] | null; l: LimitView | null; picks: Pick[]; awards: AwardOpt[]; unit?: boolean; unitName?: string }) {
  const ts = tiersOf(l, picks).filter((x) => unit || x.key !== "unit");
  if (!ts.length && !other) return null;
  const full = ts.filter((x) => x.used >= x.r.max).length + (other?.length ? 1 : 0);
  return (
    <section className="rq" aria-label="Giới hạn chọn cá nhân do BKS đặt">
      <div className="rq-h">
        <span className="rq-t">Giới hạn chọn <em>BKS đặt</em></span>
        <QuotaGuide />
        {full > 0 && <span className="rq-flag">{full}/{ts.length + (other ? 1 : 0)} đã đủ</span>}
      </div>
      <ul className="rq-list">
        {ts.map((x, i) => {
          const cls = x.used > x.r.max ? "is-over" : x.used === x.r.max ? "is-full" : "";
          return (
            <li key={i} className={cls} title={`${rangeName(x.r)} · ${aname(awards, x.r.award)}${x.key !== "me" ? ` · ${x.key === "unit" && unitName ? unitName : TIER[x.key]}` : ""}`}>
              <div className="rq-k"><span className="rq-g">{rangeName(x.r)}</span><span className="rq-a">{x.r.award ? shortName(awards, x.r.award) : "Mọi giải"}{x.key !== "me" && ` · ${x.key === "unit" && unitName ? unitName : TIER[x.key]}`}</span></div>
              <div className="rq-v"><b>{x.used}</b>/{x.r.max}</div>
              <div className="rq-bar" aria-hidden><i style={{ width: `${x.r.max ? Math.min(100, (x.used / x.r.max) * 100) : 100}%` }} /></div>
            </li>
          );
        })}
        {other && (
          <li className={other.length > 1 ? "is-over" : other.length ? "is-full" : ""} title={other.length ? other.map((x) => `${x.name} — ${aname(awards, x.award)}`).join(" · ") : `Chọn 1 người duy nhất cho 1 trong các giải: ${awards.filter((a) => a.active && isOther(a.code)).map((a) => a.name).join(" · ")}`}>
            <div className="rq-k"><span className="rq-g">Giải khác</span><span className="rq-a">{other.length ? other.map((x) => x.name).join(", ") : "1 người · 1 giải"}</span></div>
            <div className="rq-v"><b>{other.length}</b>/1</div>
            <div className="rq-bar" aria-hidden><i style={{ width: other.length ? "100%" : "0%" }} /></div>
          </li>
        )}
      </ul>
    </section>
  );
}

/** Nút "Cách đọc" + hộp hướng dẫn trực quan (thẻ mẫu có chú thích, 3 trạng thái màu, các bước phân bổ) — cùng kiểu "Mẫu nhập" của phiếu KPI */
function QuotaGuide() {
  const ref = useRef<HTMLDialogElement>(null);
  const card = (g: string, a: string, used: number, max: number, cls = "") => (
    <li className={cls}><div className="rq-k"><span className="rq-g">{g}</span><span className="rq-a">{a}</span></div><div className="rq-v"><b>{used}</b>/{max}</div><div className="rq-bar" aria-hidden><i style={{ width: `${Math.min(100, (used / max) * 100)}%` }} /></div></li>
  );
  return (
    <>
      <button type="button" className="smp-btn" onClick={() => ref.current?.showModal()} title="Xem hướng dẫn đọc giới hạn chọn">
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z" /><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z" /></svg>
        Cách đọc
      </button>
      <dialog ref={ref} className="smp-dlg" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="smp-head">
          <div><div className="smp-eyebrow">Hướng dẫn · Cấp 1 – chọn người đề xuất</div><h3>Đọc “Giới hạn chọn” do BKS đặt</h3></div>
          <button type="button" className="smp-x" onClick={() => ref.current?.close()} aria-label="Đóng">✕</button>
        </div>
        <p className="smp-warn">Ví dụ minh hoạ — số liệu <b>giả định</b>. Giới hạn thật do Ban Kiểm soát đặt cho đợt.</p>
        <div className="rqg">
          <div className="rqg-sample">
            <ul className="rq-list rqg-one">{card("3A → 2C", "Hoàn thành tốt", 3, 5)}</ul>
            <ol className="rqg-call">
              <li><b>3A → 2C</b> — nhóm cấp bậc: mọi CBNV có cấp bậc từ 3A đến 2C (3A, 2D, 2C).</li>
              <li><b>Hoàn thành tốt</b> — giải áp dụng. Ghi “Mọi giải” = tính mọi người được chọn, chưa cần chọn giải.</li>
              <li><b>3/5</b> — đã chọn 3 người, tối đa 5 người. Thanh dưới = mức đã dùng.</li>
            </ol>
          </div>
          <div className="rqg-states">
            <div className="rqg-h">3 trạng thái</div>
            <ul className="rq-list">
              {card("5 → 3B", "Còn chỗ — chọn thêm được", 2, 4)}
              {card("3A → 2C", "Đã đủ — không chọn thêm", 4, 4, "is-full")}
              {card("5 → 3B", "Vượt — phải bỏ bớt / đổi giải", 11, 10, "is-over")}
            </ul>
          </div>
        </div>
        <div className="tbl-wrap"><table className="tbl smp-tbl">
          <thead><tr><th className="w-14">Bước</th><th>Thao tác</th><th>Giới hạn thay đổi thế nào</th></tr></thead>
          <tbody>
            <tr><td className="font-mono text-xs">1</td><td>Mở chức danh ở khung <b>trái</b>, bấm tên để đưa sang khung phải</td><td className="smp-note">Thẻ “Mọi giải” của nhóm cấp bậc người đó tăng 1. Thẻ đã đủ → tên ở khung trái bị khoá.</td></tr>
            <tr><td className="font-mono text-xs">2</td><td>Ở khung <b>phải</b>, chọn giải cho từng người (nhóm vàng “Chưa chọn giải” ở trên cùng)</td><td className="smp-note">Thẻ của giải đó tăng 1. Giải đã đủ hiện “(hết suất)”, không chọn được.</td></tr>
            <tr><td className="font-mono text-xs">3</td><td>Còn người chưa có giải hoặc có thẻ đỏ</td><td className="smp-note">Đổi sang giải còn chỗ, hoặc bấm × bỏ người. Có thẻ đỏ thì chưa gửi BKS được.</td></tr>
          </tbody>
        </table></div>
      </dialog>
    </>
  );
}

/** Dải giới hạn trên BTH: đủ = vàng, vượt = đỏ */
export function LimitBar({ l, unitName, awards, meLabel = "BTH của bạn", hideMe }: { l: LimitView | null; unitName: string; awards: AwardOpt[]; meLabel?: string; hideMe?: boolean }) {
  const ts = tiersOf(l, []).filter((x) => !(hideMe && x.key === "me"));
  if (!l || !ts.length) return null;
  const used = (x: Tier) => (x.key === "me" ? l.meUse?.ranges?.[l.me?.ranges?.indexOf(x.r) ?? -1] ?? 0 : x.used);
  const label = { me: meLabel, unit: unitName || "Đơn vị", total: "Toàn đợt" };
  return (
    <div className="lim-bar" aria-label="Giới hạn đề xuất do BKS đặt">
      <span className="lim-t">Giới hạn BKS</span>
      {(["me", "unit", "total"] as const).map((k) => {
        const xs = ts.filter((x) => x.key === k);
        return xs.length > 0 && (
          <span key={k} className="lim-g"><i>{label[k]}</i>{xs.map((x, i) => { const u = used(x); return <span key={i} className={`lim-chip ${u > x.r.max ? "lim-over" : u === x.r.max ? "lim-full" : ""}`}>{ruleText(x.r, awards)} <b>{u}/{x.r.max}</b></span>; })}</span>
        );
      })}
    </div>
  );
}

type GradeOpt = { code: string; name: string };
type RuleRow = { scope: string; from: string; to: string; award: string; max: number; used: number | null; peak: number | null };
export type LimitPeriod = {
  periodId: string; periodName: string; unitType: "SITE" | "BLOCK"; editable: boolean; grades: GradeOpt[]; rules: RuleRow[];
  units: { id: string; name: string }[]; proposers: { id: string; name: string }[];
};

/** BKS đặt giới hạn: 1 bảng quy tắc cho mỗi đợt + loại đơn vị */
export function LimitPanel({ periods, site, awards, defaultOpen, hidePeriod }: { periods: LimitPeriod[]; site: boolean; awards: AwardOpt[]; defaultOpen?: boolean; hidePeriod?: boolean }) {
  if (!periods.length) return null;
  return <>{periods.map((p) => <RuleEditor key={p.periodId} p={p} site={site} awards={awards} defaultOpen={defaultOpen} hidePeriod={hidePeriod} />)}</>;
}

type Draft = { id: number; scope: string; from: string; to: string; award: string; max: string; orig?: RuleRow };
function RuleEditor({ p, site, awards, defaultOpen, hidePeriod }: { p: LimitPeriod; site: boolean; awards: AwardOpt[]; defaultOpen?: boolean; hidePeriod?: boolean }) {
  const router = useRouter();
  const unitWord = site ? "cụm công trình" : "phòng/ban";
  const scopeRank = (k: string) => (k === "" ? 0 : k === "*" ? 1 : k === "@" ? 3 : k.startsWith("@") ? 4 : 2);
  const scopeName = (k: string) => k === "" ? `Mỗi ${unitWord}` : k === "*" ? "Toàn đợt" : k === "@" ? "Mỗi Cấp 1" : k.startsWith("@") ? `Cấp 1 · ${p.proposers.find((u) => u.id === k.slice(1))?.name ?? "—"}` : p.units.find((u) => u.id === k)?.name ?? "—";
  const init = (): Draft[] => [...p.rules].sort((a, b) => scopeRank(a.scope) - scopeRank(b.scope) || scopeName(a.scope).localeCompare(scopeName(b.scope), "vi"))
    .map((r, i) => ({ id: i, scope: r.scope, from: r.from, to: r.to, award: r.award, max: String(r.max), orig: r }));
  const [rows, setRows] = useState<Draft[]>(init);
  const [seq, setSeq] = useState(p.rules.length);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [open, setOpen] = useState(() => defaultOpen ?? false);
  const same = (d: Draft) => !!d.orig && d.scope === d.orig.scope && d.from === d.orig.from && (d.from ? d.to : "") === (d.orig.from ? d.orig.to : "") && d.award === d.orig.award && d.max === String(d.orig.max);
  const dirty = rows.length !== p.rules.length || rows.some((d) => !same(d));
  const bad = rows.some((d) => !/^\d{1,4}$/.test(d.max.trim()));
  const set = (id: number, patch: Partial<Draft>) => setRows((x) => x.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const add = () => { setRows((x) => [...x, { id: seq, scope: "@", from: "", to: "", award: "", max: "1" }]); setSeq(seq + 1); };
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await api("/api/khen-thuong/gioi-han", { body: { periodId: p.periodId, unitType: p.unitType, rules: rows.map((d) => ({ scope: d.scope, from: d.from, to: d.from ? d.to || d.from : "", award: d.award, max: Number(d.max) })) } });
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const usedText = (d: Draft) => {
    if (!same(d) || !d.orig) return <span className="text-[var(--shell-muted)]">—</span>;
    const { used, peak, max } = d.orig;
    const v = used ?? peak;
    if (v === null) return "—";
    return <span className={v > max ? "text-red-700 font-semibold" : v === max ? "text-amber-700 font-semibold" : ""}>{peak !== null ? "cao nhất " : ""}{v}/{max}</span>;
  };
  const gradeSel = (v: string, on: (v: string) => void, all: boolean, aria: string) => (
    <select className="input !py-1 text-sm" value={v} onChange={(e) => on(e.target.value)} aria-label={aria}>
      {all && <option value="">Mọi cấp bậc</option>}
      {p.grades.map((g) => <option key={g.code} value={g.code}>{g.code} — {g.name}</option>)}
    </select>
  );
  return (
    <details className="crit-card lim-card" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0 flex-1">
          <h2 className="crit-title">Giới hạn đề xuất · {site ? "Công trình" : "Phòng/Ban"}{hidePeriod ? "" : ` · ${p.periodName}`}</h2>
          <span className="crit-sub">{p.rules.length ? `${p.rules.length} quy tắc` : "Chưa đặt — không giới hạn"} · Cấp 1 bị chặn ngay khi chọn vượt</span>
        </div>
      </summary>
      <div className="mt-3 space-y-2">
        <div className="tbl-wrap"><table className="tbl rl-tbl text-sm">
          <thead><tr><th className="w-8">#</th><th style={{ width: "16rem" }}>Phạm vi</th><th>Cấp bậc</th><th style={{ width: "15rem" }}>Giải thưởng</th><th className="w-24 text-center">Tối đa</th><th className="w-32">Đã dùng</th>{p.editable && <th className="w-10" />}</tr></thead>
          <tbody>
            {rows.map((d, i) => p.editable ? (
              <tr key={d.id}>
                <td className="text-[var(--shell-muted)]">{i + 1}</td>
                <td>
                  <select className="input !py-1 text-sm" value={d.scope} onChange={(e) => set(d.id, { scope: e.target.value })} aria-label="Phạm vi">
                    <optgroup label={`Theo ${unitWord}`}>
                      <option value="">Mỗi {unitWord}</option><option value="*">Toàn đợt</option>
                      {p.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </optgroup>
                    <optgroup label="Theo người đánh giá Cấp 1">
                      <option value="@">Mỗi Cấp 1</option>
                      {p.proposers.map((u) => <option key={u.id} value={`@${u.id}`}>Cấp 1 · {u.name}</option>)}
                    </optgroup>
                  </select>
                </td>
                <td>
                  <div className="rl-grade">
                    {gradeSel(d.from, (v) => set(d.id, { from: v, to: v ? (d.to || v) : "" }), true, "Từ cấp bậc")}
                    {d.from && <><span aria-hidden>→</span>{gradeSel(d.to || d.from, (v) => set(d.id, { to: v }), false, "Đến cấp bậc")}</>}
                  </div>
                </td>
                <td>
                  <select className="input !py-1 text-sm" value={d.award} onChange={(e) => set(d.id, { award: e.target.value })} aria-label="Giải thưởng">
                    <option value="">Mọi giải (số người)</option>
                    {awards.filter((a) => a.active || a.code === d.award).map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
                  </select>
                </td>
                <td><input className={`input !py-1 text-center text-sm ${/^\d{1,4}$/.test(d.max.trim()) ? "" : "!border-red-400"}`} inputMode="numeric" value={d.max} onChange={(e) => set(d.id, { max: e.target.value })} aria-label="Tối đa (người)" /></td>
                <td className="tabular-nums text-xs">{usedText(d)}</td>
                <td><button type="button" className="btn btn-sm" title="Xoá quy tắc" onClick={() => setRows((x) => x.filter((y) => y.id !== d.id))}>✕</button></td>
              </tr>
            ) : (
              <tr key={d.id}>
                <td className="text-[var(--shell-muted)]">{i + 1}</td><td>{scopeName(d.scope)}</td><td>{rangeName(d)}</td><td>{aname(awards, d.award)}</td>
                <td className="text-center font-semibold tabular-nums">{d.max}</td><td className="tabular-nums text-xs">{usedText(d)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="text-[var(--shell-muted)]">Chưa có quy tắc — Cấp 1 chọn không giới hạn.</td></tr>}
          </tbody>
        </table></div>
        {p.editable && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-sm" onClick={add}>+ Thêm quy tắc</button>
            <button type="button" className="btn btn-sm btn-primary" disabled={busy || !dirty || bad} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>
            {dirty && !busy && <button type="button" className="btn btn-sm" onClick={() => setRows(init())}>Hoàn tác</button>}
            {bad && <span className="text-xs text-red-700">Cột Tối đa: số nguyên ≥ 0</span>}
            <span className="ml-auto text-xs text-[var(--shell-muted)]">Mức riêng (1 {unitWord} / 1 Cấp 1) thay mức chung · quy tắc cho 1 Cấp 1 cụ thể áp cho cả BTH Công trình lẫn Phòng/Ban của người đó · “Mọi giải” = trần số người</span>
          </div>
        )}
        {err && <ErrorBox error={err} />}
      </div>
    </details>
  );
}
