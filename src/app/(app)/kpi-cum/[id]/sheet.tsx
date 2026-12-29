"use client";
import { PdfAttach, type PdfInfo } from "@/components/pdf-attach";
import { FreshInput } from "@/components/fresh-input";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import { useLocalDraft } from "@/components/local-draft";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Hero, accentOf } from "../../bao-cao/visual";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { EVAL_STATUS } from "@/lib/labels";
import { CellGuide } from "@/components/cell-guide";
import { SITE_NOTES_V22 } from "@/server/kpi/site-kpi-notes-v22";
import { Cols, minWidthRem } from "@/components/cols";
import { SampleGuide } from "./sample";
import { changedCells, computeStage, emptySiteKpiInput, type NumOrNa, type SiteKpiConfig, type SiteKpiCriterion, type SiteKpiInput, type StageResult } from "@/server/kpi/site-kpi";
import { Help } from "@/components/page-intro";

type Stage = { updatedAt?: string | null; stage: number; label: string; input: SiteKpiInput | null; result: StageResult | null };
type View = {
  /** Nhập / xuất Excel phiếu: chỉ quản trị */
  excel: boolean;
  id: string; version: number; status: keyof typeof EVAL_STATUS; stage: number; returnReason: string | null;
  /** Mục tiêu BKS giao (kế hoạch sản lượng cam kết) — có thì ô 1.1 khoá */
  target?: { contractCount: number | null; contractValue: number | null; plan: number | null; actualSL: number | null; docValue: number | null; penalty: number | null; unresolved: number | null; noCommit: boolean; explain: string | null; note: string | null } | null;
  period: { id: string; name: string; status: string };
  snapshot: { code: string; name: string; location: string; template: { code: string; name: string } };
  config: SiteKpiConfig; stages: Stage[]; visibleStages: number[]; changes: { count: number; cells: string[] }[];
  access: { edit: boolean; editStage: number | null; canSubmit: boolean; canApprove: boolean; canFinalize: boolean; canReturn: boolean; canReopen: boolean; canReset?: boolean };
  people: { preparer: string; checker: string; finalizer: string };
  /** Bản in PDF đính kèm trước khi gửi BKS (đợt mô phỏng không bắt buộc) */
  pdf?: PdfInfo | null; pdfRequired?: boolean;
  /** Tham chiếu so sánh trong đợt (không gửi cho Cấp 1) */
  peer?: { rank: number | null; of: number; avg: number | null; best: number | null; a: number | null } | null;
};
type Field = "contractCount" | "contractValue" | "plan" | "actualSL" | "slCum" | "penalty" | "unresolved" | "iv1a" | "docValue";

const COLS = ["BCH TỰ ĐÁNH GIÁ", "BKS KIỂM TRA", "BLĐ CHỐT"];
const isPct = (c: SiteKpiCriterion) => c.method === "TL" || c.method === "LZ";
const fmt = (v: NumOrNa | undefined, d = 2) => (v === null || v === undefined ? "" : v === "NA" ? "N/A" : Number(v.toFixed(d)).toLocaleString("vi-VN", { maximumFractionDigits: d }));
const fmtPct = (v: number | null | undefined) => (v === null || v === undefined ? "" : `${Number((v * 100).toFixed(2)).toLocaleString("vi-VN")}%`);
/** Hướng dẫn ô như ghi chú file Excel gốc (mẫu V8): cách nhập · N/A khi · để trống */
/** Ghi chú ô nhập theo file Excel V22 (bỏ dòng tiêu đề trùng tên dòng); không có thì dùng hướng dẫn trong mẫu KPI */
const note22 = (code: string) => { const t = SITE_NOTES_V22[code]; return t ? t.replace(new RegExp(`^${code.replace(/\./g, "\\.")}\\s*[–-][^\n]*\n`), "") : undefined; };
const HALF_NOTE = "\nLưu ý: cột BCH tự đánh giá phải có cả số thực tế và diễn giải mới được đủ điểm; thiếu diễn giải chỉ tính 50% điểm.";
const guideOf = (c: { code?: string; hint?: string; naWhen?: string; allowNa?: boolean }) => baseGuide(c) + (c.allowNa ? "\nN/A: chỉ BKS / Lãnh đạo ghi. BCH vẫn nhập kết quả." : "");
const baseGuide = (c: { code?: string; hint?: string; naWhen?: string }) => (c.code && note22(c.code) && c.code !== "IV.5" ? note22(c.code) + HALF_NOTE : c.code && note22(c.code)) || [c.hint ? `Cách nhập: ${c.hint}` : "", c.naWhen ? `BKS / Lãnh đạo ghi N/A khi: ${c.naWhen}` : ""].filter(Boolean).join("\n");
const toNum = (s: string) => { const t = s.trim().replace(",", "."); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : null; };

