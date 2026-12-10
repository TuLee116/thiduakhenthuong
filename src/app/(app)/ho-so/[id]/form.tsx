"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EvaluationView } from "@/server/services/evaluations";
import { api, ApiError, ErrorBox } from "@/components/client";
import { EVAL_STATUS, STEP_STATUS, fmtDate, fmtDateTime, fmtNum } from "@/lib/labels";
import { scoreTotal, toCriterionDef, type ItemInput } from "@/lib/scoring";

type View = EvaluationView;
type Item = View["items"][number];

const stageName = (v: View, s: number) =>
  s === 0 ? (v.kind === "DEPARTMENT" ? "BĐH chấm" : "Tự chấm") : s === v.finalLevel ? "Chốt" : `Cấp ${s}`;

function inputText(it: Item, inp: ItemInput | null | undefined) {
  if (!inp) return "—";
  if (inp.na) return "Không áp dụng";
  if (it.method === "RATIO") return `${inp.numerator != null ? fmtNum(inp.numerator) : "?"}/${inp.denominator != null ? fmtNum(inp.denominator) : "?"}`;
  return inp.value != null ? fmtNum(inp.value) : "—";
}

export default function EvaluationForm({ view }: { view: View }) {
  const router = useRouter();
  const v = view;
  const acc = v.access;
  const editing = acc.editStage !== null;
  const [inputs, setInputs] = useState<Record<string, ItemInput>>(() =>
    Object.fromEntries(v.items.map((i) => [i.criterionId, (i.editInput as ItemInput) ?? {}])),
  );
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(v.items.map((i) => [i.criterionId, i.editNote ?? ""])));
  const [dirty, setDirty] = useState(false);
  const [version, setVersion] = useState(v.version);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileCrit, setFileCrit] = useState("");

  // Xem trước điểm (máy chủ tính lại khi lưu — số liệu chính thức theo máy chủ)
  const preview = useMemo(() => {
    if (!editing) return null;
    const defs = v.items.map((i) => toCriterionDef({ id: i.criterionId, code: i.code, name: i.name, maxScore: i.maxScore, weight: i.weight, method: i.method, params: i.params, decimals: i.decimals, naPolicy: i.naPolicy, allowNa: i.allowNa }));
    return scoreTotal(defs, inputs);
  }, [inputs, editing, v.items]);

  const set = (cid: string, patch: Partial<ItemInput>) => {
    setInputs((s) => ({ ...s, [cid]: { ...s[cid], ...patch } }));
    setDirty(true);
  };
  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

  async function save(): Promise<number> {
    const r = await api<{ version: number }>(`/api/evaluations/${v.id}/scores`, {
      method: "PUT",
      body: {
        version,
        stage: acc.editStage,
        items: v.items.map((i) => ({ criterionId: i.criterionId, input: inputs[i.criterionId] ?? {}, note: notes[i.criterionId] || null })),
      },
    });
    setVersion(r.version);
    setDirty(false);
    return r.version;
  }

  async function run(name: string, fn: () => Promise<unknown>, okMsg?: string) {
    setBusy(name);
    setErr(null);
    setMsg(null);
    try {
      await fn();
      if (okMsg) setMsg(okMsg);
      router.refresh();
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(null);
    }
  }

  const act = (action: string, text?: string) =>
    run(action, async () => {
      const ver = editing && dirty ? await save() : version;
      await api(`/api/evaluations/${v.id}/action`, { body: { action, version: ver, text } });
    });

  const ask = (q: string, required = true) => {
    const r = window.prompt(q);
    if (r === null) return null;
    if (required && !r.trim()) {
      setErr(new ApiError("Cần nhập lý do"));
      return null;
    }
    return r;
  };

  async function upload(f: File) {
    const form = new FormData();
    form.append("file", f);
    if (fileCrit) form.append("criterionId", fileCrit);
    await run("upload", () => api(`/api/evaluations/${v.id}/evidence`, { form }), "Đã tải lên minh chứng");
    if (fileRef.current) fileRef.current.value = "";
  }

  const snap = v.snapshot;
  const stagesShown = v.totals.map((t) => t.stage).filter((s) => s !== acc.editStage);
  const st = EVAL_STATUS[v.status];

  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-xs text-slate-500">{v.period.name} · {v.kind === "DEPARTMENT" ? "Phiếu đánh giá phòng ban" : "Hồ sơ cá nhân"}</div>
            <h1>{snap.fullName}</h1>
            <div className="text-sm text-slate-600">
              {snap.block} → {snap.department}
              {v.kind === "INDIVIDUAL" && <> · {snap.position} · Nơi làm việc: {snap.location}{snap.site ? ` → ${snap.site}` : ""}</>}
            </div>
          </div>
          <div className="sm:text-right">
            <span className={`badge ${st.cls}`}>{st.label}</span>
            {v.published && <span className="badge ml-1 bg-blue-100 text-blue-800">Đã công bố</span>}
            <div className="mt-1 text-xs text-slate-500">Hạn nộp: {fmtDate(v.period.submitDeadline)}</div>
          </div>
        </div>
        <ol className="flex flex-wrap gap-2 text-xs">
          {v.kind === "INDIVIDUAL" && <li className="rounded border border-slate-200 px-2 py-1">Người lập: {snap.fullName}</li>}
          {v.steps.map((s) => (
            <li key={s.level} className={`rounded border px-2 py-1 ${s.status === "PENDING" ? "border-brand-600 bg-brand-50" : s.status === "RETURNED" ? "border-amber-300 bg-amber-50" : s.status === "APPROVED" ? "border-emerald-300 bg-emerald-50" : "border-slate-200"}`}>
              <b>{s.level === 0 ? "BĐH chấm" : s.isFinal ? "Chốt" : `Cấp ${s.level}`}</b>: {s.approver.fullName} · {STEP_STATUS[s.status]}
              {s.score !== null && <> · {fmtNum(s.score)} đ</>}
              {s.actedAt && <span className="text-slate-500"> · {fmtDateTime(s.actedAt)}</span>}
              {s.comment && <div className="italic text-slate-600">“{s.comment}”</div>}
            </li>
          ))}
        </ol>
      </div>

      {v.status === "RETURNED" && v.returnReason && <div className="warn"><b>Hồ sơ bị trả bổ sung:</b> {v.returnReason}</div>}
      {editing && (
        <div className="ok">
          Bạn đang chấm ở bước <b>{stageName(v, acc.editStage!)}</b>.{" "}
          {acc.editStage! > 0 && "Số liệu cấp trước đã điền sẵn — sửa nếu cần, rồi xác nhận hoặc trả bổ sung có lý do."}
        </div>
      )}
      <ErrorBox error={err} />
      {err?.code === "CONFLICT" && <button className="btn" onClick={() => window.location.reload()}>Tải lại dữ liệu mới nhất</button>}
      {msg && <div className="ok">{msg}</div>}

      <section className="space-y-3">
        {v.items.map((it) => {
          const inp = inputs[it.criterionId] ?? {};
          const pr = preview?.items[it.criterionId];
          const p = it.params as { numeratorLabel?: string; denominatorLabel?: string; valueLabel?: string; tiers?: { min: number; score: number }[]; zeroDenominator?: string };
          const ev = v.evidences.filter((e) => e.criterionId === it.criterionId);
          return (
            <div key={it.criterionId} className="card space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900"><span className="font-mono text-xs text-slate-500">{it.code}</span> {it.name}</div>
                  {it.description && <div className="text-sm text-slate-600">{it.description}</div>}
                  <div className="text-xs text-slate-500">
                    Tối đa {fmtNum(it.maxScore)} điểm{Number(it.weight) !== 1 && ` × trọng số ${it.weight}`}
                    {it.evidenceSource && <> · Minh chứng: {it.evidenceSource}</>}
                    {it.requireEvidence && <b className="text-amber-700"> · Bắt buộc minh chứng</b>}
                    {it.method === "TIERS" && p.tiers && <> · Mốc: {p.tiers.map((t) => `≥${t.min} → ${t.score}đ`).join("; ")}</>}
                    {it.method === "RATIO" && <> · Không có đầu việc đến hạn: {p.zeroDenominator === "FULL" ? "đủ điểm" : p.zeroDenominator === "ZERO" ? "0 điểm" : "không áp dụng (quy đổi thang điểm)"}</>}
                  </div>
                </div>
                {pr && <div className={`text-right text-sm ${pr.ok ? "text-slate-900" : "text-red-600"}`}>{pr.ok ? (pr.na ? "Không áp dụng" : `${fmtNum(pr.score?.toString())} đ`) : pr.error}</div>}
              </div>

              {stagesShown.length > 0 && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {stagesShown.map((s) => {
                    const sc = it.scores.find((x) => x.stage === s);
                    return (
                      <span key={s} className="rounded bg-slate-100 px-2 py-1">
                        {stageName(v, s)}: {sc ? `${inputText(it, sc.input)}${!sc.input.na && it.method !== "MANUAL" ? ` → ${fmtNum(sc.score)}đ` : ""}` : "—"}
                        {sc?.note && <i className="text-slate-600"> · {sc.note}</i>}
                      </span>
                    );
                  })}
                </div>
              )}

              {editing && (
                <div className="grid max-w-3xl gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  {inp.na ? (
                    <div className="text-sm text-slate-600 sm:col-span-2">Đánh dấu Không áp dụng</div>
                  ) : it.method === "RATIO" ? (
                    <>
                      <div><label className="label">{p.numeratorLabel ?? "Tử số"}</label><input className="input" inputMode="numeric" value={inp.numerator ?? ""} onChange={(e) => set(it.criterionId, { numerator: num(e.target.value) })} /></div>
                      <div><label className="label">{p.denominatorLabel ?? "Mẫu số"}</label><input className="input" inputMode="numeric" value={inp.denominator ?? ""} onChange={(e) => set(it.criterionId, { denominator: num(e.target.value) })} /></div>
                    </>
                  ) : (
                    <div className="sm:col-span-2"><label className="label">{it.method === "TIERS" ? p.valueLabel ?? "Giá trị" : `Điểm (0 – ${fmtNum(it.maxScore)})`}</label><input className="input" inputMode="decimal" value={inp.value ?? ""} onChange={(e) => set(it.criterionId, { value: num(e.target.value) })} /></div>
                  )}
                  {it.allowNa && (
                    <label className="flex items-end gap-1 pb-2 text-sm"><input type="checkbox" checked={!!inp.na} onChange={(e) => set(it.criterionId, e.target.checked ? { na: true } : { na: false })} /> Không áp dụng</label>
                  )}
                  <div className="sm:col-span-3"><input className="input" placeholder="Ghi chú / giải trình (không bắt buộc)" value={notes[it.criterionId] ?? ""} onChange={(e) => { setNotes((s) => ({ ...s, [it.criterionId]: e.target.value })); setDirty(true); }} /></div>
                </div>
              )}
              {ev.length > 0 && (
                <div className="text-xs">📎 {ev.map((e) => <a key={e.id} href={`/api/evidence/${e.id}`} className="mr-2">{e.fileName}</a>)}</div>
              )}
            </div>
          );
        })}
      </section>

      <section className="card space-y-2">
        <h2>Tổng hợp điểm</h2>
        <div className="flex flex-wrap gap-3 text-sm">
          {v.totals.map((t) => (
            <div key={t.stage} className="rounded border border-slate-200 px-3 py-2">
              <div className="text-xs text-slate-500">{stageName(v, t.stage)}</div>
              <div className="text-lg font-semibold">{fmtNum(t.total)} <span className="text-xs font-normal text-slate-500">/ {fmtNum(t.totalMax)} · {fmtNum(t.percent)}%</span></div>
            </div>
          ))}
          {preview && (
            <div className="rounded border border-brand-600 bg-brand-50 px-3 py-2">
              <div className="text-xs text-brand-800">Đang nhập ({stageName(v, acc.editStage!)}){dirty && " – chưa lưu"}</div>
              <div className="text-lg font-semibold">{fmtNum(preview.total?.toString())} <span className="text-xs font-normal">/ {fmtNum(preview.totalMax.toString())} · {fmtNum(preview.percent?.toString())}%</span></div>
              {!preview.complete && <div className="text-xs text-red-600">Còn {Object.keys(preview.errors).length} tiêu chí chưa hoàn tất</div>}
            </div>
          )}
        </div>
        {v.result.finalScore !== null && (
          <div className="ok">
            Kết quả chốt: <b>{fmtNum(v.result.finalScore)}</b> điểm ({fmtNum(v.result.finalPercent)}%) · Xếp loại: <b>{v.result.classification ?? "—"}</b>
            {v.kind === "DEPARTMENT" && v.result.collectivePercent && <> · Tập thể {fmtNum(v.result.collectivePercent)}%, bình quân cá nhân {fmtNum(v.result.individualAvgPercent)}%</>}
            {v.result.awards.length > 0 && <div>Đề xuất danh hiệu: <b>{v.result.awards.join(", ")}</b></div>}
          </div>
        )}
        {v.kind === "DEPARTMENT" && v.deptContext && v.deptContext.weight > 0 && (
          <p className="muted">Điểm phòng ban = {Math.round((1 - v.deptContext.weight) * 100)}% điểm tập thể + {Math.round(v.deptContext.weight * 100)}% bình quân điểm cá nhân đã chốt của phòng (hiện {fmtNum(v.deptContext.individualAvg)}% trên {v.deptContext.count} hồ sơ).</p>
        )}
        {v.kind === "INDIVIDUAL" && acc.isSubject && !v.published && v.status !== "DRAFT" && <p className="muted">Điểm các cấp và kết quả chốt sẽ hiển thị khi đợt xét được công bố.</p>}
      </section>

      <section className="card space-y-2">
        <h2>Minh chứng</h2>
        {v.evidences.length === 0 ? <p className="muted">Chưa có minh chứng.</p> : (
          <ul className="space-y-1 text-sm">
            {v.evidences.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2">
                <a href={`/api/evidence/${e.id}`}>{e.fileName}</a>
                <span className="text-xs text-slate-500">{(e.size / 1024).toFixed(0)} KB{e.criterionId && ` · ${v.items.find((i) => i.criterionId === e.criterionId)?.code}`}</span>
                {acc.canManageEvidence && (
                  <button className="text-xs text-red-600" onClick={() => window.confirm("Xóa minh chứng này?") && run("del", () => api(`/api/evidence/${e.id}`, { method: "DELETE" }))}>Xóa</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {acc.canManageEvidence && (
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="label">Gắn với tiêu chí</label>
              <select className="input" value={fileCrit} onChange={(e) => setFileCrit(e.target.value)}>
                <option value="">— Chung —</option>
                {v.items.map((i) => <option key={i.criterionId} value={i.criterionId}>{i.code} – {i.name}</option>)}
              </select>
            </div>
            <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.xlsx,.docx" className="text-sm" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} disabled={busy !== null} />
            <span className="text-xs text-slate-500">PDF, JPG, PNG, XLSX, DOCX · tối đa 10 MB</span>
          </div>
        )}
      </section>

      {(editing || acc.canReopen) && (
        // Thanh nút dính đáy màn hình nhưng nằm trong khung nội dung → luôn thẳng lề dù menu trái ẩn/hiện
        <div className="shell-actionbar sticky bottom-3 z-20">
          <div className="flex flex-wrap justify-end gap-2">
            {editing && <button className="btn" disabled={!!busy || !dirty} onClick={() => run("save", save, "Đã lưu nháp")}>{busy === "save" ? "Đang lưu…" : "Lưu nháp"}</button>}
            {acc.canSubmit && <button className="btn btn-primary" disabled={!!busy} onClick={() => window.confirm("Gửi hồ sơ? Sau khi gửi bạn không sửa được trừ khi bị trả bổ sung.") && act("submit")}>Gửi duyệt</button>}
            {acc.canReturn && <button className="btn" disabled={!!busy} onClick={() => { const r = ask("Lý do trả bổ sung:"); if (r) act("return", r); }}>Trả bổ sung</button>}
            {acc.canApprove && <button className="btn btn-primary" disabled={!!busy} onClick={() => { const c = ask("Ý kiến (không bắt buộc):", false); if (c !== null) act("approve", c || undefined); }}>Xác nhận & chuyển tiếp</button>}
            {acc.canFinalize && <button className="btn btn-primary" disabled={!!busy} onClick={() => { const c = ask("Ý kiến chốt (không bắt buộc):", false); if (c !== null) act("finalize", c || undefined); }}>Chốt kết quả</button>}
            {acc.canReopen && <button className="btn btn-danger" disabled={!!busy} onClick={() => { const r = ask("Lý do mở lại hồ sơ đã chốt:"); if (r) act("reopen", r); }}>Mở lại</button>}
          </div>
        </div>
      )}
    </div>
  );
}
