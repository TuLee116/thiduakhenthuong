"use client";
import { FreshInput } from "@/components/fresh-input";
import { XfInfo, XfSwatch } from "@/components/xf-info";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import { useLocalDraft } from "@/components/local-draft";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Hero, accentOf } from "../../bao-cao/visual";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { EVAL_STATUS } from "@/lib/labels";
import { CellGuide } from "@/components/cell-guide";
import { BchSample } from "./sample";
import { b5Hint, computeBch, type BchConfig, type BchCriterion, type BchDkkc, type BchInput, type BchResult, type BchTitle, type BchValue } from "@/server/kpi/bch-kpi";
import { Help } from "@/components/page-intro";
import { exactW, fmtW } from "@/lib/weight-fmt";

type Cfg = Pick<BchConfig, "grading" | "fallback" | "dkkcCap" | "dkkc" | "formula"> & { title: BchTitle };
type Input = BchInput & { bksNotes?: Record<string, string> };
type View = {
  /** Nhập / xuất Excel phiếu: chỉ quản trị */
  excel: boolean;
  id: string; version: number; status: keyof typeof EVAL_STATUS; stage: number; returnReason: string | null;
  period: { name: string };
  snapshot: { code: string; fullName: string; position: string; grade: string; department: string; site: { code: string; name: string; location: string } | null; projects?: { code: string; name: string }[]; title: { no: number; name: string; section: string; grade: string }; template: { name: string } };
  config: Cfg; dkkc: BchDkkc; visibleStages: number[]; stages: { stage: number; label: string; input: Input | null; result: BchResult | null }[];
  award: { eligible: boolean; text: string } | null; changed: string[]; changed3: string[];
  cluster: { code: string; name: string; a: number | null; classification: string | null; flag: string; official: boolean; none?: boolean } | null;
  access: { view: boolean; edit: boolean; editStage: number | null; canSubmit: boolean; canForward: boolean; canFinalize: boolean; canReturn: boolean; canReopen: boolean };
  people: { assessor: string; reviewer: string; approver: string | null };
  /** Kiêm nhiệm nhiều cụm: các phần + điểm chung có trọng số */
  /** Phiếu gộp kiêm nhiệm: ai chấm bao nhiêu (theo số thứ tự tiêu chí) */
  l1By: Record<string, string> | null;
  /** Cấp 1 kiêm nhiệm: tên người cùng chấm (chỉ tên) */
  coAssessors?: string[];
  group: { hidden?: number; primaryId: string; ready: boolean; merged: boolean; waiting: boolean; part: boolean; parts: { id: string; current: boolean; site: { code: string; name: string } | null; weight: number; status: keyof typeof EVAL_STATUS; a: number | null; canOpen: boolean; assessor: string }[]; coverage: number; a: number | null; classification: string | null; weight: number } | null;
};
const COLS = ["NGƯỜI ĐÁNH GIÁ CẤP 1", "BKS DUYỆT", "LÃNH ĐẠO DUYỆT (chính thức)"];
/** Ghi chú cột như trong file Excel gốc (mẫu B4) */
const GUIDE_NOTE_L1 = "Người đánh giá cấp 1 ghi căn cứ: số, ngày văn bản, biên bản, email. 0 lỗi ghi “Không phát sinh”. Tiêu chí không phát sinh: vẫn nhập kết quả và ghi rõ; BKS / Lãnh đạo quyết định N/A.\nĐể trống: tiêu chí tính 50% điểm.";
const GUIDE_NOTE_B5 = "Ghi căn cứ: số, ngày văn bản, biên bản, email. Bắt buộc khi tiêu chí mất điểm. Tiêu chí không phát sinh: vẫn nhập kết quả và ghi rõ; BKS / Lãnh đạo quyết định N/A.";
const GUIDE_BKS = "Ô tự lấy số của cấp 1. BKS chỉ gõ đè khi có căn cứ, ghi căn cứ ở cột Căn cứ điều chỉnh.\nChữ đỏ đậm: BKS đã điều chỉnh. Xóa trắng ô: 0 điểm.";
const GUIDE_L3 = "Ô tự lấy số của BKS. Lãnh đạo chỉ gõ đè khi có căn cứ, ghi căn cứ ở cột Căn cứ điều chỉnh.\nChữ đỏ đậm: Lãnh đạo đã điều chỉnh so với BKS. Điểm cột này là điểm chính thức.";
const GROUP_NAME: Record<string, string> = { I: "AN TOÀN", II: "CHẤT LƯỢNG", III: "TIẾN ĐỘ", IV: "HIỆU QUẢ" };
const fmt = (v: number | "NA" | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v === "NA" ? "N/A" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const isPct = (c: BchCriterion) => c.unit === "%";
const showNorm = (c: BchCriterion, projects: number | null | undefined) => {
  if (c.normPerProject !== undefined) return projects ? `${c.normPerProject * projects} (${c.normPerProject}/dự án)` : `${c.normPerProject}/dự án`;
  if (typeof c.norm === "number") return isPct(c) ? `${(c.norm * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%` : c.norm.toLocaleString("vi-VN");
  return c.norm ?? "—";
};
const toNum = (s: string) => { const t = s.trim().replace(/\s/g, "").replace(",", "."); return t === "" ? null : Number.isFinite(Number(t)) ? Number(t) : null; };

export default function BchSheet({ view, nominationId = null }: { view: View; nominationId?: string | null }) {
  const router = useRouter();
  const cfg = view.config, t = cfg.title;
  const es = view.access.editStage;
  const initial: Input | null = es !== null ? view.stages[es].input ?? (es > 0 ? view.stages[0].input : null) ?? { values: {}, notes: {} } : null;
  const [draft, setDraft] = useState<Input | null>(initial);
  const [dk, setDk] = useState<BchDkkc>(view.dkkc);
  const [version, setVersion] = useState(view.version);
  const [savedJson, setSavedJson] = useState(JSON.stringify({ initial, dk: view.dkkc }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [msgWarn, setMsgWarn] = useState(false);
  const dirty = draft !== null && JSON.stringify({ initial: draft, dk }) !== savedJson;
  const local = useLocalDraft(es !== null ? `kpi-bch:${view.id}:${es}` : null, { draft, dk }, dirty, view.version, (v) => { setDraft(v.draft); setDk(v.dk); });
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  const [mobile, setMobile] = useState(false);
  useEffect(() => { const mq = window.matchMedia("(max-width: 639px)"); const on = () => setMobile(mq.matches); on(); mq.addEventListener("change", on); return () => mq.removeEventListener("change", on); }, []);
  const last = view.visibleStages[view.visibleStages.length - 1] ?? 0;
  const focus = es ?? (view.status === "FINALIZED" ? last : Math.min(view.stage, last));
  const colName = (k: number) => (k === 1 && !view.visibleStages.includes(2) ? "BKS DUYỆT (chính thức)" : COLS[k]);
  /** Người đánh giá Cấp 1: chỉ thấy điểm mình đánh — không thấy xếp loại, kết quả xét thi đua, điểm BKS / Lãnh đạo */
  const onlyL1 = view.visibleStages.length === 1 && view.visibleStages[0] === 0;
  const ks = mobile ? [view.visibleStages.includes(focus) ? focus : 0] : view.visibleStages;

  // Kết quả tính ngay khi gõ (cột đang nhập dùng bản nháp; BKS dùng chung diễn giải cấp 1)
  const l1Notes = useMemo(() => (es === 0 ? draft?.notes : view.stages[0].input?.notes) ?? {}, [es, draft?.notes, view.stages]);
  const cols = useMemo(() => [0, 1, 2].map((k) => {
    const base = k === es && draft ? draft : view.stages[k].input;
    if (!base) return { input: null as Input | null, result: null as BchResult | null };
    const inp: Input = { ...base, notes: k >= 1 ? l1Notes : base.notes, projects: base.projects ?? view.stages[0].input?.projects ?? (es === 0 ? draft?.projects : null) };
    return { input: inp, result: computeBch(cfg, t, inp, dk) };
  }), [es, draft, view.stages, cfg, t, dk, l1Notes]);
  const projects = cols[0].input?.projects ?? draft?.projects ?? null;

  const b5 = cfg.formula === "B5";
  const hintOf = (c: BchCriterion) => `${(b5 ? b5Hint(c, projects) : c.hint) ?? ""}${c.allowNa ? "\nN/A: chỉ BKS / Lãnh đạo ghi. Cấp 1 vẫn nhập kết quả." : ""}`.trim();
  const setPlan = (no: number, v: number | null) => setDraft((d) => (d ? { ...d, plans: { ...(d.plans ?? {}), [no]: v } } : d));
  const setVal = (no: number, v: BchValue) => setDraft((d) => (d ? { ...d, values: { ...d.values, [no]: v } } : d));
  const setNote = (no: number, v: string, bks = false) => setDraft((d) => {
    if (!d) return d;
    const key = bks ? "bksNotes" : "notes";
    const n = { ...((d[key] as Record<string, string> | undefined) ?? {}) };
    if (v.trim()) n[no] = v.slice(0, 1000); else delete n[no];
    return { ...d, [key]: n };
  });
  const setSub = (no: number, v: number | null) => setDraft((d) => (d ? { ...d, subs: { ...(d.subs ?? {}), [no]: v } } : d));

  async function save(silent = false) {
    if (!draft || !dirty) return version;
    const r = await api<{ version: number }>(`/api/kpi-bch/${view.id}`, { method: "PUT", body: { version, input: draft, ...(es !== null && es >= 1 ? { dkkc: dk } : {}) } });
    setVersion(r.version); setSavedJson(JSON.stringify({ initial: draft, dk }));
    if (!silent) { setMsgWarn(false); setMsg("Đã lưu"); }
    return r.version;
  }
  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsgWarn(false); setMsg(ok); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const act = async (action: string, confirmText: string, ask?: string, required = false) => {
    let text: string | undefined;
    if (ask) { const r = await uiPrompt(ask); if (r === null) return; if (required && !r.trim()) return; text = r.trim() || undefined; }
    else if (!await uiConfirm(confirmText)) return;
    void run(async () => { const v = await save(true); await api(`/api/kpi-bch/${view.id}/action`, { body: { action, version: v, text } }); }, "Đã thực hiện");
  };

  /** Ô thực tế 1 cột */
  const cell = (k: number, c: BchCriterion) => {
    const key = String(c.no);
    const raw = cols[k].input?.values[key] ?? null;
    const l1 = k === 0 && k === es; // Cấp 1 đang nhập: không có N/A
    const naOk = c.allowNa && !l1;
    const v = l1 && raw === "N/A" ? null : raw;
    const pv = k >= 1 ? cols[k - 1].input?.values[key] ?? null : null;
    const changed = k >= 1 && !!cols[k].input && !!cols[k - 1].input && String(v ?? "") !== String(pv ?? ""); // so với cột trước (BKS ↔ cấp 1, Lãnh đạo ↔ BKS)
    if (k === es && draft) {
      if (c.method === "PASS" || c.method === "DAT") return (
        <select className={`kpi-in ${v === null ? "kpi-in--empty" : ""} ${changed ? "kpi-in--changed" : ""}`} value={(v as string) ?? ""} onChange={(e) => setVal(c.no, e.target.value || null)} aria-label={`Tiêu chí ${c.no}`}>
          <option value="">—</option><option>Đạt</option><option>Không đạt</option>{naOk && <option>N/A</option>}
        </select>
      );
      const shown = v === null || v === "N/A" ? "" : isPct(c) ? String(Number(((v as number) * 100).toFixed(4))) : String(v);
      return (
        <div className="kpi-cellin">
          <span className={`kpi-sfx ${isPct(c) && v !== "N/A" ? "kpi-sfx--pct" : ""}`}><FreshInput className={`kpi-in ${v === null ? "kpi-in--empty" : ""} ${changed ? "kpi-in--changed" : ""}`} inputMode="decimal" aria-label={`Tiêu chí ${c.no} – ${colName(k)}`} disabled={v === "N/A"}
            value={shown} placeholder={v === "N/A" ? "N/A" : ""} onChange={(e) => { const n = toNum(e.target.value); setVal(c.no, n === null ? null : isPct(c) ? n / 100 : n); }} />{isPct(c) && v !== "N/A" && <i aria-hidden>%</i>}</span>
          {naOk && <label className="kpi-na" title="Không áp dụng — ghi lý do ở Căn cứ điều chỉnh"><input type="checkbox" checked={v === "N/A"} onChange={(e) => setVal(c.no, e.target.checked ? "N/A" : null)} />N/A</label>}
        </div>
      );
    }
    const txt = v === null ? "—" : typeof v === "number" ? (isPct(c) ? `${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%` : v.toLocaleString("vi-VN")) : v;
    return <span className={changed ? "font-bold text-red-600" : ""}>{txt}</span>;
  };
  const noteCell = (k: number, c: BchCriterion) => {
    const key = String(c.no);
    if (k === 0) {
      if (es === 0 && draft) return <input className="kpi-note-in" value={draft.notes[key] ?? ""} maxLength={1000} placeholder="Số, ngày văn bản…" aria-label={`Diễn giải ${c.no}`} onChange={(e) => setNote(c.no, e.target.value)} />;
      const n = cols[0].input?.notes[key];
      return n ? <span className="text-xs text-slate-600">{n}</span> : <span className="text-xs text-amber-700">{cols[0].input?.values[key] != null ? (b5 ? (res(0)?.noNote.includes(key) ? "Cần ghi diễn giải" : "—") : "Thiếu diễn giải (50%)") : "—"}</span>;
    }
    if (es === k && draft) return <input className="kpi-note-in" value={draft.bksNotes?.[key] ?? ""} maxLength={1000} placeholder="Căn cứ điều chỉnh…" aria-label={`Căn cứ ${k === 2 ? "Lãnh đạo" : "BKS"} ${c.no}`} onChange={(e) => setNote(c.no, e.target.value, true)} />;
    const n = cols[k].input?.bksNotes?.[key];
    return n ? <span className="text-xs text-slate-600">{n}</span> : null;
  };
  /** B5 — tiêu chí theo kế hoạch: ô Kế hoạch / chỉ số giao (người đang chấm nhập; bên sau thấy số bên trước) */
  const planCell = (c: BchCriterion) => {
    const key = String(c.no);
    const cur = (es !== null && draft ? draft.plans?.[key] : null) ?? [...cols].reverse().find((x) => x.input?.plans?.[key] != null)?.input?.plans?.[key] ?? null;
    if (es !== null && draft) return <FreshInput className={`kpi-in w-24 ${cur == null ? "kpi-in--empty" : ""}`} inputMode="decimal" placeholder="Kế hoạch" aria-label={`Kế hoạch tiêu chí ${c.no}`} value={draft.plans?.[key] ?? ""} onChange={(e) => setPlan(c.no, toNum(e.target.value))} />;
    return <span>{cur == null ? "Kế hoạch: —" : `KH ${cur.toLocaleString("vi-VN")}`}</span>;
  };
  const span = 3;
  const sc = (k: number, first = false) => `${k === es ? "kpi-col-on" : ""} kpi-s${k}${first ? " kpi-stage-start" : ""}`;
  const nc = (k: number) => `kpi-note-col ${k === es && draft ? "" : "kpi-note-col--ro"} ${sc(k)}`;
  const score = (v: number | "NA" | undefined, max: number) => (
    <span className={typeof v === "number" && max ? (v <= 0 ? "kpi-score-zero" : v < max - 1e-9 ? "kpi-score-lost" : "") : ""}>{fmt(v)}</span>
  );
  /** Ô tổng 1 bước: số nằm đúng cột Điểm */
  const total = (k: number, text: ReactNode) => <Fragment key={k}><td className={sc(k, true)} /><td className={`text-right font-semibold tabular-nums ${sc(k)}`}>{text}</td><td className={sc(k)} /></Fragment>;
  const res = (k: number) => cols[k].result;
  const st = EVAL_STATUS[view.status];
  const gw = (g: string) => t.criteria.filter((c) => c.group === g).reduce((a, c) => a + c.weight, 0);

  return (
    <div style={{ "--aw": accentOf(3) } as React.CSSProperties} className="sheet space-y-4 pb-24">
      {local.banner}
      <Hero eyebrow={`Phiếu chấm · Giải 3 · ${view.snapshot.title.name} (cấp ${view.snapshot.title.grade})`} title={view.snapshot.fullName}
        meta={<><span className={`badge ${st.cls}`}>{st.label}</span><span>{view.snapshot.site ? view.snapshot.site.name : "Chưa gắn cụm"} · {view.period.name}</span></>}
        actions={<><Link href="/kpi-bch" className="btn btn-sm no-underline">← Danh sách</Link>{nominationId && <Link href={`/de-xuat/${nominationId}`} className="btn btn-sm no-underline">Phiếu đề xuất →</Link>}{view.excel && <a href={`/api/kpi-bch/${view.id}/export`} className="btn btn-sm no-underline" title="Phiếu chi tiết, có cột BKS và khối ký (chỉ quản trị)">⬇ Xuất Excel phiếu</a>}<Link href="/huong-dan#cap-1" className="btn btn-sm no-underline">? Hướng dẫn</Link></>} />
      {view.group && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-sm dark:border-indigo-900 dark:bg-indigo-950/40">
          <div className="font-semibold">{view.group.merged ? <>Kiêm nhiệm — phiếu gộp {view.group.parts.length} người chấm Cấp 1</> : view.group.part ? <>Kiêm nhiệm — bản chấm Cấp 1 độc lập của <b>{view.group.parts.find((x) => x.current)?.assessor ?? "—"}</b> (chỉ xem)</> : <>Kiêm nhiệm — phiếu Cấp 1 của <b>{view.group.parts.find((x) => x.current)?.assessor ?? "—"}</b>, trọng số <b title={exactW(view.group.weight)}>{fmtW(view.group.weight)}</b></>}</div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {view.group.merged ? "Cột Cấp 1 = số gộp (bình quân theo trọng số) — rê chuột vào ô Thực tế để xem từng người chấm bao nhiêu. BKS / Lãnh đạo duyệt 1 phiếu này cho cả nhóm."
              : view.group.ready ? <>Đã đủ phiếu Cấp 1 — BKS / Lãnh đạo duyệt trên <Link href={`/kpi-bch/${view.group.primaryId}`}>phiếu gộp</Link>.</>
              : "Mỗi người chấm điền & gửi phiếu Cấp 1 của mình. Khi đủ phiếu, hệ thống gộp thành 1 phiếu để BKS / Lãnh đạo duyệt."}
          </div>
          <table className="tbl mt-2 text-xs">
            <thead><tr><th>Cụm</th><th className="text-right">Trọng số</th><th>Người chấm</th><th className="text-right">Điểm phần (thang 100)</th><th className="text-right">Quy đổi theo trọng số</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {view.group.parts.map((x) => (
                <tr key={x.id} className={x.current && !view.group!.merged ? "font-semibold" : ""}>
                  <td>{x.site ? `${x.site.code} – ${x.site.name}` : "—"}</td><td className="text-right" title={exactW(x.weight)}>{fmtW(x.weight)}</td><td>{x.assessor}</td>
                  <td className="text-right">{fmt(x.a)}</td><td className="text-right font-semibold">{x.a === null ? "—" : fmt(Math.round(x.a * x.weight) / 100)}</td><td><span className={`badge ${EVAL_STATUS[x.status].cls}`}>{EVAL_STATUS[x.status].label}</span></td>
                  <td>{view.group!.ready
                    ? (x.canOpen && !(view.group!.part && x.current) ? <Link href={`/kpi-bch/${x.id}?ban=cap1`} title="Bản chấm Cấp 1 độc lập của người này (chỉ xem)">Bản chấm</Link> : null)
                    : x.current ? "đang xem" : x.canOpen ? <Link href={`/kpi-bch/${x.id}`}>Mở</Link> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {view.group.hidden ? <div className="mt-2 text-[var(--shell-muted)]">Phần do người chấm khác đảm nhận không hiển thị với bạn.</div> : <div className="mt-2">
            {view.group.coverage < 99.9
              ? <span className="text-amber-700">Còn {Math.round((100 - view.group.coverage) * 100) / 100}% chưa có phiếu (người chấm chưa đề xuất) — chưa tính điểm chung.</span>
              : view.group.a === null
                ? (() => { const done = view.group.parts.filter((x) => x.a !== null); const sum = Math.round(done.reduce((t, x) => t + x.a! * x.weight, 0)) / 100; return <>Điểm chung: <b>chưa đủ phần</b> — đã có {done.length}/{view.group.parts.length} phần, đóng góp <b>{fmt(sum)}</b> / {fmtW(done.reduce((t, x) => t + x.weight, 0))} trọng số.</>; })()
                : <>Điểm chung (tạm tính theo số liệu mới nhất) = Σ trọng số × điểm phần: <b>{fmt(view.group.a)}</b>{!onlyL1 && view.group.classification ? ` · ${view.group.classification}` : ""}</>}
          </div>}
        </div>
      )}
      <div className="kpi-flow">
        {[["Cấp 1 – Đại diện đánh giá", view.people.assessor], [view.people.approver ? "Cấp 2 – BKS (điều chỉnh nếu có)" : "Cấp 2 – BKS duyệt (chốt)", view.people.reviewer], ...(view.people.approver ? [["Cấp 3 – Lãnh đạo duyệt (điều chỉnh nếu có)", view.people.approver]] : [])].map(([lbl, p], k) => (
          <div key={lbl} className={`kpi-flow-step ${view.status === "FINALIZED" || view.stage > k ? "kpi-flow-step--done" : view.stage === k ? "kpi-flow-step--on" : ""}`}>
            <span className="kpi-flow-num">{view.status === "FINALIZED" || view.stage > k ? "✓" : k + 1}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{lbl}</span><span className="block truncate text-xs opacity-70">{p}</span></span>
          </div>
        ))}
      </div>
      {view.returnReason && view.status !== "FINALIZED" && <div className="warn">BKS trả lại: {view.returnReason}</div>}
      {es === 0 && <div className="ok sheet-guide"><span>Nhập cột <b>Thực tế</b> và <b>Diễn giải</b> cho từng tiêu chí.</span>
        <Help label="Quy tắc chấm" items={b5
          ? [<>Ô Thực tế trống: 0 điểm. Điểm tính theo Thực tế — không phụ thuộc diễn giải.</>, <><b>Cấp 1 nhập đủ mọi tiêu chí.</b> Tiêu chí không phát sinh: vẫn nhập kết quả, ghi rõ ở Diễn giải; BKS / Lãnh đạo quyết định Không áp dụng (N/A).</>, <>Tiêu chí mất điểm: <b>bắt buộc ghi diễn giải</b> (số, ngày văn bản; lý do) — hệ thống nhắc ở mục 3.2.</>, <>0 lỗi ghi “Không phát sinh”. Lỗi chỉ đếm khi có bằng chứng.</>]
          : [<>Diễn giải ghi số, ngày văn bản. 0 lỗi ghi “Không phát sinh”.</>, <><b>Cấp 1 nhập đủ mọi tiêu chí</b>; BKS / Lãnh đạo quyết định N/A.</>, <>Ô trống: 0 điểm · thiếu diễn giải: 50% điểm.</>, <>Lỗi chỉ đếm khi có bằng chứng.</>]} /></div>}
      {es === 1 && <div className="ok">BKS đối chiếu: số Cấp 1 đã điền sẵn — chỉ sửa ô có căn cứ (ô sửa chữ đỏ), ghi nhận <b>ĐKKC</b> bên dưới.{view.visibleStages.includes(2) ? " Sau đó gửi Lãnh đạo duyệt." : " Điểm cột BKS là điểm chính thức."}</div>}
      {es === 2 && <div className="ok">Lãnh đạo duyệt: số BKS đã điền sẵn — chỉ sửa ô có căn cứ (ô sửa chữ đỏ). Điểm cột Lãnh đạo là <b>điểm chính thức</b>.</div>}
      {mobile && view.visibleStages.length > 1 && <p className="muted text-xs">Điện thoại: hiện cột <b>{colName(focus)}</b>. Mở trên máy tính để xem đủ {view.visibleStages.length} cột.</p>}
      {es !== null && view.excel && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="btn btn-sm cursor-pointer">⬆ Nhập từ file Excel
            <input type="file" accept=".xlsx" className="sr-only" disabled={busy} onChange={async (e) => {
              const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
              setBusy(true); setErr(null); setMsg(null);
              try {
                const form = new FormData(); form.append("file", file);
                const r = await api<{ input: Input; sheet: string; warnings: string[] }>(`/api/kpi-bch/${view.id}/import`, { form });
                setDraft((d) => ({ ...r.input, ...(es >= 1 ? { notes: d?.notes ?? {}, bksNotes: d?.bksNotes } : {}) }));
                setMsgWarn(r.warnings.length > 0);
                setMsg(`Đã đọc sheet “${r.sheet}” vào cột ${colName(es)}. Xem lại rồi bấm Lưu.${r.warnings.length ? " Lưu ý: " + r.warnings.join("; ") : ""}`);
              } catch (er) { setErr(er as ApiError); } finally { setBusy(false); }
            }} />
          </label>
          <span className="text-xs text-slate-500">Đọc sheet của chức danh “{String(t.no).padStart(2, "0")}. …” (cột {es === 0 ? "G – Thực tế, I – Diễn giải" : "J – BKS"}); chỉ lưu khi bấm Lưu.</span>
        </div>
      )}
      <ErrorBox error={err} />
      {msg && !err && <div className={msgWarn ? "warn" : "ok"}>{msg}</div>}

      <XfInfo title="A. THÔNG TIN ĐÁNH GIÁ" cells={[
        [1, "Họ và tên", view.snapshot.fullName], [5, "Kỳ đánh giá", view.period.name],
        [2, "Chức danh", <TitleCell key="cd" position={view.snapshot.position} kpi={t.name} />], [6, "Cấp bậc", view.snapshot.grade || "—"],
        [3, t.projects ? `${t.projects.label}` : "Phòng ban", t.projects
          ? (es === 0 && draft
            ? <FreshInput className={`kpi-in w-24 ${draft.projects == null ? "kpi-in--empty" : ""}`} inputMode="numeric" aria-label="Số dự án phụ trách" value={draft.projects ?? ""} onChange={(e) => { const n = toNum(e.target.value); setDraft({ ...draft, projects: n === null ? null : Math.round(n) }); }} />
            : <span>{projects ?? "—"}</span>)
          : view.snapshot.department],
        [7, "Số tiêu chí", t.criteria.length],
        [4, "Dự án / cụm phụ trách", (view.snapshot.projects?.length ? view.snapshot.projects.map((p) => p.name).join(", ") : view.snapshot.site?.name) || "—"],
        [8, "Địa điểm", view.snapshot.site ? `${view.snapshot.site.name} · ${view.snapshot.site.location}` : "—"],
      ]} note={<>Thông tin cố định từ hồ sơ CBNV và mẫu KPI. Ô <XfSwatch /> tô vàng là ô cần đánh giá{t.projects ? " (số dự án: định mức các tiêu chí đếm lỗi = định mức 1 dự án × số dự án)" : ""}.</>} />

      <section className="card space-y-2">
        <h2 className="xf-h smp-h">B. BẢNG ĐÁNH GIÁ<BchSample cfg={cfg} title={t} /></h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl">
          <thead>
            <tr><th rowSpan={2} className="w-10">STT</th><th rowSpan={2}>Tiêu chí đánh giá</th>{!mobile && <><th rowSpan={2} className="w-14">ĐVT</th><th rowSpan={2} className="w-24 text-right">Định mức / Mục tiêu</th><th rowSpan={2} className="w-16 text-right">Trọng số (%)</th></>}
              {ks.map((k) => <th key={k} colSpan={span} className={`kpi-stage-head text-center ${sc(k, true)}`}>{colName(k)}</th>)}</tr>
            <tr>{ks.map((k) => <Fragment key={k}><th className={`text-right ${sc(k, true)}`}>Thực tế</th><th className={`text-right ${sc(k)}`}>Điểm</th><th className={nc(k)}>{k === 0 ? "Diễn giải / Mô tả" : "Căn cứ điều chỉnh"}</th></Fragment>)}</tr>
          </thead>
          <tbody>
            {t.groups.map((g) => (
              <Fragment key={g.code}>
                <tr className="kpi-group">
                  <td className="font-mono">{g.code}</td><td colSpan={mobile ? 1 : 3}>{GROUP_NAME[g.code] ?? g.name}{dk[g.code as keyof BchDkkc] && <span className="ml-2 text-xs font-bold text-red-600">ĐKKC: nhóm = 0</span>}</td>{!mobile && <td className="text-right">{gw(g.code)}</td>}
                  {ks.map((k) => total(k, fmt(res(k)?.groups[g.code])))}
                </tr>
                {t.criteria.filter((c) => c.group === g.code).map((c) => (
                  <Fragment key={c.no}>
                    <tr>
                      <td className="tabular-nums">{c.no}</td>
                      <td><CellGuide guide={hintOf(c)} title={`${c.no}. ${c.name}`}>{c.name}{hintOf(c) && <span className="kpi-hint" aria-hidden> ⓘ</span>}</CellGuide>{mobile && <div className="text-xs text-slate-500">{c.unit} · định mức {showNorm(c, projects)} · {c.weight}%</div>}</td>
                      {!mobile && <><td className="kpi-meta text-xs">{c.unit}</td><td className="kpi-meta text-right">{c.method === "KH" ? planCell(c) : showNorm(c, projects)}</td><td className="kpi-meta text-right">{c.weight}</td></>}
                      {ks.map((k) => (
                        <Fragment key={k}>
                          <td className={`text-right ${sc(k, true)}`}><CellGuide guide={k === 2 ? `${hintOf(c) ?? ""}\n— Lãnh đạo: ${GUIDE_L3}` : k === 1 ? `${hintOf(c) ?? ""}\n— BKS: ${GUIDE_BKS}` : view.l1By?.[String(c.no)] ? `Cấp 1 từng người chấm (số gộp = bình quân theo trọng số):\n${view.l1By[String(c.no)]}\n\n${hintOf(c) ?? ""}` : hintOf(c)} title={`${c.no}. ${c.name}`}>{cell(k, c)}</CellGuide></td>
                          <td className={`text-right tabular-nums ${sc(k)}`}>{score(res(k)?.items[String(c.no)], c.weight)}</td>
                          <td className={nc(k)}><CellGuide guide={k === 0 ? (b5 ? GUIDE_NOTE_B5 : GUIDE_NOTE_L1) : k === 2 ? GUIDE_L3 : GUIDE_BKS} title={k === 0 ? "Diễn giải / Mô tả" : k === 2 ? "Căn cứ điều chỉnh của Lãnh đạo" : "Căn cứ điều chỉnh của BKS"}>{noteCell(k, c)}</CellGuide></td>
                        </Fragment>
                      ))}
                    </tr>
                    {c.sub && (
                      <tr className="kpi-sub">
                        <td className="text-xs">{c.sub.code}</td><td colSpan={mobile ? 1 : 4} className="text-sm">{c.sub.name}</td>
                        {ks.map((k) => <td key={k} colSpan={span} className={`text-right ${sc(k, true)}`}>
                          {k === es && draft ? <FreshInput className="kpi-in w-24" inputMode="numeric" value={draft.subs?.[c.no] ?? ""} onChange={(e) => setSub(c.no, toNum(e.target.value))} /> : (cols[k].input?.subs?.[String(c.no)] ?? "—")}
                        </td>)}
                      </tr>
                    )}
                  </Fragment>
                ))}
              </Fragment>
            ))}
            <tr className="kpi-sum"><td></td><td colSpan={mobile ? 1 : 4} className="font-semibold">{b5 ? "TỔNG ĐIỂM (quy đổi Không áp dụng)" : "TỔNG ĐIỂM (quy đổi N/A, chưa áp ĐKKC)"}</td>{ks.map((k) => total(k, fmt(res(k)?.total)))}</tr>
          </tbody>
        </table></div>
      </section>

{!b5 && (
      <section className="card space-y-2">
        <h2 className="xf-sub">ĐIỀU KIỆN KHỐNG CHẾ (ĐKKC) <span className="muted text-sm font-normal">— BKS ghi nhận khi có kết luận điều tra, kiểm tra hoặc văn bản</span></h2>
        <div className="grid gap-2 md:grid-cols-2">
          {t.groups.map((g) => {
            const code = t.dkkc[g.code];
            if (!code || code === "—") return null;
            const info = cfg.dkkc[code];
            return (
              <label key={g.code} className={`flex items-start gap-2 rounded-lg border p-2 text-sm ${dk[g.code as keyof BchDkkc] ? "border-red-300 bg-red-50" : "border-[var(--shell-line)]"}`}>
                <input type="checkbox" className="mt-1" disabled={es !== 1} checked={!!dk[g.code as keyof BchDkkc]} onChange={(e) => setDk({ ...dk, [g.code]: e.target.checked })} />
                <span><b>{code}</b> · {GROUP_NAME[g.code]}: {info?.content}<span className="block text-xs text-slate-500">{info?.effect}</span></span>
              </label>
            );
          })}
          <label className={`flex items-start gap-2 rounded-lg border p-2 text-sm ${dk.LT ? "border-red-300 bg-red-50" : "border-[var(--shell-line)]"}`}>
            <input type="checkbox" className="mt-1" disabled={es !== 1} checked={!!dk.LT} onChange={(e) => setDk({ ...dk, LT: e.target.checked })} />
            <span><b>LT1</b> · Cá nhân để xảy ra lỗi I.1, II.1, IV.3 hoặc IV.5 của KPI công trình<span className="block text-xs text-slate-500">Không được xét thi đua.{view.cluster?.flag ? ` Cụm ${view.cluster.code} có lỗi: ${view.cluster.flag}.` : ""}</span></span>
          </label>
        </div>
      </section>
      )}

      <section className="card space-y-2">
        <h2 className="xf-h">C. ĐIỂM SỐ – {t.name.toUpperCase()}</h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl">
          <thead><tr><th>Nội dung</th>{ks.map((k) => <th key={k} className={`kpi-stage-head text-right ${sc(k, true)}`}>{colName(k)}</th>)}</tr></thead>
          <tbody>
            <tr><td>3.1 Dữ liệu đã nhập</td>{ks.map((k) => <td key={k} className="text-right text-sm">{res(k) ? (res(k)!.missing.length ? <span className="text-amber-700">Còn {res(k)!.missing.length} ô: {res(k)!.missing.join(", ")}</span> : "✓ Đã nhập đủ") : "—"}</td>)}</tr>
            <tr><td>{b5 ? "3.2 Tiêu chí mất điểm / Không áp dụng chưa ghi diễn giải" : "3.2 Tiêu chí thiếu diễn giải (50% điểm)"}</td>{ks.map((k) => <td key={k} className="text-right text-sm">{res(k) ? (res(k)!.noNote.length ? <span className="text-amber-700">{res(k)!.noNote.join(", ")}</span> : "Không có") : "—"}</td>)}</tr>
            {!b5 && <tr><td>3.3 Điều kiện khống chế</td>{ks.map((k) => <td key={k} className={`text-right text-sm ${res(k) && res(k)!.cap < 100 ? "font-semibold text-red-600" : ""}`}>{res(k) ? (res(k)!.cap < 100 ? `Vi phạm: tối đa ${res(k)!.cap}` : "Không vi phạm") : "—"}</td>)}</tr>}
            <tr className="kpi-sum"><td className="font-semibold">{b5 ? (view.group && !view.group.merged && view.group.weight < 100 ? "3.4 TỔNG ĐIỂM PHẦN NÀY (thang 100)" : "3.4 TỔNG ĐIỂM KPI CÁ NHÂN (thang 100)") : "3.4 ĐIỂM A (sau ĐKKC)"}</td>{ks.map((k) => <td key={k} className="text-right font-bold tabular-nums">{fmt(res(k)?.a)}</td>)}</tr>
            {!onlyL1 && <>
            {view.group && !view.group.merged && view.group.weight < 100 && (
              <tr className="kpi-sum"><td className="font-semibold">↳ Quy đổi theo trọng số kiêm nhiệm ({fmtW(view.group.weight)}) — đóng góp vào điểm chung</td>{ks.map((k) => <td key={k} className="text-right font-bold tabular-nums">{res(k)?.a == null ? "—" : fmt(Math.round(res(k)!.a * view.group!.weight) / 100)}</td>)}</tr>
            )}
            {!(b5 && !cfg.grading.length) && <tr><td>3.5 Xếp loại</td>{ks.map((k) => <td key={k} className="text-right font-semibold">{res(k)?.classification ?? "—"}</td>)}</tr>}
            <tr><td>3.6 Kết quả KPI cụm công trình</td><td colSpan={ks.length} className="text-right text-sm">{view.cluster?.none ? `${view.cluster.code} – ${view.cluster.name}: cụm không chấm KPI tập thể (chỉ đánh giá cá nhân) — không áp dụng điều kiện cụm` : view.cluster ? `${view.cluster.code} – ${view.cluster.name}: ${view.cluster.classification ?? "—"} (${fmt(view.cluster.a, 1)} điểm)${view.cluster.official ? "" : " — tạm tính, chưa chốt"}` : view.snapshot.site ? "Chưa có phiếu KPI cụm trong đợt" : "Không gắn cụm"}{t.clusterManager && !view.cluster?.none && !b5 ? " · cấp quản lý cụm: áp dụng điều kiện cụm" : ""}</td></tr>
            {!b5 && <tr><td>3.7 Lỗi KPI công trình (I.1, II.1, IV.3, IV.5)</td><td colSpan={ks.length} className="text-right">{dk.LT ? <b className="text-red-600">Có</b> : "Không"}</td></tr>}
            <tr className="kpi-sum"><td className="font-semibold">3.8 KẾT QUẢ XÉT THI ĐUA CÁ NHÂN</td><td colSpan={ks.length} className={`text-right font-bold ${view.award?.eligible ? "text-emerald-700" : ""}`}>{view.award?.text ?? "—"}</td></tr>
            <tr><td>3.9 Số tiêu chí BKS điều chỉnh so với cấp 1</td><td colSpan={ks.length} className="text-right">{view.stages[1].input ? view.changed.length : "—"}</td></tr>
            {view.visibleStages.includes(2) && <tr><td>3.10 Số tiêu chí Lãnh đạo điều chỉnh so với BKS</td><td colSpan={ks.length} className="text-right">{view.stages[2]?.input ? view.changed3.length : "—"}</td></tr>}
            </>}
          </tbody>
        </table></div>
      </section>

      {(es !== null || view.access.canReopen || view.access.canFinalize || view.access.canReturn) && (
        <div className="shell-actionbar sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2">
          {err ? <span className="text-sm font-semibold text-red-600" role="alert">⚠ {err.message}</span>
            : <span className={`text-sm ${dirty ? "font-semibold text-amber-700" : "text-slate-500"}`}>{dirty ? "● Có thay đổi chưa lưu" : "Đã lưu"}</span>}
          <div className="flex flex-wrap gap-2">
            {es !== null && <button className="btn" disabled={busy || !dirty} onClick={() => run(() => save(), "Đã lưu")}>Lưu</button>}
            {local.status}
            {view.access.canSubmit && <button className="btn btn-primary" disabled={busy} onClick={() => act("submit", "Gửi phiếu cho BKS duyệt? Sau khi gửi không sửa được trừ khi BKS trả lại.")}>Gửi BKS duyệt</button>}
            {view.access.canReturn && <button className="btn" disabled={busy} onClick={() => act("return", "", view.stage === 2 ? "Lý do trả lại cho BKS:" : "Lý do trả lại cho người đánh giá cấp 1:", true)}>{view.stage === 2 ? "Trả lại BKS" : "Trả lại"}</button>}
            {view.access.canForward && <button className="btn btn-primary" disabled={busy} onClick={() => act("forward", "", "Ý kiến BKS gửi Lãnh đạo (không bắt buộc):")}>Gửi Lãnh đạo duyệt</button>}
            {view.access.canFinalize && <button className="btn btn-primary" disabled={busy} onClick={() => act("finalize", "", view.stage === 2 ? "Ý kiến Lãnh đạo (không bắt buộc):" : "Ý kiến BKS (không bắt buộc):")}>{view.stage === 2 ? "Duyệt & chốt (chính thức)" : "Duyệt (chính thức)"}</button>}
            {view.access.canReopen && <button className="btn btn-danger" disabled={busy} onClick={() => act("reopen", "", "Lý do mở lại phiếu đã duyệt:", true)}>Mở lại</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Chức danh đúng theo hồ sơ CBNV (cột Chức vụ); nếu khác tên chức danh trong mẫu KPI thì ghi thêm mẫu áp dụng */
function TitleCell({ position, kpi }: { position: string; kpi: string }) {
  const norm = (x: string) => x.normalize("NFC").toLowerCase().replace(/[\s\-–()]+/g, "");
  const pos = position?.trim() || kpi;
  return <span>{pos}{norm(pos) !== norm(kpi) && <span className="ml-1 text-xs font-normal text-[var(--shell-muted)]">· mẫu KPI: {kpi}</span>}</span>;
}
