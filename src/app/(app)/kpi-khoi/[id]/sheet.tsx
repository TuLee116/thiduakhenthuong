"use client";
import { FreshInput } from "@/components/fresh-input";
import { BlockSample } from "./sample";
import { XfInfo, XfSwatch } from "@/components/xf-info";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import { useLocalDraft } from "@/components/local-draft";
import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Hero, accentOf } from "../../bao-cao/visual";
import { useRouter } from "next/navigation";
import { CellGuide } from "@/components/cell-guide";
import { BLOCK_NOTES_V08 } from "@/server/kpi/block-kpi-notes-v08";
import { api, ApiError, ErrorBox } from "@/components/client";
import { EVAL_STATUS } from "@/lib/labels";
import { BLOCK_GROUPS, computeBlock, khtRatio, normLabel, voteRatio, type BlockCriterion, type BlockKpiConfig, type BlockKpiInput, type BlockResult, type BlockUnit, type BlockValue } from "@/server/kpi/block-kpi";
import { Help } from "@/components/page-intro";

type Cfg = Pick<BlockKpiConfig, "params" | "labels" | "parts"> & { unit: BlockUnit };
type View = {
  id: string; version: number; status: keyof typeof EVAL_STATUS; stage: number; returnReason: string | null;
  period: { name: string }; snapshot: { code: string; name: string; key: string; template: { code: string; name: string } };
  config: Cfg; plan: number | null; skipBks: boolean; visibleStages: number[];
  stages: { stage: number; label: string; input: BlockKpiInput | null; result: BlockResult | null }[];
  changes: Record<string, string[]>;
  access: { edit: boolean; editStage: number | null; canSubmit: boolean; canForward: boolean; canFinalize: boolean; canReturn: boolean; canReopen: boolean };
  people: { preparer: string; checker: string; finalizer: string };
  voteCounts: { xs: number; tot: number; total: number } | null;
  /** V08 — điểm phiếu bình chọn của các Khối khác (xếp hạng Tiêu chí 02) */
  otherPoints?: (number | null)[] | null;
};
const GUIDE_BKS = "Ô tự lấy số của Khối. BKS chỉ gõ đè khi có căn cứ (đối chiếu chứng từ gốc), ghi căn cứ ở cột Căn cứ điều chỉnh. Chữ đỏ đậm: đã điều chỉnh. BKS / Ban lãnh đạo được ghi N/A khi tiêu chí không có chứng từ để đếm.";
const GUIDE_LEAD = "Ô tự lấy số của BKS. Ban lãnh đạo gõ đè nếu điều chỉnh, ghi căn cứ. Cột Ban lãnh đạo là điểm chính thức.";
const fmt = (v: number | "NA" | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v === "NA" ? "N/A" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const toNum = (s: string) => { const t = s.trim().replace(/\s/g, "").replace(",", "."); return t === "" ? null : Number.isFinite(Number(t)) ? Number(t) : null; };
const showVal = (c: BlockCriterion, v: BlockValue | undefined) => (v === null || v === undefined ? "—" : v === "N/A" ? "N/A" : c.pct ? `${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%` : v.toLocaleString("vi-VN"));

export default function BlockSheet({ view }: { view: View }) {
  const router = useRouter();
  const cfg = view.config, unit = cfg.unit;
  const full: BlockKpiConfig = { code: "-", name: "-", params: cfg.params, labels: cfg.labels, parts: cfg.parts, units: [unit] };
  const es = view.access.editStage;
  const initial: BlockKpiInput | null = es !== null ? view.stages[es].input ?? { values: {}, notes: {}, dkkc: {} } : null;
  const [draft, setDraft] = useState<BlockKpiInput | null>(initial);
  const [version, setVersion] = useState(view.version);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = draft !== null && JSON.stringify(draft) !== saved;
  const local = useLocalDraft(es !== null ? `kpi-khoi:${view.id}:${es}` : null, draft, dirty, view.version, (v) => setDraft(v));
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  const ks = view.visibleStages;
  /** Người đánh giá Cấp 1: chỉ thấy điểm mình đánh — không thấy kết quả xét thi đua / điểm BKS, BLĐ */
  const onlyL1 = ks.length === 1 && ks[0] === 0;
  const prevOf = (k: number) => (k === 2 && view.skipBks ? 0 : k - 1);
  const bc = unit.criteria.find((c) => c.method === "BC");
  const cols = useMemo(() => [0, 1, 2].map((k) => {
    const inp = k === es && draft ? draft : view.stages[k].input;
    const bcv = bc && inp ? inp.values[bc.code] : null;
    const ctx = view.otherPoints ? { votePoints: [...view.otherPoints, typeof bcv === "number" ? bcv : null] } : {};
    return { input: inp, result: inp ? computeBlock(full, unit, inp, view.plan, ctx) : null };
  }), [es, draft, view.stages, view.plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const setVal = (code: string, v: BlockValue) => setDraft((d) => (d ? { ...d, values: { ...d.values, [code]: v } } : d));
  const setNote = (code: string, v: string) => setDraft((d) => { if (!d) return d; const n = { ...d.notes }; if (v.trim()) n[code] = v.slice(0, 1000); else delete n[code]; return { ...d, notes: n }; });
  const setVotes = (k: "xs" | "tot" | "total", v: number | null) => setDraft((d) => {
    if (!d) return d;
    const votes = { xs: 0, tot: 0, total: 0, ...(d.votes ?? {}), [k]: v ?? 0 };
    return { ...d, votes, values: bc ? { ...d.values, [bc.code]: voteRatio(votes, cfg.params) } : d.values };
  });

  async function save(silent = false) {
    if (!draft || !dirty) return version;
    const r = await api<{ version: number }>(`/api/kpi-khoi/${view.id}`, { method: "PUT", body: { version, input: draft } });
    setVersion(r.version); setSaved(JSON.stringify(draft));
    if (!silent) setMsg("Đã lưu");
    return r.version;
  }
  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const act = async (action: string, confirmText: string, ask?: string, required = false) => {
    let text: string | undefined;
    if (ask) { const r = await uiPrompt(ask); if (r === null) return; if (required && !r.trim()) return; text = r.trim() || undefined; }
    else if (!await uiConfirm(confirmText)) return;
    void run(async () => { const v = await save(true); await api(`/api/kpi-khoi/${view.id}/action`, { body: { action, version: v, text } }); }, "Đã thực hiện");
  };

  /** Số liệu cột trước (cột đầu: không có) */
  const prevIn = (k: number) => (k >= 1 ? cols[prevOf(k)].input : null);
  const changed = (k: number, key: string, a: unknown, b: unknown) => k >= 1 && !!cols[k].input && !!prevIn(k) && String(a ?? "") !== String(b ?? "") && key !== "";
  /** Ô thực tế */
  const cell = (k: number, c: BlockCriterion) => {
    const v = cols[k].input?.values[c.code] ?? null;
    const ch = changed(k, c.code, v, prevIn(k)?.values[c.code] ?? null);
    if (c.kht) {
      const r = v === "N/A" ? "N/A" : khtRatio(cols[k].input?.kht ?? null);
      return (
        <div className="kpi-cellin">
          <span className={ch ? "font-bold text-red-600" : "font-semibold"} title="Tự tính = dòng b ÷ dòng a">{showVal(c, r)}</span>
          {k === es && draft && es >= 1 && <label className="kpi-na" title="Không có dự án để đếm — loại khỏi mẫu số"><input type="checkbox" checked={v === "N/A"} onChange={(e) => setVal(c.code, e.target.checked ? "N/A" : null)} />N/A</label>}
        </div>
      );
    }
    // Tiêu chí bình chọn (Tiêu chí 02): không nhập trực tiếp — BKS nhập số phiếu ở khung bình chọn (file mẫu: ô Khối không tô vàng)
    if (c.method === "BC") return k === 0 && v === null ? <span className="text-xs text-slate-400">BKS nhập</span> : <span className={ch ? "font-bold text-red-600" : "font-semibold"}>{showVal(c, v)}</span>;
    if (k === es && draft) {
      const shown = v === null || v === "N/A" ? "" : c.pct ? String(Number((v * 100).toFixed(4))) : String(v);
      return (
        <div className="kpi-cellin">
          <span className={`kpi-sfx ${c.pct && v !== "N/A" ? "kpi-sfx--pct" : ""}`}><FreshInput className={`kpi-in min-w-0 ${v === null ? "kpi-in--empty" : ""} ${ch ? "kpi-in--changed" : ""}`} inputMode="decimal" aria-label={`Tiêu chí ${c.code}`} disabled={v === "N/A"}
            value={shown} placeholder={v === "N/A" ? "N/A" : ""} onChange={(e) => { const n = toNum(e.target.value); setVal(c.code, n === null ? null : c.pct ? n / 100 : n); }} />{c.pct && v !== "N/A" && <i aria-hidden>%</i>}</span>
          {es >= 1 && <label className="kpi-na" title="Không có chứng từ để đếm — loại khỏi mẫu số"><input type="checkbox" checked={v === "N/A"} onChange={(e) => setVal(c.code, e.target.checked ? "N/A" : null)} />N/A</label>}
        </div>
      );
    }
    return <span className={ch ? "font-bold text-red-600" : ""}>{showVal(c, v)}</span>;
  };
  const noteCell = (k: number, code: string) => {
    if (k === es && draft) return <input className="kpi-note-in" value={draft.notes[code] ?? ""} maxLength={1000} placeholder={k === 0 ? "Tử số, mẫu số, số chứng từ…" : "Căn cứ điều chỉnh…"} aria-label={`Ghi chú ${code}`} onChange={(e) => setNote(code, e.target.value)} />;
    const n = cols[k].input?.notes[code];
    return n ? <span className="block whitespace-pre-line break-words text-xs text-slate-600">{n}</span> : null;
  };
  /** Ghi chú ô nhập theo file Excel V08 (theo mã Khối), không có thì dùng hướng dẫn trong mẫu KPI */
  const hintOf = (c: BlockCriterion) => BLOCK_NOTES_V08[unit.blockCode]?.[c.code] ?? `${c.hint ?? ""}\nCách tính: ${c.rule}`.trim();
  const guide = (k: number, c: BlockCriterion) => `${hintOf(c)}${k === 1 ? `\n— BKS: ${GUIDE_BKS}` : k === 2 ? `\n— Ban lãnh đạo: ${GUIDE_LEAD}` : "\n— Khối không tự ghi N/A."}`;
  const sc = (k: number, first = false) => `${k === es ? "kpi-col-on" : ""} kpi-s${k}${first ? " kpi-stage-start" : ""}`;
  const nc = (k: number) => `kpi-note-col ${k === es && draft ? "" : "kpi-note-col--ro"} ${sc(k)}`;
  const total = (k: number, text: React.ReactNode) => <Fragment key={k}><td className={sc(k, true)} /><td className={`text-right font-semibold tabular-nums ${sc(k)}`}>{text}</td><td className={sc(k)} /></Fragment>;
  const res = (k: number) => cols[k].result;
  const st = EVAL_STATUS[view.status];
  const headName = (k: number) => (k === 2 ? `${cfg.labels.lead.toUpperCase()} (CHÍNH THỨC)` : [cfg.labels.self, cfg.labels.bks][k].toUpperCase());
  const groupsOf = (part: number) => [...new Set(unit.criteria.filter((c) => c.part === part).map((c) => c.group))];
  const steps = [[cfg.labels.self, view.people.preparer], ...(view.skipBks ? [] : [[cfg.labels.bks, view.people.checker]]), [cfg.labels.lead, view.people.finalizer]];
  const stepIdx = (k: number) => (view.skipBks && k === 2 ? 1 : k);

  return (
    <div style={{ "--aw": accentOf(2) } as React.CSSProperties} className="sheet space-y-4 pb-24">
      {local.banner}
      <Hero eyebrow="Phiếu chấm · Giải 2 · KPI tập thể Khối / Phòng / Ban" title={view.snapshot.name}
        meta={<><span className={`badge ${st.cls}`}>{st.label}</span><span>{view.period.name}</span></>}
        actions={<Link href="/kpi-khoi" className="btn btn-sm no-underline">← Danh sách phiếu</Link>} />

      <div className="kpi-flow">
        {steps.map(([lbl, p], i) => {
          const cur = view.status === "FINALIZED" ? 99 : stepIdx(view.stage);
          return (
            <div key={lbl} className={`kpi-flow-step ${cur > i ? "kpi-flow-step--done" : cur === i ? "kpi-flow-step--on" : ""}`}>
              <span className="kpi-flow-num">{cur > i ? "✓" : i + 1}</span>
              <span className="min-w-0"><span className="block text-sm font-semibold">{lbl}</span><span className="block truncate text-xs opacity-70">{p}</span></span>
            </div>
          );
        })}
      </div>
      {view.returnReason && view.status !== "FINALIZED" && <div className="warn">Bị trả lại: {view.returnReason}</div>}
      {es === 0 && <div className="ok sheet-guide"><span>Nhập cột <b>Thực tế</b> và <b>Diễn giải</b> cho từng tiêu chí.</span>
        <Help label="Quy tắc chấm" items={[<>Diễn giải ghi tử số, mẫu số, số chứng từ. Tỷ lệ nhập dạng %, ví dụ 92.</>, <>Để trống: 0 điểm. Khối không tự ghi N/A.</>, ...(bc ? [<>Tiêu chí {String(bc.part).padStart((cfg.params.version ?? 3) >= 8 ? 2 : 1, "0")} (bình chọn) do BKS nhập số phiếu.</>] : [])]} /></div>}
      {es === 1 && <div className="ok">BKS đối chiếu: số của Khối đã điền sẵn — chỉ sửa ô có căn cứ (ô sửa chữ đỏ), nhập <b>số phiếu bình chọn</b>{unit.dkkc.length > 0 ? <> và <b>điều kiện khống chế</b></> : null} bên dưới.</div>}
      {es === 2 && <div className="ok">Ban lãnh đạo: số của {view.skipBks ? "Ban" : "BKS"} đã điền sẵn, gõ đè nếu điều chỉnh (ghi căn cứ). Điểm cột Ban lãnh đạo là <b>điểm chính thức</b>.</div>}

      <XfInfo title="A. THÔNG TIN KHỐI" cells={[
        [1, "Tên Khối", view.snapshot.name], [4, "Kỳ đánh giá", view.period.name],
        [2, "Chịu trách nhiệm đánh giá", view.people.preparer.replace(/\s*\(.*\)$/, "")], [5, "Kế hoạch năm (Tiêu chí 01)", view.plan != null ? `${view.plan.toLocaleString("vi-VN")} tỷ đồng` : "—"],
        [3, "Số tiêu chí", unit.criteria.length], [6, "Điểm chính thức", `Cột ${cfg.labels.lead}`],
      ]} note={<>Thông tin cố định (kế hoạch năm do quản trị / BKS thiết lập theo đợt). Ô <XfSwatch /> tô vàng là ô cần đánh giá.</>} />

      <section className="card space-y-3">
        <h2 className="xf-h smp-h">B. BẢNG ĐÁNH GIÁ<BlockSample cfg={full} unit={unit} plan={view.plan} /></h2>
        <div className="tbl-wrap">
          <table className="tbl kpi-tbl tbl-fixed text-sm" style={{ minWidth: `${43 + ks.length * 25}rem` }}>
            <colgroup><col style={{ width: "3rem" }} /><col style={{ width: "22rem" }} /><col style={{ width: "5.5rem" }} /><col style={{ width: "8rem" }} /><col style={{ width: "4.5rem" }} />
              {ks.map((k) => <Fragment key={k}><col style={{ width: "9.5rem" }} /><col style={{ width: "4.5rem" }} /><col style={{ width: "11rem" }} /></Fragment>)}</colgroup>
            <thead>
              <tr><th rowSpan={2}>STT</th><th rowSpan={2}>Nội dung mô tả</th><th rowSpan={2}>ĐVT</th><th rowSpan={2} className="text-right">Định mức</th><th rowSpan={2} className="text-right">Trọng số (%)</th>
                {ks.map((k) => <th key={k} colSpan={3} className={`kpi-stage-head text-center ${sc(k, true)}`}>{headName(k)}</th>)}</tr>
              <tr>{ks.map((k) => <Fragment key={k}><th className={`text-right ${sc(k, true)}`}>Thực tế</th><th className={`text-right ${sc(k)}`}>Điểm</th><th className={nc(k)}>{k === 0 ? "Diễn giải / Mô tả" : "Căn cứ điều chỉnh"}</th></Fragment>)}</tr>
            </thead>
            <tbody>
              {cfg.parts.map((p) => (
                <Fragment key={p.no}>
                  <tr className="kpi-group"><td colSpan={4} className="font-semibold">{p.name}</td><td className="text-right">{p.weight}</td>{ks.map((k) => total(k, fmt(res(k)?.parts[p.no])))}</tr>
                  {groupsOf(p.no).map((g) => (
                    <Fragment key={g}>
                      {p.no === 2 && <tr><td colSpan={5 + ks.length * 3} className="text-xs font-semibold uppercase text-slate-500">{BLOCK_GROUPS[g]}</td></tr>}
                      {unit.criteria.filter((c) => c.part === p.no && c.group === g).map((c) => (
                        <Fragment key={c.code}>
                          <tr>
                            <td className="tabular-nums">{c.code}</td>
                            <td><CellGuide guide={hintOf(c)} title={`${c.code}. ${c.name}`}>{c.name}<span className="kpi-hint" aria-hidden> ⓘ</span></CellGuide></td>
                            <td className="kpi-meta text-xs">{c.unit}</td><td className="kpi-meta text-right text-xs">{normLabel(c, view.plan, unit)}</td><td className="kpi-meta text-right">{c.weight}</td>
                            {ks.map((k) => (
                              <Fragment key={k}>
                                <td className={`text-right ${sc(k, true)}`}><CellGuide guide={guide(k, c)} title={`${c.code}. ${c.name}`}>{cell(k, c)}</CellGuide></td>
                                <td className={`text-right tabular-nums ${sc(k)}`}>{fmt(res(k)?.items[c.code])}</td>
                                <td className={nc(k)}>{noteCell(k, c.code)}</td>
                              </Fragment>
                            ))}
                          </tr>
                          {c.kht && (["a", "b"] as const).map((f) => (
                            <tr key={f} className="kpi-sub">
                              <td className="text-xs">{c.code}{f}</td><td colSpan={2} className="text-sm"><CellGuide guide={c.kht![f].hint ?? ""} title={c.kht![f].name}>{c.kht![f].name}</CellGuide></td><td className="kpi-meta text-right text-xs">{c.kht![f].unit}</td><td />
                              {ks.map((k) => {
                                const v = cols[k].input?.kht?.[f] ?? null;
                                const ch = changed(k, `kht${f}`, v, prevIn(k)?.kht?.[f] ?? null);
                                return (
                                  <Fragment key={k}>
                                    <td className={`text-right ${sc(k, true)}`}>
                                      {k === es && draft ? <FreshInput className={`kpi-in w-20 ${v === null ? "kpi-in--empty" : ""} ${ch ? "kpi-in--changed" : ""}`} inputMode="numeric" value={v ?? ""} aria-label={`${c.code}${f}`} onChange={(e) => setDraft({ ...draft, kht: { a: draft.kht?.a ?? null, b: draft.kht?.b ?? null, [f]: toNum(e.target.value) } })} />
                                        : <span className={ch ? "font-bold text-red-600" : ""}>{v ?? "—"}</span>}
                                    </td>
                                    <td className={sc(k)} /><td className={nc(k)}>{noteCell(k, `${c.code}${f}`)}</td>
                                  </Fragment>
                                );
                              })}
                            </tr>
                          ))}
                          {c.gang && (
                            <tr className="kpi-sub">
                              <td className="text-xs">{c.code}a</td><td colSpan={2} className="text-sm"><CellGuide guide={c.gang.hint ?? ""} title={c.gang.name}>{c.gang.name}</CellGuide></td><td className="kpi-meta text-right text-xs">Tối đa {cfg.params.gangSo} mốc</td><td className="kpi-meta text-right">—</td>
                              {ks.map((k) => {
                                const v = cols[k].input?.gang ?? null;
                                const ch = changed(k, "gang", v, prevIn(k)?.gang ?? null);
                                return (
                                  <td key={k} colSpan={3} className={`text-right ${sc(k, true)}`}>
                                    {k === es && draft ? <FreshInput className={`kpi-in w-20 ${v === null ? "kpi-in--empty" : ""} ${ch ? "kpi-in--changed" : ""}`} inputMode="numeric" value={v ?? ""} aria-label="Số mốc đường găng" onChange={(e) => setDraft({ ...draft, gang: toNum(e.target.value) })} />
                                      : <span className={ch ? "font-bold text-red-600" : ""}>{v ?? "—"}</span>} <span className="text-xs text-slate-500">{c.gang!.unit.toLowerCase()}{typeof v === "number" && v > cfg.params.gangSo ? ` · trừ thêm ${Math.round(cfg.params.gangTru * 100)}%` : ""}</span>
                                  </td>
                                );
                              })}
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {bc && (
        <section className="card space-y-2">
          <h2 className="xf-sub">{(cfg.parts.find((p) => p.no === bc.part)?.name ?? "Bình chọn của cán bộ điều hành").toUpperCase()}</h2>
          {view.voteCounts && draft && es !== null && es >= 1 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Cuộc bình chọn đã đóng: Xuất sắc <b>{view.voteCounts.xs}</b> · Tốt <b>{view.voteCounts.tot}</b> · Tổng phiếu <b>{view.voteCounts.total}</b></span>
              <button type="button" className="btn btn-sm" onClick={() => setDraft({ ...draft, votes: view.voteCounts!, values: bc ? { ...draft.values, [bc.code]: voteRatio(view.voteCounts, cfg.params) } : draft.values })}>Lấy số phiếu từ bình chọn</button>
            </div>
          )}
          {(cfg.params.version ?? 3) >= 8 ? <p className="muted text-xs">Điểm phiếu = phiếu Xuất sắc + {cfg.params.bcTot ?? 0.8} × phiếu Tốt; xếp hạng điểm phiếu giữa các Khối: {(cfg.params.rankScores ?? []).map((x) => `hạng ${x.rank} → ${x.score}`).join(", ")} điểm.</p> :
          <p className="muted text-xs">{cfg.params.bcTot !== undefined ? `Tỷ lệ = (phiếu Xuất sắc + ${cfg.params.bcTot} × phiếu Tốt) ÷ số cán bộ bình chọn. ` : null}{cfg.params.bcTot !== undefined ? null : "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu"} (số cán bộ điều hành tham gia). Dưới {Math.round(cfg.params.bcSan * 100)}%: 0 điểm; từ {Math.round(cfg.params.bcSan * 100)}%: điểm = trọng số × tỷ lệ. Tổng phiếu 0: N/A.</p>}
          <div className="flex flex-wrap gap-4 text-sm">
            {ks.map((k) => {
              const vt = cols[k].input?.votes ?? null;
              const edit = k === es && draft && es >= 1;
              return (
                <div key={k} className={`rounded-lg border border-[var(--shell-line)] p-2 kpi-s${k}`}>
                  <div className="mb-1 text-xs font-semibold text-slate-500">{headName(k)}</div>
                  {(["xs", "tot", "total"] as const).map((f) => (
                    <label key={f} className="mr-3 inline-flex items-center gap-1">{f === "xs" ? "Xuất sắc" : f === "tot" ? "Tốt" : "Tổng phiếu"}
                      {edit ? <FreshInput className="kpi-in w-16" inputMode="numeric" value={vt?.[f] ?? ""} onChange={(e) => setVotes(f, toNum(e.target.value))} /> : <b>{vt?.[f] ?? "—"}</b>}
                    </label>
                  ))}
                  <span className="text-xs text-slate-500">{(cfg.params.version ?? 3) >= 8 ? <>→ điểm phiếu <b>{showVal(bc, cols[k].input?.values[bc.code] ?? null)}</b>{!onlyL1 && cols[k].result?.voteRank ? <> · xếp hạng <b>{cols[k].result!.voteRank}</b></> : null}</> : <>→ tỷ lệ {showVal(bc, cols[k].input?.values[bc.code] ?? null)}</>}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {unit.dkkc.length > 0 && <section className="card space-y-2">
        <h2 className="xf-sub">ĐIỀU KIỆN KHỐNG CHẾ (ngoài thang 100)</h2>
        <p className="muted text-xs">Xảy ra 01 vụ có kết luận bằng văn bản: {cfg.labels.dkkc}, dù đủ điểm.</p>
        <div className="tbl-wrap">
          <table className="tbl kpi-tbl tbl-fixed text-sm" style={{ minWidth: `${43 + ks.length * 25}rem` }}>
            <colgroup><col style={{ width: "3rem" }} /><col style={{ width: "40rem" }} />{ks.map((k) => <Fragment key={k}><col style={{ width: "9.5rem" }} /><col style={{ width: "4.5rem" }} /><col style={{ width: "11rem" }} /></Fragment>)}</colgroup>
            <thead><tr><th>STT</th><th>Lỗi nghiêm trọng</th>{ks.map((k) => <th key={k} colSpan={3} className={`kpi-stage-head text-center ${sc(k, true)}`}>{headName(k)}</th>)}</tr></thead>
            <tbody>
              {unit.dkkc.map((d) => (
                <tr key={d.code}>
                  <td>{d.code}</td><td>{d.text}</td>
                  {ks.map((k) => {
                    const v = cols[k].input?.dkkc[d.code] ?? null;
                    const ch = changed(k, d.code, v, prevIn(k)?.dkkc[d.code] ?? null);
                    return (
                      <Fragment key={k}>
                        <td className={`text-right ${sc(k, true)}`}><CellGuide guide={d.hint ?? ""} title={d.code}>{k === es && draft
                          ? <FreshInput className={`kpi-in w-16 ${v === null ? "kpi-in--empty" : ""} ${ch ? "kpi-in--changed" : ""}`} inputMode="numeric" value={v ?? ""} aria-label={`Số vụ ${d.code}`} onChange={(e) => setDraft({ ...draft, dkkc: { ...draft.dkkc, [d.code]: toNum(e.target.value) } })} />
                          : <span className={ch ? "font-bold text-red-600" : ""}>{v ?? "—"}</span>}</CellGuide></td>
                        <td className={`text-sm ${sc(k)} ${typeof v === "number" && v > 0 ? "font-semibold text-red-700" : ""}`}>{v === null ? "" : v > 0 ? "Vi phạm" : "Không"}</td>
                        <td className={nc(k)}>{noteCell(k, d.code)}</td>
                      </Fragment>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}

      <section className="card space-y-2">
        <h2 className="xf-h">C. ĐIỂM SỐ – {view.snapshot.name.toUpperCase()}</h2>
        <div className="tbl-wrap">
          <table className="tbl kpi-tbl text-sm">
            <thead><tr><th>Nội dung</th>{ks.map((k) => <th key={k} className={`kpi-stage-head text-right ${sc(k, true)}`}>{headName(k)}</th>)}</tr></thead>
            <tbody>
              {cfg.parts.map((p) => <tr key={p.no}><td>Điểm {p.name} (tối đa {p.weight})</td>{ks.map((k) => <td key={k} className="text-right tabular-nums">{fmt(res(k)?.parts[p.no])}</td>)}</tr>)}
              <tr><td>Trọng số các tiêu chí ghi N/A (%)</td>{ks.map((k) => <td key={k} className="text-right">{res(k) ? res(k)!.naWeight : "—"}</td>)}</tr>
              <tr className="kpi-sum"><td className="font-semibold">TỔNG ĐIỂM (thang 100; có N/A thì quy đổi)</td>{ks.map((k) => <td key={k} className="text-right font-bold tabular-nums">{fmt(res(k)?.total, 1)}</td>)}</tr>
              {unit.dkkc.length > 0 && <tr><td>Vi phạm điều kiện khống chế</td>{ks.map((k) => <td key={k} className="text-right">{res(k) ? (res(k)!.violations.length ? `Có (${res(k)!.violations.length} dòng)` : "Không") : "—"}</td>)}</tr>}
              {!onlyL1 && <tr className="kpi-sum"><td className="font-semibold">Kết quả xét thi đua</td>{ks.map((k) => <td key={k} className={`text-right font-bold ${res(k)?.eligible ? "text-emerald-700" : res(k)?.pending ? "text-amber-700" : "text-red-700"}`}>{res(k)?.result ?? "—"}</td>)}</tr>}
              {!onlyL1 && <tr><td>Số ô đã điều chỉnh so với bên trước</td>{ks.map((k) => <td key={k} className="text-right">{k === 0 ? "—" : (view.changes[k]?.length ?? 0)}</td>)}</tr>}
              <tr><td>Ô còn trống</td>{ks.map((k) => <td key={k} className="text-right text-xs text-amber-700">{res(k) ? (res(k)!.missing.filter((x) => k > 0 || x !== bc?.code).join(", ") || "✓ Đã nhập đủ") : "—"}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </section>

      <ErrorBox error={err} />
      {msg && !err && <div className="ok">{msg}</div>}
      {(es !== null || view.access.canReopen) && (
        <div className="shell-actionbar sticky bottom-3 z-20 flex flex-wrap items-center gap-2">
          <span className={`text-sm ${dirty ? "font-semibold text-amber-700" : "text-slate-500"}`}>{dirty ? "● Có thay đổi chưa lưu" : "Đã lưu"}</span>
          <span className="ml-auto flex flex-wrap gap-2">
            {es !== null && <button className="btn" disabled={busy || !dirty} onClick={() => run(() => save(), "Đã lưu")}>Lưu</button>}
            {local.status}
            {view.access.canReturn && <button className="btn" disabled={busy} onClick={() => act("return", "", view.stage === 2 && !view.skipBks ? "Lý do trả lại cho BKS:" : "Lý do trả lại cho Khối:", true)}>{view.stage === 2 && !view.skipBks ? "Trả lại BKS" : "Trả lại Khối"}</button>}
            {view.access.canSubmit && <button className="btn btn-primary" disabled={busy} onClick={() => act("submit", `Gửi phiếu cho ${view.skipBks ? "Ban lãnh đạo" : "BKS"}? Sau khi gửi không sửa được trừ khi bị trả lại.`)}>{view.skipBks ? "Gửi Ban lãnh đạo" : "Gửi BKS"}</button>}
            {view.access.canForward && <button className="btn btn-primary" disabled={busy} onClick={() => act("forward", "", "Ý kiến BKS gửi Ban lãnh đạo (không bắt buộc):")}>Gửi Ban lãnh đạo</button>}
            {view.access.canFinalize && <button className="btn btn-primary" disabled={busy} onClick={() => act("finalize", "", "Ý kiến Ban lãnh đạo (không bắt buộc):")}>Chốt (chính thức)</button>}
            {view.access.canReopen && <button className="btn" disabled={busy} onClick={() => act("reopen", "", "Lý do mở lại phiếu:", true)}>Mở lại</button>}
          </span>
        </div>
      )}
    </div>
  );
}