export default function SiteKpiSheet({ view }: { view: View }) {
  const router = useRouter();
  const cfg = view.config;
  const es = view.access.editStage;
  const [pdf, setPdf] = useState<PdfInfo | null>(view.pdf ?? null);
  const needPdf = view.pdfRequired && !pdf;
  const ro = es !== 0; // cột Diễn giải chỉ nhập ở bước BCH → các bước khác thu hẹp
  const initial0 = es !== null ? view.stages[es].input ?? (es > 0 ? view.stages[es - 1].input : null) ?? emptySiteKpiInput() : null;
  // Mục tiêu BKS giao luôn đè số kế hoạch (kể cả bản nháp lưu trên máy)
  // Thông tin cụm do BKS thiết lập: đè lên số liệu; cột Cấp 1 (V18/V20) không tự nhập các mục này
  const ownClear = !!view.config.v18 && es === 0;
  const BKS_F = ["contractCount", "contractValue", "plan", "actualSL", "docValue", "penalty", "unresolved"] as const;
  /** Số Tiêu chí 01–02 Cấp 1 tự nhập (không lấy target ở cột Cấp 1) */
  const L1_OWN = ["plan", "actualSL", "penalty", "unresolved", "noCommit"] as const;
  const l1Own = (f: string) => !!view.config.v18 && (L1_OWN as readonly string[]).includes(f);
  const pinTarget = (i: SiteKpiInput): SiteKpiInput => {
    const o: SiteKpiInput = ownClear ? { ...i, contractCount: null, contractValue: null, docValue: null, explain: null } : { ...i };
    const t = view.target;
    if (!t) return o;
    for (const k of BKS_F) if (t[k] !== null && !(es === 0 && l1Own(k))) (o as Record<string, unknown>)[k] = t[k];
    if (t.noCommit && !(es === 0 && l1Own("noCommit"))) { o.plan = null; o.noCommit = true; }
    if (t.explain) o.explain = t.explain as SiteKpiInput["explain"];
    return o;
  };
  /** Mục BKS: khoá khi Cấp 1 lập (V18/V20, trừ số Tiêu chí 01–02 Cấp 1 tự nhập) hoặc khi BKS đã thiết lập giá trị */
  const bksLock = (f: (typeof BKS_F)[number] | "explain" | "noCommit") => !!view.config.v18 && (es === 0 ? !l1Own(f) : !!view.target && (f === "noCommit" ? view.target.noCommit : view.target[f] != null));
  /** Cấp 2–3: số target BKS dưới ô Cấp 1 để đối chiếu (lệch → đỏ) */
  const tgtRef = (f: string, k: number) => {
    const t = view.target;
    if (!t || k !== 0 || !l1Own(f) || f === "noCommit") return null;
    const tv = t[f as (typeof BKS_F)[number]] as number | null;
    if (tv === null || tv === undefined) return null;
    const own = (cols[0].input as Record<string, unknown> | null)?.[f] as number | null | undefined;
    const off = own === null || own === undefined || Math.abs(own - tv) > 1e-6;
    return <div className={`tgt-ref ${off ? "is-off" : ""}`} title="Số Ban Kiểm soát nhập ở Thông tin cụm — Cấp 1 không thấy">BKS: {fmt(tv)}{off ? " ≠" : " ✓"}</div>;
  };
  const initial = initial0 ? pinTarget(initial0) : null;
  const [draft, setDraft] = useState<SiteKpiInput | null>(initial);
  const [version, setVersion] = useState(view.version);
  const [savedJson, setSavedJson] = useState(JSON.stringify(initial));
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [msgWarn, setMsgWarn] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = draft !== null && JSON.stringify(draft) !== savedJson;
  const local = useLocalDraft(es !== null ? `kpi-cum:${view.id}:${es}` : null, draft, dirty, view.version, (v) => setDraft(v ? pinTarget(v) : v));
  // Điện thoại: chỉ hiện cột đang nhập (hoặc cột mới nhất khi chỉ xem); mã/ĐVT/mục tiêu chuyển xuống dưới tên
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setMobile(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const focus = es ?? (view.status === "FINALIZED" ? 2 : view.stage);
  /** Người đánh giá Cấp 1: chỉ thấy điểm mình đánh — không thấy kết quả / xếp loại / hạng / điểm BKS, BLĐ */
  const onlyL1 = view.visibleStages.length === 1 && view.visibleStages[0] === 0;
  const ks = mobile ? [view.visibleStages.includes(focus) ? focus : 0] : view.visibleStages;
  const meta = !mobile;
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // Cột đang nhập tính lại ngay khi gõ
  const cols = useMemo(() => view.stages.map((s) => (s.stage === es && draft ? { input: draft, result: computeStage(cfg, draft, { noteRule: s.stage === 0 }) } : { input: s.input, result: s.result })), [view.stages, es, draft, cfg]);
  const prevOf = (k: number) => (k > 0 ? cols[k - 1].input : null);

  const setField = (f: Field, v: number | null) => setDraft((d) => (d ? { ...d, [f]: v } : d));
  const v18 = !!cfg.v18;
  const setAny = (patch: Partial<SiteKpiInput>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setValue = (code: string, v: number | "NA" | null) => setDraft((d) => (d ? { ...d, values: { ...d.values, [code]: v } } : d));

  async function save(silent = false) {
    if (!draft || !dirty) return version;
    const r = await api<{ version: number }>(`/api/kpi-cum/${view.id}`, { method: "PUT", body: { version, input: draft } });
    setVersion(r.version); setSavedJson(JSON.stringify(draft));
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
    void run(async () => { const v = await save(true); await api(`/api/kpi-cum/${view.id}/action`, { body: { action, version: v, text } }); setSavedJson(JSON.stringify(draft)); }, "Đã thực hiện");
  };

  /** Ô thực tế của 1 cột: ô nhập nếu là cột đang xử lý; đỏ đậm nếu khác cột trước */
  const cell = (k: number, get: (i: SiteKpiInput) => number | "NA" | null | undefined, opts: { pct?: boolean; int?: boolean; set?: (v: number | "NA" | null) => void; allowNa?: boolean; label: string }) => {
    const inp = cols[k].input;
    const l1 = k === 0 && k === es; // BCH đang nhập: không có N/A — BKS / Lãnh đạo quyết định
    const raw = inp ? get(inp) ?? null : null;
    const v = l1 && raw === "NA" ? null : raw;
    const prev = prevOf(k);
    const pv = prev ? get(prev) ?? null : null;
    const changed = k > 0 && prev && v !== null && pv !== null && v !== pv;
    if (k === es && draft && opts.set) {
      const shown = v === null || v === "NA" ? "" : opts.pct ? String(Number((v * 100).toFixed(4))) : String(v);
      return (
        <div className="kpi-cellin">
          <span className={`kpi-sfx ${opts.pct && v !== "NA" ? "kpi-sfx--pct" : ""}`}><FreshInput className={`kpi-in ${v === null ? "kpi-in--empty" : ""} ${changed ? "kpi-in--changed" : ""}`} inputMode="decimal" aria-label={`${opts.label} – ${COLS[k]}`}
            disabled={v === "NA"} value={shown} placeholder={v === "NA" ? "N/A" : ""}
            onChange={(e) => { const n = toNum(e.target.value); opts.set!(n === null ? null : opts.pct ? n / 100 : opts.int ? Math.round(n) : n); }} />{opts.pct && v !== "NA" && <i aria-hidden>%</i>}</span>
          {opts.allowNa && !l1 && <label className="kpi-na" title="Không áp dụng"><input type="checkbox" checked={v === "NA"} onChange={(e) => opts.set!(e.target.checked ? "NA" : null)} />N/A</label>}
        </div>
      );
    }
    return <span className={changed ? "font-bold text-red-600" : ""}>{v === "NA" ? "N/A" : opts.pct ? fmtPct(v as number | null) : fmt(v as number | null)}</span>;
  };
  /** Lớp cột theo bước: tô nền nhạt từng bước, vạch ngăn đầu mỗi bước, cột đang nhập */
  const sc = (k: number, first = false) => `${k === es ? "kpi-col-on" : ""} kpi-s${k}${first ? " kpi-stage-start" : ""}`;
  /** Điểm: mất điểm → cam, 0 điểm → đỏ (khi biết điểm chuẩn) */
  const scoreCell = (k: number, v: NumOrNa | undefined, max?: number) => (
    <span className={`tabular-nums ${typeof v === "number" && max ? (v <= 0 ? "kpi-score-zero" : v < max - 1e-9 ? "kpi-score-lost" : "") : ""}`}>{fmt(v)}</span>
  );
  /** Cột BCH có thêm "Diễn giải / Mô tả" (V8 v02) */
  const span = (k: number) => (k === 0 ? 3 : 2);
  const setNote = (code: string, v: string) => setDraft((d) => {
    if (!d) return d;
    const notes = { ...(d.notes ?? {}) };
    if (v.trim()) notes[code] = v.slice(0, 500); else delete notes[code];
    return { ...d, notes };
  });
  /** Diễn giải: fixed = chữ cố định của file mẫu ("—" hoặc "Khi dưới 100%"), không phải ô nhập */
  const noteCell = (code: string, fixed?: string) => {
    if (fixed !== undefined) return <span className="text-xs text-slate-500">{fixed}</span>;
    const v = cols[0].input?.notes?.[code] ?? "";
    if (es === 0 && draft) return <input className="kpi-note-in" value={draft.notes?.[code] ?? ""} maxLength={500} placeholder="Diễn giải…" aria-label={`Diễn giải ${code}`} onChange={(e) => setNote(code, e.target.value)} />;
    return v ? <span className="text-xs text-slate-600">{v}</span> : null;
  };
  /** Cột cố định cho các khối bảng xếp chồng: Nội dung / Thực tế / Điểm thẳng hàng từ khối này sang khối khác */
  const colW = [...(meta ? ["4rem", null, "4.5rem", "7rem", "5.5rem"] : [null]), ...ks.flatMap((k) => ["7.5rem", "5.5rem", ...(k === 0 ? [ro ? "11rem" : "14rem"] : [])])];
  const stageHead = (
    <>
      <tr>{meta && <th rowSpan={2} className="w-16">STT</th>}<th rowSpan={2}>Nội dung</th>{meta && <><th rowSpan={2} className="text-center">ĐVT</th><th rowSpan={2} className="text-center">Hạn mức / Mục tiêu</th><th rowSpan={2} className="text-center">Điểm chuẩn</th></>}
        {ks.map((k) => <th key={k} colSpan={span(k)} className={`kpi-stage-head text-center ${sc(k, true)}`}>{COLS[k]}</th>)}</tr>
      <tr>{ks.map((k) => <Fragment key={k}><th className={`text-right ${sc(k, true)}`}>Thực tế</th><th className={`text-right ${sc(k)}`}>Điểm</th>{k === 0 && <th className={`kpi-note-col ${ro ? "kpi-note-col--ro" : ""} ${sc(k)}`}>Diễn giải / Mô tả</th>}</Fragment>)}</tr>
    </>
  );
  /** targetOnly: dòng chỉ có số ở cột Hạn mức / mục tiêu (file mẫu: Thực tế · Điểm · Diễn giải đều "—"); note: diễn giải cố định */
  const fieldRow = (code: string, name: string, unit: string, f: Field, o: { int?: boolean; lock?: boolean; target?: string; score?: (r: StageResult | null) => NumOrNa | undefined; hint?: string; targetOnly?: boolean; note?: string } = {}) => (
    <tr key={code}>
      {meta && <td className="font-mono text-xs">{code}</td>}
      <td><CellGuide guide={o.hint} title={`${code}. ${name}`}>{name}{o.hint && <span className="kpi-hint" aria-hidden> ⓘ</span>}</CellGuide>{!meta && <div className="text-xs text-slate-500">{code} · {unit}{o.target ? ` · mục tiêu ${o.target}` : ""}</div>}</td>
      {meta && <><td className="text-xs">{unit}</td><td className="text-right">{o.target ?? "—"}</td><td className="text-right">{o.score ? "100" : "—"}</td></>}
      {ks.map((k) => (
        <Fragment key={k}>
          <td className={`text-right ${sc(k, true)}`}>{o.targetOnly ? <span className="text-slate-400">—</span> : <CellGuide guide={o.hint} title={`${code}. ${name}`}>{o.lock && k === 0 && (cols[k].input?.[f] ?? null) === null ? <span className="text-xs text-slate-400" title={l1Own(f) ? "Cấp 1 chưa nhập số này" : "Ban Kiểm soát nhập ở Thông tin cụm công trình"}>{l1Own(f) ? "Cấp 1 chưa nhập" : "Chờ BKS nhập"}</span> : cell(k, (i) => i[f], { int: o.int, set: o.lock ? undefined : (v) => setField(f, v as number | null), label: code })}{tgtRef(f, k)}</CellGuide>}</td>
          <td className={`text-right ${sc(k)}`}>{o.score ? scoreCell(k, o.score(cols[k].result), 100) : o.targetOnly ? <span className="text-slate-400">—</span> : ""}</td>
          {k === 0 && <td className={`kpi-note-col ${ro ? "kpi-note-col--ro" : ""} ${sc(k)}`}>{noteCell(code, o.targetOnly ? "—" : o.note)}</td>}
        </Fragment>
      ))}
    </tr>
  );
  /** V18: ô chọn (giải trình / đúng hạn) — chữ đỏ nếu khác bên trước */
  const choiceRow = (code: string, name: string, f: "explain" | "onTime", options: string[], o: { hint?: string; lock?: boolean; target?: string; note?: string; score?: (r: StageResult | null) => NumOrNa | string | undefined } = {}) => (
    <tr key={code}>
      {meta && <td className="font-mono text-xs">{code}</td>}
      <td><CellGuide guide={o.hint} title={`${code}. ${name}`}>{name}{o.hint && <span className="kpi-hint" aria-hidden> ⓘ</span>}</CellGuide></td>
      {meta && <><td className="text-xs">—</td><td className="text-right">{o.target ?? options[0]}</td><td className="text-right">—</td></>}
      {ks.map((k) => {
        const v = (cols[k].input?.[f] as string | null | undefined) ?? null;
        const pv = k > 0 ? ((prevOf(k)?.[f] as string | null | undefined) ?? null) : null;
        const changed = k > 0 && v !== null && pv !== null && v !== pv;
        return (
          <Fragment key={k}>
            <td className={`text-right ${sc(k, true)}`}>{k === es && draft && !o.lock
              ? <select className={`kpi-in ${v === null ? "kpi-in--empty" : ""} ${changed ? "kpi-in--changed" : ""}`} value={v ?? ""} aria-label={`${code} – ${COLS[k]}`} onChange={(e) => setAny({ [f]: e.target.value || null } as Partial<SiteKpiInput>)}>
                  <option value="">—</option>{options.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              : o.lock && k === 0 && v === null ? <span className="text-xs text-slate-400">Chờ BKS nhập</span> : <span className={changed ? "font-bold text-red-600" : ""}>{v ?? ""}</span>}</td>
            <td className={`text-right ${sc(k)}`}>{o.score ? (() => { const x = o.score(cols[k].result); return typeof x === "string" && x !== "NA" ? x : fmt(x as NumOrNa); })() : ""}</td>
            {k === 0 && <td className={`kpi-note-col ${ro ? "kpi-note-col--ro" : ""} ${sc(k)}`}>{noteCell(code, o.note)}</td>}
          </Fragment>
        );
      })}
    </tr>
  );
  /** Giá trị 1 ô: số → định dạng; chữ (Không áp dụng, Thiếu số liệu…) → chữ nhỏ, xuống dòng trong ô (không tràn sang cột khác) */
  const showV = (v: NumOrNa | string | undefined) => (typeof v === "string" && v !== "NA" ? (/^[\d.,%\s–-]*$/.test(v) ? v : <span className="kpi-txt">{v}</span>) : fmt(v as NumOrNa));
  /** Ô của 1 bước theo lưới cố định: Thực tế | Điểm (| Diễn giải ở cột Cấp 1) — như file Excel */
  const stageCells = (k: number, actual: ReactNode, score: ReactNode) => (
    <Fragment key={k}>
      <td className={`text-right tabular-nums ${sc(k, true)}`}>{actual}</td>
      <td className={`text-right font-semibold tabular-nums ${sc(k)}`}>{score}</td>
      {k === 0 && <td className={sc(k)} />}
    </Fragment>
  );
  const stageTotal = (k: number, text: ReactNode) => stageCells(k, null, text);
  /** Dòng tự tính / dòng điểm: at = "actual" (cột Thực tế) hoặc "score" (cột Điểm, mặc định); both = [Thực tế, Điểm] */
  const sumRow = (label: string, get: (r: StageResult | null) => NumOrNa | string | undefined, strong = false, at: "actual" | "score" = "score", actual?: (r: StageResult | null, k: number) => NumOrNa | string | undefined) => {
    const m = /^(\d+\.\d+[a-z]?)\s+(.+)$/.exec(label);
    const g = m ? note22(m[1]) : undefined; // ghi chú Excel V22 của dòng tự tính (2.1, 2.4, 2.5…)
    const name = (t: string) => (g ? <CellGuide guide={g} title={label}>{t}<span className="kpi-hint" aria-hidden> ⓘ</span></CellGuide> : t);
    return (
    <tr className={strong ? "kpi-sum" : "kpi-sub"}>
      {meta ? <><td className="font-mono text-xs">{m?.[1] ?? ""}</td><td colSpan={4} className="font-semibold">{name(m?.[2] ?? label)}</td></> : <td className="font-semibold">{name(label)}</td>}
      {ks.map((k) => {
        const r = cols[k].result;
        if (actual) return stageCells(k, showV(actual(r, k)), showV(get(r)));
        return at === "actual" ? stageCells(k, <span className="font-semibold">{showV(get(r))}</span>, null) : stageCells(k, null, showV(get(r)));
      })}
    </tr>
    );
  };
  // Cột Cấp 1 (V18/V20): mục do BKS nhập không tính là còn thiếu
  const missing = es !== null ? (cols[es].result?.missing ?? []).filter((c) => !(ownClear && ["A.4", "A.5", "1.1", "1.2", "1.4", "2.2", "2.3"].includes(c))) : [];
  const st = EVAL_STATUS[view.status];
  const plan = cols[es ?? 2].input?.plan ?? cols[0].input?.plan;

  return (
    <div style={{ "--aw": accentOf(1) } as React.CSSProperties} className="sheet space-y-4 pb-24">
      {local.banner}
      <Hero eyebrow="Phiếu chấm · Giải 1 · KPI tập thể Cụm công trình" title={`${view.snapshot.code} · ${view.snapshot.name}`}
        meta={<><span className={`badge ${st.cls}`}>{st.label}</span><span>{view.period.name} · {view.snapshot.location}</span></>}
        actions={<><Link href="/kpi-cum" className="btn btn-sm no-underline">← Danh sách phiếu</Link><Link href="/kpi-cum/huong-dan" className="btn btn-sm no-underline">? Hướng dẫn chấm</Link></>} />

      <div className="kpi-flow">
        {[["BCH tự đánh giá", view.people.preparer], ["BKS kiểm tra", view.people.checker], ["BLĐ chốt", view.people.finalizer]].map(([t, p], k) => (
          <div key={t} className={`kpi-flow-step ${view.status === "FINALIZED" || view.stage > k ? "kpi-flow-step--done" : view.stage === k ? "kpi-flow-step--on" : ""}`}>
            <span className="kpi-flow-num">{view.status === "FINALIZED" || view.stage > k ? "✓" : k + 1}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{t}</span><span className="block truncate text-xs opacity-70">{p}</span></span>
          </div>
        ))}
      </div>

      {mobile && view.visibleStages.length > 1 && <p className="muted text-xs">Điện thoại: hiện cột <b>{COLS[focus]}</b>. Mở trên máy tính để xem đủ 3 cột BCH – BKS – BLĐ.</p>}
      {view.returnReason && view.status !== "FINALIZED" && <div className="warn">Đã bị trả lại: {view.returnReason}</div>}
      {es !== null
        ? <div className="ok sheet-guide"><span>Bạn đang nhập cột <b>{COLS[es]}</b>{es > 0 && " — số bên trước đã điền sẵn, chỉ sửa ô cần điều chỉnh (chữ đỏ)"}.{es === 0 && v18 && <> Tiêu chí 03: nhập <b>số thực tế + diễn giải</b> mới được đủ điểm; thiếu diễn giải chỉ tính <b>50%</b> điểm.</>}</span>
          <Help label="Quy tắc nhập" items={[<>Tỷ lệ nhập theo %, ví dụ 92.</>, <>Tiêu chí đếm số lần: không phát sinh nhập 0.</>]} /></div>
        : view.status !== "FINALIZED" && <div className="muted text-sm">Phiếu đang ở bước {COLS[view.stage]} — bạn chỉ xem.</div>}
      {es !== null && view.excel && !v18 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="btn btn-sm cursor-pointer">
            ⬆ Nhập từ file Excel
            <input type="file" accept=".xlsx" className="sr-only" disabled={busy} onChange={async (e) => {
              const file = e.target.files?.[0]; e.target.value = "";
              if (!file) return;
              setBusy(true); setErr(null); setMsg(null);
              try {
                const form = new FormData(); form.append("file", file);
                const r = await api<{ input: SiteKpiInput; foundCode: string | null; matched: boolean; sheets: number; warnings: string[] }>(`/api/kpi-cum/${view.id}/import`, { form });
                setDraft(r.input);
                setMsgWarn(!r.matched || r.warnings.length > 0);
                setMsg(`Đã đọc file vào cột ${COLS[es]}${r.foundCode ? ` (phiếu ${r.foundCode}${r.matched ? "" : " — không trùng mã cụm, hãy kiểm tra"})` : ""}. Xem lại rồi bấm Lưu.${r.warnings.length ? " Lưu ý: " + r.warnings.join("; ") : ""}`);
              } catch (er) { setErr(er as ApiError); } finally { setBusy(false); }
            }} />
          </label>
          <span className="text-xs text-slate-500">Đọc phiếu có mã cụm {view.snapshot.code} trong sheet “3. Bảng chấm chi tiết” (cột {["BCH", "BKS", "BLĐ"][es]}); số liệu chỉ được lưu khi bạn bấm Lưu.</span>
        </div>
      )}
      <ErrorBox error={err} />
      {msg && !err && <div className={msgWarn ? "warn" : "ok"}>{msg}</div>}

      {v18 && (() => {
        const v = cfg.v18!;
        const p = (x: number) => `${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: 3 })}%`;
        const n = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
        const t1 = [...v.tc1Bands].sort((a, b) => b.min - a.min);
        const t24 = [...v.b24].sort((a, b) => a.max - b.max);
        const t25 = [...v.b25].sort((a, b) => b.min - a.min);
        const kt = [...cfg.kTiers].sort((a, b) => a.min - b.min);
        const Scale = ({ title, items, tail }: { title: string; items: string[]; tail?: string }) => (
          <div className="kpi-scale"><b>{title}</b>{items.map((x) => <span key={x}>{x}</span>)}{tail && <i>{tail}</i>}</div>
        );
        return (<>
      <section className="card space-y-3">
        <h2 className="xf-h">A. THÔNG TIN CỤM CÔNG TRÌNH</h2>
        {(() => {
          const ci = cols[ks[0]]?.input ?? null;
          const kt0 = cols[ks[0]]?.result?.kTier ?? null;
          const val = (x: number | null | undefined) => (x === null || x === undefined ? <span className="xf-wait">Chờ BKS nhập</span> : fmt(x));
          const cells: [number, string, React.ReactNode][] = [
            [1, "Mã cụm", view.snapshot.code], [5, "Giá trị hợp đồng đã ký (tỷ đồng)", val(ci?.contractValue)],
            [2, "Tên cụm công trình", view.snapshot.name], [6, "Kỳ đánh giá", view.period.name],
            [3, "GĐĐH / GĐDA phụ trách (đại diện)", view.people.preparer.replace(/\s*\(.*\)$/, "")], [7, "Khu vực", view.snapshot.location],
            [4, "Số công trình đang thi công trong cụm", val(ci?.contractCount)], [8, "Hệ số K (giá trị hợp đồng)", kt0 ? `${kt0.label} – K = ${kt0.k.toLocaleString("vi-VN", { minimumFractionDigits: 2 })}` : "—"],
          ];
          const info: Record<number, string> = { 3: "head", 4: "contractCount", 5: "contractValue", 6: "period" }; // ghi chú Excel V22 của ô thông tin
          return <div className="xf-info">{cells.map(([no, l, v]) => { const g = info[no] ? SITE_NOTES_V22[info[no]] : undefined; return <div key={no} className="xf-cell"><span className="xf-no">{no}</span><span className="xf-l">{g ? <CellGuide guide={g} title={l}>{l}<span className="kpi-hint" aria-hidden> ⓘ</span></CellGuide> : l}</span><span className="xf-v">{v}</span></div>; })}</div>;
        })()}
        <p className="text-xs text-[var(--shell-muted)]">Thông tin cố định do Ban Kiểm soát thiết lập (sheet “Thông tin cụm công trình”). Ô <span className="xf-swatch" /> tô vàng bên dưới là ô cần đánh giá.</p>
        <Scale title="Hệ số K theo giá trị hợp đồng (tỷ đồng):" items={kt.map((x) => `${x.label}: từ ${n(x.min)} → K ${n(x.k)}`)} tail={`K tối đa ${n(v.kMax)}`} />
      </section>

      <h2 className="xf-h xf-h--b">B. BẢNG ĐÁNH GIÁ</h2>

      <section className="card space-y-2">
        <h2 className="xf-sub smp-h">TIÊU CHÍ 01 – THEO SẢN LƯỢNG <span className="muted text-sm font-normal">(tỷ trọng {cfg.weights.tc1}%)</span><SampleGuide cfg={cfg} part="tc1" /></h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl tbl-fixed" style={{ minWidth: minWidthRem(colW) }}><Cols w={colW} /><thead>{stageHead}</thead><tbody>
          {fieldRow("1.1", "Kế hoạch sản lượng năm của cụm (doanh thu theo sản lượng cam kết)", "Tỷ đồng", "plan", { lock: bksLock("plan"), target: view.target?.noCommit ? "Không ký cam kết" : view.target?.plan != null ? fmt(view.target.plan) : undefined, hint: `${note22("1.1")}${es !== 0 && bksLock("plan") ? "\nCột BKS / Lãnh đạo: lấy theo số Ban Kiểm soát nhập ở Thông tin cụm công trình." : ""}\nCụm không ký cam kết: tick ô bên dưới (Tiêu chí 01 Không áp dụng, cụm không xét thi đua).` })}
          <tr>{meta && <td className="font-mono text-xs">1.1a</td>}<td colSpan={meta ? 4 : 1} className="text-sm">Cụm không ký cam kết sản lượng (Tiêu chí 01 Không áp dụng — không xét thi đua)</td>
            {ks.map((k) => <td key={k} colSpan={span(k)} className={sc(k, true)}>{k === es && draft && !bksLock("noCommit")
              ? <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!draft.noCommit} onChange={(e) => setAny({ noCommit: e.target.checked || undefined })} /> Không ký cam kết</label>
              : <span className="text-sm">{cols[k].input?.noCommit ? "Không ký cam kết" : ""}{k === 0 && view.target && l1Own("noCommit") && !!view.target.noCommit !== !!cols[0].input?.noCommit && <span className="tgt-ref is-off">BKS: {view.target.noCommit ? "Không ký cam kết" : "Có cam kết"} ≠</span>}</span>}</td>)}</tr>
          {fieldRow("1.2", "Sản lượng thực hiện trong năm (doanh thu theo sản lượng hoàn thành)", "Tỷ đồng", "actualSL", { lock: bksLock("actualSL"), note: "—", target: view.target?.plan != null ? `${fmt(view.target.plan)} (100% KH)` : "100% KH", hint: note22("1.2") })}
          {sumRow("1.3 Tỷ lệ sản lượng thực hiện / kế hoạch", (r) => (r?.tc1Na ? "Không áp dụng" : r?.tc1Ratio != null ? fmtPct(r.tc1Ratio) : ""), false, "actual")}
          {choiceRow("1.4", `BKS đánh giá giải trình nguyên nhân chưa đạt kế hoạch (Phù hợp: +${Math.round(v.tc1Bonus * 100)}%)`, "explain", ["Phù hợp", "Không phù hợp", "Chưa có"], { lock: bksLock("explain"), target: `Phù hợp: +${Math.round(v.tc1Bonus * 100)}%`, note: "Khi dưới 100%", hint: "Chỉ cần khi tỷ lệ dưới 100%." })}
          {v.tc1Points
            ? sumRow(`ĐIỂM TIÊU CHÍ 01 (tối đa ${cfg.weights.tc1} điểm)`, (r) => (r?.tc1Na ? "Không áp dụng" : r?.tc1w), true)
            : sumRow("ĐIỂM TIÊU CHÍ 01 (thang 100)", (r) => (r?.tc1Na ? "Không áp dụng" : r?.tc1), true)}
        </tbody></table></div>
        <Scale title={`Thang điểm Tiêu chí 01 — tỷ lệ thực hiện / kế hoạch${v.tc1Points ? ` (điểm, tối đa ${cfg.weights.tc1})` : " (thang 100)"}:`}
          items={t1.map((x, i) => (x.min > 0 ? `${i > 0 ? `${p(x.min)} – <${p(t1[i - 1].min)}` : `≥ ${p(x.min)}`} → ${n(x.score)}` : `<${p(t1[i - 1]?.min ?? 0)} → ${n(x.score)}`))}
          tail={`Chưa đạt 100% mà giải trình Phù hợp: +${Math.round(v.tc1Bonus * 100)}% số điểm đạt ở mốc (tối đa ${v.tc1Points ? cfg.weights.tc1 : 100}).`} />
      </section>

      <section className="card space-y-2">
        <h2 className="xf-sub smp-h">TIÊU CHÍ 02 – THEO BIÊN BẢN PHẠT CỦA CĐT <span className="muted text-sm font-normal">(tỷ trọng {cfg.weights.tc2}%)</span><SampleGuide cfg={cfg} part="tc2" /></h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl tbl-fixed" style={{ minWidth: minWidthRem(colW) }}><Cols w={colW} /><thead>{stageHead}</thead><tbody>
          {sumRow("2.1 Sản lượng hoàn thành trong năm (= mục 1.2)", (r) => (r ? fmt(cols[ks[0]]?.input?.actualSL ?? null) : ""), false, "actual")}
          {fieldRow("2.2", "Tổng giá trị biên bản phạt của CĐT", v.penaltyUnit === "ty" ? "Tỷ đồng" : "Triệu đồng", "penalty", { lock: bksLock("penalty"), hint: `${note22("2.2")}\nKhông bị phạt nhập 0 (Tiêu chí 02 = 100 điểm).` })}
          {fieldRow("2.3", "Tổng giá trị phạt chưa và không khắc phục được", v.penaltyUnit === "ty" ? "Tỷ đồng" : "Triệu đồng", "unresolved", { lock: bksLock("unresolved"), hint: `${note22("2.3")}\nKhông lớn hơn mục 2.2.` })}
          {sumRow(`2.4 Tỷ lệ phạt chưa khắc phục / sản lượng (tối đa ${cfg.tc2.max41} điểm)`, (r) => r?.tc2m24, false, "score", (r) => (r?.penaltyRate != null ? `${(r.penaltyRate * 100).toLocaleString("vi-VN", { maximumFractionDigits: 3 })}%` : ""))}
          {sumRow(`2.5 Tỷ lệ đã khắc phục (tối đa ${cfg.tc2.max42} điểm)`, (r) => (r?.tc2m42 === "NA" ? "Không áp dụng" : r?.tc2m42), false, "score", (_r, k) => { const i = cols[k].input; return i && i.penalty != null && i.unresolved != null ? (i.penalty > 0 ? fmtPct(1 - Math.min(1, i.unresolved / i.penalty)) : "Không áp dụng") : ""; })}
          {choiceRow("2.6", `Báo cáo giải trình biên bản phạt đúng thời gian quy định (Không: × ${Math.round(v.lateFactor * 100)}%)`, "onTime", ["Có", "Không"], { hint: note22("2.6") })}
          {sumRow("ĐIỂM TIÊU CHÍ 02 (thang 100)", (r) => r?.tc2, true)}
        </tbody></table></div>
        <Scale title={`Mục 2.4 — phạt chưa khắc phục / sản lượng (tối đa ${cfg.tc2.max41}):`} items={[...t24.map((x) => (x.max === 0 ? `0% → ${n(x.score)}` : `≤ ${p(x.max)} → ${n(x.score)}`)), `> ${p(Math.max(...t24.map((x) => x.max)))} → ${n(v.over24)}`]} />
        <Scale title={`Mục 2.5 — tỷ lệ đã khắc phục (tối đa ${cfg.tc2.max42}):`} items={t25.map((x) => (x.min >= 1 ? `100% → ${n(x.score)}` : `≥ ${p(x.min)} → ${n(x.score)}`))} tail={`có khắc phục dưới mức → ${n(v.partial25)} · chưa khắc phục → ${n(v.zero25)} · không bị phạt: Tiêu chí 02 = 100`} />
      </section>
      </>);
      })()}
      {!v18 && <>
      <section className="card space-y-2">
        <h2 className="xf-h">A. THÔNG TIN CỤM CÔNG TRÌNH</h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl tbl-fixed" style={{ minWidth: minWidthRem(colW) }}><Cols w={colW} /><thead>{stageHead}</thead><tbody>
          {fieldRow("1.4", "Số hợp đồng (HĐ) đang thi công trong cụm", "HĐ", "contractCount", { int: true, hint: "Đếm tất cả HĐ đang thi công trong cụm (theo danh sách mã DTCP của Khối KT-KH). Dùng để kiểm tra đủ số liệu IV.1." })}
          {fieldRow("1.5", "Tổng giá trị các HĐ đang thi công (chưa VAT)", "Tỷ đồng", "contractValue", { hint: "Cộng giá trị các HĐ (kể cả phụ lục) đang thi công, chốt đầu kỳ. Dùng xác định quy mô và hệ số K." })}
          {sumRow("1.6 Quy mô cụm và hệ số K (tự tính)", (r) => (r?.kTier ? `${r.kTier.label} – K = ${r.kTier.k.toLocaleString("vi-VN", { minimumFractionDigits: 2 })}` : ""), false, "actual")}
        </tbody></table></div>
      </section>

      <section className="card space-y-2">
        <h2 className="xf-sub">TC1 – SẢN LƯỢNG <span className="muted text-sm font-normal">(tỷ trọng {cfg.weights.tc1}% điểm A)</span></h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl tbl-fixed" style={{ minWidth: minWidthRem(colW) }}><Cols w={colW} /><thead>{stageHead}</thead><tbody>
          {fieldRow("2.1", "Kế hoạch sản lượng năm BLĐ duyệt cho cụm", "Tỷ đồng", "plan", { hint: "Theo văn bản BLĐ giao/duyệt, chốt đầu kỳ. Điều chỉnh giữa năm phải có văn bản BLĐ." })}
          {fieldRow("2.2", "Sản lượng thực hiện trong năm", "Tỷ đồng", "actualSL", { target: plan != null ? fmt(plan) : "KH", score: (r) => r?.tc1, hint: "SL thực hiện lũy kế trong năm đến ngày chốt (chưa VAT). Điểm = 100 × thực hiện ÷ kế hoạch, tối đa 100." })}
          {sumRow("ĐIỂM TC1 (thang 100)", (r) => r?.tc1, true)}
        </tbody></table></div>
      </section>

      <section className="card space-y-2">
        <h2 className="xf-sub">TC2 – PHẠT CỦA CĐT/PMU <span className="muted text-sm font-normal">(tỷ trọng {cfg.weights.tc2}% điểm A)</span></h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl tbl-fixed" style={{ minWidth: minWidthRem(colW) }}><Cols w={colW} /><thead>{stageHead}</thead><tbody>
          {fieldRow("3.1", "Giá trị sản lượng hoàn thành lũy kế đến ngày chốt", "Tỷ đồng", "slCum", { hint: "Mẫu số tỷ lệ phạt." })}
          {fieldRow("3.2", "Tổng giá trị phạt của CĐT/PMU (lũy kế)", "Triệu đồng", "penalty", { hint: "Cộng tất cả biên bản phạt đến ngày chốt. Không bị phạt nhập 0." })}
          {fieldRow("3.3", "Giá trị phạt chưa khắc phục được (lũy kế)", "Triệu đồng", "unresolved", { hint: "Phần phạt chưa được CĐT/PMU xoá/giảm bằng văn bản. Không bị phạt nhập 0." })}
          {sumRow(`4.1 Tỷ lệ phạt / SL hoàn thành — điểm (tối đa ${cfg.tc2.max41}) tính ở bảng tổng hợp, so ${cfg.tc2.thresholdCoef} × bình quân các cụm`, (r) => (r?.penaltyRate != null ? `${(r.penaltyRate * 100).toLocaleString("vi-VN", { maximumFractionDigits: 4 })}%` : ""), false, "actual")}
          {sumRow(`4.2 Tỷ lệ phạt chưa khắc phục được — điểm (tối đa ${cfg.tc2.max42})`, (r) => r?.tc2m42)}
        </tbody></table></div>
      </section>
      </>}

      <section className="card space-y-2">
        <h2 className="xf-sub smp-h">TIÊU CHÍ 03 – AN TOÀN – CHẤT LƯỢNG – TIẾN ĐỘ – HIỆU QUẢ <span className="muted text-sm font-normal">(tỷ trọng {cfg.weights.tc3}% điểm A)</span>{v18 && <SampleGuide cfg={cfg} part="tc3" />}</h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl tbl-fixed" style={{ minWidth: minWidthRem(colW) }}><Cols w={colW} /><thead>{stageHead}</thead><tbody>
          {cfg.groups.map((g) => (
            <Fragment key={g.code}>
              <tr className="kpi-group">{meta ? <><td className="font-mono">{g.code}</td><td colSpan={3}>{g.name}</td><td className="text-right">{g.max}</td></> : <td>{g.code}. {g.name} <span className="font-normal">({g.max}đ)</span></td>}
                {ks.map((k) => stageTotal(k, fmt(cols[k].result?.groups[g.code])))}</tr>
              {cfg.criteria.filter((c) => c.group === g.code).map((c) => (
                <Fragment key={c.code}>
                  <tr>
                    {meta && <td className="font-mono text-xs">{c.code}</td>}
                    <td><CellGuide guide={guideOf(c)} title={`${c.code} – ${c.short || c.name}`}>{c.name}<span className="kpi-hint" aria-hidden> ⓘ</span></CellGuide>
                      {!meta && <div className="text-xs text-slate-500">{c.code} · {c.unit} · mục tiêu {isPct(c) ? fmtPct(c.target) : c.target} · {c.maxScore}đ</div>}</td>
                    {meta && <><td className="kpi-meta text-xs">{c.unit}</td><td className="kpi-meta text-right">{isPct(c) ? fmtPct(c.target) : c.target}</td><td className="kpi-meta text-right">{c.maxScore}</td></>}
                    {ks.map((k) => (
                      <Fragment key={k}>
                        <td className={`text-right ${sc(k, true)}`}><CellGuide guide={guideOf(c)} title={`${c.code} – ${c.short || c.name}`}>{c.code === cfg.v18?.autoRatio
                          ? <span className="text-slate-600" title="Tự tính = doanh thu theo SL hồ sơ (BKS nhập ở Thông tin cụm công trình) ÷ SL hoàn thành">{(() => { const i = cols[k].input; return i && i.actualSL && i.docValue != null ? fmtPct(i.docValue / i.actualSL) : "Chờ BKS nhập"; })()}</span>
                          : cell(k, (i) => i.values[c.code], { pct: isPct(c), int: !isPct(c), allowNa: c.allowNa, set: (v) => setValue(c.code, v), label: c.code })}</CellGuide></td>
                        <td className={`text-right ${sc(k)}`}>{scoreCell(k, cols[k].result?.items[c.code], c.maxScore)}</td>
                        {k === 0 && <td className={`kpi-note-col ${ro ? "kpi-note-col--ro" : ""} ${sc(k)}`}>{noteCell(c.code)}</td>}
                      </Fragment>
                    ))}
                  </tr>
                  {/* IV.5 tự tính = doanh thu theo SL hồ sơ (BKS nhập ở Thông tin cụm công trình) ÷ SL hoàn thành — file mẫu không có dòng nhập riêng */}
                  {c.method === "LZ" && fieldRow(`${c.code}a`, "Số HĐ đã có số liệu DT–CP thực tế hoặc TĐ3 (ít hơn số HĐ ở 1.4 thì tiêu chí trên = 0 điểm)", "HĐ", "iv1a", { int: true, hint: note22("IV.1a") })}
                </Fragment>
              ))}
            </Fragment>
          ))}
          {sumRow("CỘNG ĐIỂM TC3 (thang 100, chưa nhân K)", (r) => r?.tc3Sum ?? (r ? "Thiếu số liệu" : ""))}
          {sumRow(`HỆ SỐ K ÁP DỤNG (lỗi ${cfg.criteria.filter((c) => c.resetK).map((c) => c.code).join(", ")} → K = 1,00)`, (r) => r?.kApplied)}
          {sumRow("ĐIỂM TC3 = Cộng điểm × K (tối đa 100)", (r) => r?.tc3, true)}
        </tbody></table></div>
      </section>

      <section className="card space-y-2">
        <h2 className="xf-h">C. ĐIỂM SỐ – {onlyL1 ? "ĐIỂM TỰ ĐÁNH GIÁ CỦA CỤM" : "CỤM CÔNG TRÌNH"} <span className="muted text-sm font-normal">{onlyL1 ? "(điểm theo số liệu bạn nhập)" : v18 ? "(điểm chính thức: cột BLĐ chốt)" : "(tạm tính; TC2 chưa gồm mục 4.1 — điểm chính thức xem bảng tổng hợp)"}</span></h2>
        <div className="tbl-wrap"><table className="tbl kpi-tbl"><thead><tr><th>Nội dung</th>{ks.map((k) => <th key={k} className={`kpi-stage-head text-right ${sc(k, true)}`}>{COLS[k]}</th>)}</tr></thead><tbody>
          {(v18 ? ([
            [`Tiêu chí 01 quy đổi (tối đa ${cfg.weights.tc1})`, (r: StageResult | null) => (r?.tc1Na ? "Không áp dụng" : fmt(r?.tc1w, 1))],
            [`Tiêu chí 02 quy đổi (tối đa ${cfg.weights.tc2})`, (r: StageResult | null) => fmt(r?.tc2wTemp, 1)],
            [`Tiêu chí 03 quy đổi (tối đa ${cfg.weights.tc3})`, (r: StageResult | null) => fmt(r?.tc3w, 1)],
            ["ĐIỂM A TẠM TÍNH", (r: StageResult | null) => (r?.aTemp != null ? fmt(r.aTemp, 1) : "")],
            ["Kết quả", (r: StageResult | null) => r?.result ?? "—"],
            ["Lỗi nghiêm trọng (BLĐ xem xét)", (r: StageResult | null) => (r ? r.flags.join("; ") || "Không" : "")],
          ] as const) : ([
            [`TC1 quy đổi (tối đa ${cfg.weights.tc1})`, (r: StageResult | null) => fmt(r?.tc1w, 1)],
            ["TC2 quy đổi tạm (chưa gồm mục 4.1)", (r: StageResult | null) => fmt(r?.tc2wTemp, 1)],
            [`TC3 quy đổi (tối đa ${cfg.weights.tc3})`, (r: StageResult | null) => fmt(r?.tc3w, 1)],
            ["ĐIỂM A TẠM TÍNH", (r: StageResult | null) => (r?.aTemp != null ? fmt(r.aTemp, 1) : r ? "Chưa đủ số liệu" : "")],
            ["Xếp loại tạm", (r: StageResult | null) => r?.classTemp ?? "—"],
            ["Lỗi nghiêm trọng (BLĐ xem xét)", (r: StageResult | null) => (r ? r.flags.join("; ") || "Không" : "")],
          ] as const)).slice(0, onlyL1 ? 4 : 6).map(([label, f]) => (
            <tr key={label} className={label === "ĐIỂM A TẠM TÍNH" ? "kpi-sum" : ""}><td className="font-semibold">{label}</td>{ks.map((k) => <td key={k} className={`text-right ${sc(k, true)} ${label.startsWith("Lỗi") && cols[k].result?.flags.length ? "font-bold text-red-600" : ""}`}>{f(cols[k].result)}</td>)}</tr>
          ))}
          {!onlyL1 && <tr><td className="font-semibold">Số ô đã điều chỉnh so với bên trước</td>
            {ks.map((k) => { if (k === 0) return <td key={k} className={`text-right ${sc(k, true)}`}>—</td>; const p = cols[k - 1].input, n = cols[k].input; const ch = p && n ? changedCells(cfg, p, n) : null; return <td key={k} className={`text-right ${sc(k, true)}`} title={ch?.cells.join(", ")}>{ch ? ch.count : ""}</td>; })}</tr>}
        </tbody></table></div>
      </section>

      <section className="card space-y-3">
        <h2 className="xf-h">D. THAM CHIẾU ĐÁNH GIÁ <span className="muted text-sm font-normal">(cách tính, xếp loại{view.peer ? ", so sánh trong đợt" : ""})</span></h2>
        <div className={`ref-grid ${view.peer ? "" : "ref-grid--one"}`}>
          <div className="ref-box">
            <div className="ref-row"><span>Tổng điểm (thang 100)</span><b>{v18 ? `TC1 (tối đa ${cfg.weights.tc1}) + TC2 × ${cfg.weights.tc2}% + TC3 × ${cfg.weights.tc3}%` : `TC1 × ${cfg.weights.tc1}% + TC2 × ${cfg.weights.tc2}% + TC3 × ${cfg.weights.tc3}%`}</b></div>
            <div className="ref-row"><span>Xếp loại</span><span className="ref-chips">{[...cfg.grading].sort((a, b) => b.min - a.min).map((g) => <i key={g.label} className="kpi-chip">≥ {g.min} → {g.label}</i>)}<i className="kpi-chip">dưới {Math.min(...cfg.grading.map((g) => g.min))} → {cfg.fallback}</i></span></div>
            {cfg.v18 && <div className="ref-row"><span>Lỗi nghiêm trọng</span><span className="ref-chips">
              {cfg.v18.noAward.map((c) => <i key={c} className="kpi-chip ref-bad" title={cfg.criteria.find((x) => x.code === c)?.name}>{c} {cfg.criteria.find((x) => x.code === c)?.short} → Không được xét</i>)}
              {cfg.v18.pending.map((c) => <i key={c} className="kpi-chip ref-warn" title={cfg.criteria.find((x) => x.code === c)?.name}>{c} {cfg.criteria.find((x) => x.code === c)?.short} → Chờ Ban Lãnh đạo xem xét</i>)}
            </span></div>}
            <div className="ref-row"><span>Hệ số K (quy mô)</span><span className="ref-chips">{[...cfg.kTiers].sort((a, b) => a.min - b.min).map((t) => <i key={t.label} className="kpi-chip">{t.label}: từ {t.min.toLocaleString("vi-VN")} tỷ → K {t.k.toLocaleString("vi-VN", { minimumFractionDigits: 2 })}</i>)}<i className="kpi-chip">lỗi {cfg.criteria.filter((c) => c.resetK).map((c) => c.code).join(", ")} → K = 1,00</i></span></div>
            {cfg.v18 && (() => {
              // Mục 2.4: chỉ giải thích (không đổi công thức) — cách tính, ý nghĩa mốc cao nhất, ví dụ bằng số của cụm này
              const v = cfg.v18!;
              const t24 = [...v.b24].sort((a, b) => a.max - b.max);
              const top = Math.max(...t24.map((x) => x.max));
              const pct = (x: number) => `${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: 3 })}%`;
              const num = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
              const step = t24.find((x) => x.max > 0)?.max ?? 0;
              const kk = [...ks].reverse().find((k) => cols[k].input && cols[k].result) ?? null;
              const inp = kk !== null ? cols[kk].input! : null, res = kk !== null ? cols[kk].result : null;
              const un = inp?.unresolved ?? null, pen = inp?.penalty ?? null, sl = inp?.actualSL ?? null;
              return (
                <div className="ref-row ref-row--note"><span>Mục 2.4 – tỷ lệ phạt chưa khắc phục</span>
                  <div className="ref-note">
                    <div>
                      Tỷ lệ = phạt chưa và không khắc phục được (2.3) ÷ sản lượng hoàn thành (2.1).{" "}
                      {Math.abs(top - 0.002) < 1e-9 ? <>Tỷ lệ chung của 15 cụm là 0,196%, làm tròn lên thành mốc 0,20%; mỗi bậc {pct(step)} là ¼ của 0,20%.</> : <>Mỗi bậc {pct(step)}, vượt {pct(top)} → 0 điểm.</>}
                      {res && un !== null && sl !== null && sl > 0 && res.penaltyRate != null && <> Cụm này: {num(Math.min(un, pen ?? un))} ÷ {num(sl)} = <b>{pct(res.penaltyRate)}</b> → <b>{res.tc2m24 != null ? num(res.tc2m24) : "—"}</b> điểm.</>}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
          {view.peer && (() => {
            const pe = view.peer!;
            const diff = pe.a !== null && pe.avg !== null ? Math.round((pe.a - pe.avg) * 10) / 10 : null;
            return (
              <div className="ref-box ref-peer">
                <div className="ref-peer-h">So sánh trong đợt <small>({pe.of} cụm có điểm, theo cột mới nhất)</small></div>
                <div className="ref-kpis">
                  <div><span>Hạng</span><b>{pe.rank ?? "—"}<small> / {pe.of}</small></b></div>
                  <div><span>Điểm cụm</span><b>{fmt(pe.a, 1)}</b></div>
                  <div><span>Bình quân các cụm</span><b>{fmt(pe.avg, 1)}</b></div>
                  <div><span>Cao nhất</span><b>{fmt(pe.best, 1)}</b></div>
                </div>
                {diff !== null && <div className={`ref-diff ${diff >= 0 ? "up" : "down"}`}>{diff >= 0 ? "▲" : "▼"} {diff >= 0 ? "Cao hơn" : "Thấp hơn"} bình quân {Math.abs(diff).toLocaleString("vi-VN")} điểm</div>}
              </div>
            );
          })()}
        </div>
      </section>

      {es !== null && (
        <section className="card space-y-2">
          <h2 className="xf-h">KIỂM TRA DỮ LIỆU CÒN THIẾU</h2>
          {missing.length === 0 ? <div className="ok">✓ Đã nhập đủ dữ liệu cột {COLS[es]}.</div>
            : <div className="err">Còn {missing.length} mục chưa nhập: <b>{missing.join(", ")}</b></div>}
        </section>
      )}

      {(view.access.canSubmit || view.pdf) && (
        <section className="card space-y-2">
          <h2 className="xf-h">TÀI LIỆU ĐÍNH KÈM (PDF){view.access.canSubmit && view.pdfRequired && <span className="text-red-600"> *</span>}</h2>
          <p className="muted text-sm">Biên bản họp Hội đồng xét thi đua khen thưởng của cụm công trình{view.access.canSubmit ? " · bắt buộc trước khi gửi BKS" : ""}</p>
          <PdfAttach kind="SITE_KPI" refId={view.id} file={pdf} canEdit={view.access.canSubmit} stale={!!pdf && !!view.stages[0].updatedAt && +new Date(view.stages[0].updatedAt) > +new Date(pdf.at)} onDone={setPdf} />
        </section>
      )}

      <div className="shell-actionbar sticky bottom-3 z-20 flex flex-wrap items-center gap-2">
        <span className={`text-sm ${dirty ? "font-semibold text-amber-700" : "text-slate-500"}`}>{dirty ? "● Có thay đổi chưa lưu" : es !== null ? "Đã lưu" : `Trạng thái: ${st.label}`}</span>
        <span className="ml-auto flex flex-wrap gap-2">
          {dirty && <button type="button" className="btn" disabled={busy} onClick={() => run(() => save(), "Đã lưu")}>Lưu</button>}
          {local.status}
          {view.access.canReturn && <button type="button" className="btn" disabled={busy} onClick={() => act("return", "", es === 1 ? "Lý do trả lại BCH bổ sung:" : "Lý do trả lại BKS kiểm tra lại:", true)}>Trả lại</button>}
          {view.access.canSubmit && <button type="button" className="btn btn-primary" disabled={busy || missing.length > 0 || needPdf} title={missing.length ? "Cần nhập đủ dữ liệu" : needPdf ? "Cần tài liệu đính kèm (PDF)" : undefined} onClick={() => act("submit", "Gửi phiếu cho BKS kiểm tra? Sau khi gửi bạn không sửa được trừ khi bị trả lại.")}>Gửi BKS kiểm tra</button>}
          {view.access.canApprove && <button type="button" className="btn btn-primary" disabled={busy || missing.length > 0} onClick={() => act("approve", "", "Ý kiến kiểm tra (không bắt buộc):")}>Xác nhận & chuyển BLĐ</button>}
          {view.access.canFinalize && <button type="button" className="btn btn-primary" disabled={busy || missing.length > 0} onClick={() => act("finalize", "", "Ý kiến chốt (không bắt buộc):")}>Chốt kết quả</button>}
          {view.access.canReopen && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => act("reopen", "", "Lý do mở lại phiếu đã chốt:", true)}>Mở lại</button>}
          {view.access.canReset && <button type="button" className="btn" disabled={busy} title="Xóa số liệu cả 3 cột, phiếu về Cấp 1 chấm lại (giữ Thông tin cụm do BKS thiết lập)" onClick={() => act("reset", "", "Đánh giá lại từ đầu: xóa số liệu cả 3 cột (Cấp 1 · BKS · Lãnh đạo), phiếu về Cấp 1 chấm lại. Thông tin cụm giữ nguyên. Lý do:", true)}>↺ Đánh giá lại từ đầu</button>}
        </span>
      </div>
    </div>
  );
}
