"use client";
import { uiConfirm } from "@/components/dialog";
/** Quản trị thêm / sửa / xoá giải thưởng bổ sung của đợt (tên, loại, tiêu chí) — ngay trên Tổng quan */
import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";

type Crit = { code: string; name: string; max: number | null };
export type Award = { id: string; name: string; kind: "TAP_THE" | "CA_NHAN"; description?: string; criteria: Crit[] };
const blank = (): Crit => ({ code: "", name: "", max: null });

export function AwardEditor({ periodId, award, mode }: { periodId: string; award?: Award; mode: "add" | "edit" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(award?.name ?? "");
  const [kind, setKind] = useState<Award["kind"]>(award?.kind ?? "CA_NHAN");
  const [desc, setDesc] = useState(award?.description ?? "");
  const [crit, setCrit] = useState<Crit[]>(award?.criteria.length ? award.criteria : [blank(), blank(), blank()]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const reset = () => { setName(award?.name ?? ""); setDesc(award?.description ?? ""); setKind(award?.kind ?? "CA_NHAN"); setCrit(award?.criteria.length ? award.criteria : [blank(), blank(), blank()]); setErr(null); };
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await api(`/api/admin/periods/${periodId}/giai`, { body: { awardId: award?.id ?? null, award: { name, kind, description: desc, criteria: crit.filter((c) => c.name.trim()) } } });
      setOpen(false); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!award || !await uiConfirm(`Xoá giải "${award.name}"?`)) return;
    setBusy(true);
    try { await api(`/api/admin/periods/${periodId}/giai`, { method: "DELETE", body: { awardId: award.id } }); setOpen(false); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  return (
    <>
      {mode === "add"
        ? <button type="button" className="aw-add" onClick={() => { reset(); setOpen(true); }} title="Thêm giải thưởng và tiêu chí"><span aria-hidden>+</span><em>Thêm giải</em></button>
        : <button type="button" className="aw-edit" onClick={() => { reset(); setOpen(true); }} aria-label={`Sửa giải ${award?.name}`} title="Sửa giải / tiêu chí">✎</button>}
      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="dialog" aria-modal onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="card w-full max-w-2xl space-y-3">
            <h2 className="!mb-0">{award ? "Sửa giải thưởng" : "Thêm giải thưởng"}</h2>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="block"><span className="label">Tên giải thưởng</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Giải Sáng kiến – Cải tiến" /></label>
              <div><span className="label">Loại</span><div className="flex h-[38px] items-center gap-3">{([["CA_NHAN", "Cá nhân"], ["TAP_THE", "Tập thể"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-1.5 text-sm"><input type="radio" checked={kind === k} onChange={() => setKind(k)} />{l}</label>)}</div></div>
            </div>
            <label className="block">
              <span className="label">Mô tả giải <small className="font-normal text-[var(--shell-muted)]">(đối tượng, điều kiện, cơ cấu giải…)</small></span>
              <textarea className="input min-h-[84px] resize-y" maxLength={1000} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ví dụ: Dành cho cá nhân có sáng kiến được áp dụng tại công trình, làm lợi từ 50 triệu đồng trở lên trong năm." />
              <span className="mt-0.5 block text-right text-[11px] text-[var(--shell-muted)]">{desc.length}/1000</span>
            </label>
            <div>
              <span className="label">Tiêu chí chấm</span>
              <div className="space-y-2">
                {crit.map((c, i) => (
                  <div key={i} className="grid grid-cols-[6rem_1fr_6rem_auto] gap-2">
                    <input className="input" value={c.code} placeholder={`TC ${String(i + 1).padStart(2, "0")}`} onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} aria-label="Mã" />
                    <input className="input" value={c.name} placeholder="Tên tiêu chí" onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label="Tên tiêu chí" />
                    <input className="input" inputMode="decimal" value={c.max ?? ""} placeholder="Điểm tối đa" onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, max: e.target.value === "" ? null : Number(e.target.value) || 0 } : x)))} aria-label="Điểm tối đa" />
                    <button type="button" className="btn btn-sm" onClick={() => setCrit(crit.filter((_, j) => j !== i))} aria-label="Xoá tiêu chí">✕</button>
                  </div>
                ))}
              </div>
              {crit.length < 30 && <button type="button" className="btn btn-sm mt-2" onClick={() => setCrit([...crit, blank()])}>+ Thêm tiêu chí</button>}
            </div>
            <p className="text-xs text-[var(--shell-muted)]">Giải bổ sung hiện ở Tổng quan cùng các giải chính. Chấm điểm theo tiêu chí của giải bổ sung sẽ được bổ sung sau.</p>
            <ErrorBox error={err} />
            <div className="flex flex-wrap justify-end gap-2">
              {award && <button type="button" className="btn mr-auto text-red-700" disabled={busy} onClick={del}>Xoá giải</button>}
              <button type="button" className="btn" onClick={() => setOpen(false)}>Huỷ</button>
              <button type="button" className="btn btn-primary" disabled={busy || !name.trim()} onClick={save}>Lưu</button>
            </div>
          </div>
        </div>
      , document.body)}
    </>
  );
}
