"use client";
import { useLocalDraft } from "@/components/local-draft";
import { CellGuide } from "@/components/cell-guide";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Hero, accentOf } from "../../bao-cao/visual";
import { PeerPicker } from "../../de-xuat/peer-picker";
import type { Peer } from "../../de-xuat/board";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/components/client";
import { EVAL_STATUS } from "@/lib/labels";
import { computeEssay, type EssayConfig, type EssayInput } from "@/server/kpi/essay";

type View = {
  id: string; version: number; status: keyof typeof EVAL_STATUS; stage: number; returnReason: string | null; subjectType: "USER" | "BLOCK";
  period: { id: string; name: string }; snapshot: { name: string; position?: string; department?: string; block: string; template: { name: string } };
  config: EssayConfig; stages: { stage: number; input: EssayInput | null; result: ReturnType<typeof computeEssay> | null }[]; changed: string[]; changed3: string[]; visibleStages: number[];
  access: { edit: boolean; editStage: number | null; canSubmit: boolean; canForward: boolean; canFinalize: boolean; canReturn: boolean; canReopen: boolean };
  people: { assessor: string; reviewer: string; approver: string | null };
  /** Kiêm nhiệm: mỗi người chấm 1 phiếu riêng, điểm chung theo trọng số */
  l1By: Record<string, string> | null; merged: boolean;
  group: { hidden?: number; primaryId: string; ready: boolean; merged: boolean; waiting: boolean; part: boolean; parts: { id: string; current: boolean; assessor: string; weight: number; status: keyof typeof EVAL_STATUS; percent: number | null; canOpen: boolean }[]; coverage: number; percent: number | null; classification: string | null; weight: number } | null;
};
const LBL = ["Cấp 1 – Đại diện", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"];

/** Phiếu tự luận 3 cấp: cấp 1 điền → cấp 2 giữ / điều chỉnh → cấp 3 duyệt / điều chỉnh (kết quả chính thức) */
export default function EssayForm({ view, peers = [] }: { view: View; peers?: Peer[] }) {
  const router = useRouter();
  const es = view.access.editStage;
  const init = useMemo(() => (es === null ? null : view.stages[es]?.input ?? { answers: {} }), [es, view.stages]);
  const [inp, setInp] = useState<EssayInput | null>(init);
  const [ver, setVer] = useState(view.version);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Error | null>(null);
  const [dirty, setDirty] = useState(false);
  const local = useLocalDraft(es !== null ? `tu-luan:${view.id}:${es}` : null, inp, dirty, view.version, (v) => { setInp(v); setDirty(true); });
  const cfg = view.config;
  const cols = view.stages.filter((s) => view.visibleStages.includes(s.stage) && (s.stage === es || s.input)).map((s) => s.stage);
  const valOf = (k: number) => (k === es ? inp : view.stages[k]?.input);
  const res = (k: number) => computeEssay(cfg, valOf(k) ?? null);
  const set = (qid: string, patch: { text?: string; score?: number | null }) => { setInp((x) => ({ ...(x ?? { answers: {} }), answers: { ...(x?.answers ?? {}), [qid]: { ...(x?.answers?.[qid] ?? {}), ...patch } } })); setDirty(true); };

  async function save() {
    if (!inp) return ver;
    const r = await api<{ version: number }>(`/api/phieu-tu-luan/${view.id}`, { method: "PUT", body: { version: ver, input: inp } });
    setVer(r.version); setDirty(false); return r.version;
  }
  async function act(action: string, confirmText: string, ask?: string, required = false) {
    let text: string | undefined;
    if (ask) { const t = window.prompt(ask); if (t === null) return; if (required && !t.trim()) return; text = t; }
    else if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true); setErr(null);
    try { const v = dirty ? await save() : ver; await api(`/api/phieu-tu-luan/${view.id}`, { body: { action, version: v, text } }); router.refresh(); window.location.reload(); }
    catch (e) { setErr(e as ApiError); setBusy(false); }
  }

  return (
    <div style={{ "--aw": accentOf(view.subjectType === "BLOCK" ? 2 : 4) } as React.CSSProperties} className="sheet space-y-4">
      {local.banner}
      <Hero eyebrow={`Phiếu chấm · ${view.subjectType === "BLOCK" ? "Giải 2 · Tự luận tập thể phòng ban" : "Giải 4 · Tự luận cá nhân văn phòng"}`} title={view.snapshot.name}
        meta={<><span className={`badge ${EVAL_STATUS[view.status].cls}`}>{EVAL_STATUS[view.status].label}</span><span>{[view.snapshot.position, view.snapshot.block].filter(Boolean).join(" · ")}</span></>}
        actions={<Link href="/phieu-tu-luan" className="btn btn-sm no-underline">← Danh sách</Link>}
        kpis={[{ v: `${view.status === "FINALIZED" ? (view.people.approver ? 3 : 2) : view.stage}/${view.people.approver ? 3 : 2}`, ring: (view.status === "FINALIZED" ? (view.people.approver ? 3 : 2) : view.stage) / (view.people.approver ? 3 : 2) * 100, l: "bước đã xong", sub: view.status === "FINALIZED" ? "Đã chốt" : `Đang ở: Cấp ${view.stage + 1}` }]} />
      {view.subjectType === "USER" && <PeerPicker peers={peers} currentSheetId={view.id} kind="essay" periodId={view.period.id} dirty={dirty} />}

      <div className="kpi-flow">
        {[["Cấp 1 – Đại diện", view.people.assessor], [view.people.approver ? "Cấp 2 – BKS (điều chỉnh nếu có)" : "Cấp 2 – BKS duyệt (chốt)", view.people.reviewer], ...(view.people.approver ? [["Cấp 3 – Lãnh đạo duyệt (điều chỉnh nếu có)", view.people.approver]] : [])].map(([lbl, p], k) => (
          <div key={lbl} className={`kpi-flow-step ${view.status === "FINALIZED" || view.stage > k ? "kpi-flow-step--done" : view.stage === k ? "kpi-flow-step--on" : ""}`}>
            <span className="kpi-flow-num">{view.status === "FINALIZED" || view.stage > k ? "✓" : k + 1}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{lbl}</span><span className="block truncate text-xs opacity-70">{p}</span></span>
          </div>
        ))}
      </div>
      {view.returnReason && view.status !== "FINALIZED" && <div className="warn text-sm">Bị trả lại: {view.returnReason}</div>}
      {view.group && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-sm dark:border-indigo-900 dark:bg-indigo-950/40">
          <div className="font-semibold">{view.group.merged ? <>Kiêm nhiệm — phiếu gộp {view.group.parts.length} người chấm Cấp 1</> : view.group.part ? <>Kiêm nhiệm — bản chấm Cấp 1 độc lập của <b>{view.group.parts.find((x) => x.current)?.assessor ?? "—"}</b> (chỉ xem)</> : <>Kiêm nhiệm — phiếu Cấp 1 của <b>{view.group.parts.find((x) => x.current)?.assessor ?? "—"}</b>, trọng số <b>{view.group.weight}%</b></>}</div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {view.group.merged ? "Cột Cấp 1 = điểm gộp (bình quân theo trọng số), nội dung ghép theo người chấm. BKS / Lãnh đạo duyệt 1 phiếu này cho cả nhóm."
              : view.group.ready ? <>Đã đủ phiếu Cấp 1 — BKS / Lãnh đạo duyệt trên <Link href={`/phieu-tu-luan/${view.group.primaryId}`}>phiếu gộp</Link>.</>
              : "Mỗi người chấm điền & gửi phiếu Cấp 1 của mình. Khi đủ phiếu, hệ thống gộp thành 1 phiếu để BKS / Lãnh đạo duyệt."}
          </div>
          <table className="tbl tbl-fixed mt-2 text-xs">
            <colgroup><col style={{ width: "34%" }} /><col style={{ width: "14%" }} /><col style={{ width: "16%" }} /><col style={{ width: "22%" }} /><col style={{ width: "14%" }} /></colgroup>
            <thead><tr><th>Người chấm</th><th className="text-right">Trọng số</th><th className="text-right">% cấp 1</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {view.group.parts.map((x) => (
                <tr key={x.id} className={x.current && !view.group!.merged ? "font-semibold" : ""}>
                  <td>{x.assessor}</td><td className="text-right">{x.weight}%</td><td className="text-right">{x.percent === null ? "—" : `${x.percent}%`}</td>
                  <td><span className={`badge ${EVAL_STATUS[x.status].cls}`}>{EVAL_STATUS[x.status].label}</span></td>
                  <td>{view.group!.ready
                    ? (x.canOpen && !(view.group!.part && x.current) ? <Link href={`/phieu-tu-luan/${x.id}?ban=cap1`} title="Bản chấm Cấp 1 độc lập của người này (chỉ xem)">Bản chấm</Link> : null)
                    : x.current ? "đang xem" : x.canOpen ? <Link href={`/phieu-tu-luan/${x.id}`}>Mở</Link> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {view.group.hidden ? <div className="mt-2 text-[var(--shell-muted)]">Phần do người chấm khác đảm nhận không hiển thị với bạn.</div> : <div className="mt-2">
            {view.group.coverage < 99.9
              ? <span className="text-amber-700">Còn {Math.round((100 - view.group.coverage) * 100) / 100}% chưa có phiếu (người chấm chưa đề xuất) — chưa tính điểm chung.</span>
              : <>Điểm chung (tạm tính theo số liệu mới nhất): <b>{view.group.percent === null ? "—" : `${view.group.percent}%`}</b>{view.group.classification ? ` · ${view.group.classification}` : ""}</>}
          </div>}
        </div>
      )}

      {cfg.sections.map((sec, si) => (
        <section key={si} className="card space-y-3">
          <h2 className="!mb-0">{si + 1}. {sec.title}</h2>
          {sec.questions.map((q) => (
            <div key={q.id} className="space-y-1.5 border-t border-[var(--shell-line)] pt-3 first:border-0 first:pt-0">
              <div className="text-sm font-semibold">{q.id}. {q.text}{q.type !== "TEXT" && <span className="ml-1 font-normal text-slate-500">(tối đa {q.max} điểm)</span>}{view.changed.includes(q.id) && <span className="badge ml-2 bg-amber-100 text-amber-800">BKS điều chỉnh</span>}{view.changed3.includes(q.id) && <span className="badge ml-2 bg-emerald-100 text-emerald-800">Lãnh đạo điều chỉnh</span>}</div>
              {q.hint && <div className="text-xs text-slate-500">{q.hint}</div>}
              <div className={`grid gap-2 ${cols.length > 2 ? "lg:grid-cols-3" : cols.length > 1 ? "lg:grid-cols-2" : ""}`}>
                {cols.map((k) => {
                  const a = valOf(k)?.answers?.[q.id];
                  const editable = k === es;
                  return (
                    <div key={k} className={`rounded-lg p-2 ${editable ? "bg-emerald-50/60 dark:bg-emerald-950/20" : "bg-slate-50 dark:bg-slate-800/40"}`}>
                      <div className="mb-1 text-xs font-semibold text-slate-500">{k === 0 && view.merged ? "Cấp 1 – gộp các người chấm (rê chuột vào điểm để xem từng người)" : LBL[k]}</div>
                      {q.type !== "SCORE" && (editable
                        ? <textarea className="input min-h-24" maxLength={5000} value={a?.text ?? ""} onChange={(e) => set(q.id, { text: e.target.value })} placeholder="Nội dung tự luận…" />
                        : <div className="whitespace-pre-wrap text-sm">{a?.text || <span className="text-slate-400">—</span>}</div>)}
                      {q.type !== "TEXT" && (
                        <div className="mt-1 flex items-center gap-2 text-sm">Điểm:
                          {editable
                            ? <CellGuide guide={`${q.hint ? q.hint + "\n" : ""}Điểm từ 0 đến ${q.max}, bước 0,5. Để trống: chưa chấm (không gửi được).`} title={`${q.id}. ${q.text}`}><input className="input !w-24" type="number" min={0} max={q.max} step="0.5" value={a?.score ?? ""} onChange={(e) => set(q.id, { score: e.target.value === "" ? null : Number(e.target.value) })} /></CellGuide>
                            : k === 0 && view.l1By?.[q.id] ? <CellGuide guide={`Cấp 1 từng người chấm (điểm gộp = bình quân theo trọng số):\n${view.l1By[q.id]}`} title={`${q.id}. ${q.text}`}><b className="kpi-guide">{a?.score ?? "—"}</b></CellGuide> : <b>{a?.score ?? "—"}</b>}
                          <span className="text-slate-500">/ {q.max}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ))}

      <section className="card text-sm">
        <h2>Tổng hợp</h2>
        <table className="tbl"><thead><tr><th /><th className="text-right">Tổng điểm</th><th className="text-right">%</th><th>Xếp loại</th></tr></thead>
          <tbody>{cols.map((k) => { const r = res(k); return <tr key={k}><td>{LBL[k]}{k === cols[cols.length - 1] && view.status === "FINALIZED" ? " (chính thức)" : ""}</td><td className="text-right">{r.max ? `${r.total} / ${r.max}` : "—"}</td><td className="text-right">{r.percent ?? "—"}</td><td>{r.classification ?? "—"}</td></tr>; })}</tbody>
        </table>
      </section>

      {(es !== null || view.access.canFinalize || view.access.canReturn || view.access.canReopen) && (
        <div className="shell-actionbar sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2">
          {err ? <span className="text-sm font-semibold text-red-600" role="alert">⚠ {err.message}</span> : <span className={`text-sm ${dirty ? "font-semibold text-amber-700" : "text-slate-500"}`}>{dirty ? "● Có thay đổi chưa lưu" : "Đã lưu"}</span>}
          <div className="flex flex-wrap gap-2">
            {es !== null && <button className="btn" disabled={busy || !dirty} onClick={async () => { setBusy(true); setErr(null); try { await save(); } catch (e) { setErr(e as Error); } finally { setBusy(false); } }}>Lưu</button>}
            {local.status}
            {view.access.canSubmit && <button className="btn btn-primary" disabled={busy} onClick={() => act("submit", "Gửi phiếu cho BKS (cấp 2)? Sau khi gửi không sửa được trừ khi bị trả lại.")}>Gửi BKS</button>}
            {view.access.canReturn && <button className="btn" disabled={busy} onClick={() => act("return", "", view.stage === 2 ? "Lý do trả lại cho BKS:" : "Lý do trả lại cho cấp 1:", true)}>{view.stage === 2 ? "Trả lại BKS" : "Trả lại"}</button>}
            {view.access.canForward && <button className="btn btn-primary" disabled={busy} onClick={() => act("forward", "", "Ý kiến BKS gửi Lãnh đạo (không bắt buộc):")}>Gửi Lãnh đạo duyệt</button>}
            {view.access.canFinalize && <button className="btn btn-primary" disabled={busy} onClick={() => act("finalize", "", view.stage === 2 ? "Ý kiến Lãnh đạo (không bắt buộc):" : "Ý kiến BKS (không bắt buộc):")}>{view.stage === 2 ? "Duyệt & chốt (chính thức)" : "Duyệt (chính thức)"}</button>}
            {view.access.canReopen && <button className="btn btn-danger" disabled={busy} onClick={() => act("reopen", "", "Lý do mở lại phiếu:", true)}>Mở lại</button>}
          </div>
        </div>
      )}
    </div>
  );
}
