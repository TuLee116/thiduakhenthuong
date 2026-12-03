"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";

export type EditorCriterion = {
  code: string; name: string; description: string; evidenceSource: string; maxScore: number; weight: number;
  method: "MANUAL" | "RATIO" | "TIERS"; params: Record<string, unknown>; decimals: number; naPolicy: "EXCLUDE" | "FULL" | "ZERO"; allowNa: boolean; requireEvidence: boolean;
};
type Opt = { id: string; label: string };

const blank = (): EditorCriterion => ({ code: "", name: "", description: "", evidenceSource: "", maxScore: 10, weight: 1, method: "MANUAL", params: {}, decimals: 1, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false });
const tiersText = (p: Record<string, unknown>) => ((p.tiers as { min: number; score: number }[]) ?? []).map((t) => `${t.min}:${t.score}`).join(", ");
const parseTiers = (s: string) => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean).map((x) => { const [min, score] = x.split(":").map((n) => Number(n.trim())); return { min, score }; });

export default function CriteriaEditor(p: { setId: string; setName: string; versionId?: string; version: number | null; readOnly: boolean; appliesTo: { positionIds?: string[]; gradeIds?: string[] }; note: string; criteria: EditorCriterion[]; positions: Opt[]; grades: Opt[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<EditorCriterion[]>(p.criteria.length ? p.criteria : [blank()]);
  const [pos, setPos] = useState<string[]>(p.appliesTo.positionIds ?? []);
  const [grd, setGrd] = useState<string[]>(p.appliesTo.gradeIds ?? []);
  const [note, setNote] = useState(p.note);
  const [tiersRaw, setTiersRaw] = useState<string[]>(() => (p.criteria.length ? p.criteria : [blank()]).map((c) => tiersText(c.params)));
  const [err, setErr] = useState<ApiError | null>(null);
  const ro = p.readOnly;
  const upd = (i: number, patch: Partial<EditorCriterion>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const updParams = (i: number, patch: Record<string, unknown>) => upd(i, { params: { ...rows[i].params, ...patch } });
  const total = rows.reduce((s, r) => s + (Number(r.maxScore) || 0) * (Number(r.weight) || 0), 0);

  async function save() {
    setErr(null);
    try {
      const criteria = rows.map((r, i) => ({ ...r, maxScore: Number(r.maxScore), weight: Number(r.weight), decimals: Number(r.decimals), params: r.method === "TIERS" ? { ...r.params, tiers: parseTiers(tiersRaw[i] ?? "") } : r.method === "RATIO" ? { ...r.params, zeroDenominator: r.params.zeroDenominator ?? "NA" } : {} }));
      const r = await api<{ versionId: string }>("/api/admin/criteria", { body: { setId: p.setId, versionId: p.versionId, note, appliesTo: { positionIds: pos, gradeIds: grd }, criteria } });
      router.push(`/quan-tri/tieu-chi/${r.versionId}`);
      router.refresh();
    } catch (e) { setErr(e as ApiError); }
  }
  const toggle = (arr: string[], set: (x: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  return (
    <div className="space-y-3 pb-20">
      <h1>{p.setName} – {p.version ? `phiên bản ${p.version}` : "phiên bản mới"}</h1>
      {ro && <div className="warn">Phiên bản đã ban hành/khóa — chỉ xem. Tạo phiên bản mới để thay đổi.</div>}
      <div className="card grid gap-3 md:grid-cols-2">
        <div>
          <div className="label">Áp dụng cho chức danh (bỏ trống = tất cả)</div>
          <div className="grid grid-cols-2 gap-0.5 text-xs">{p.positions.map((o) => <label key={o.id} className="flex gap-1"><input type="checkbox" disabled={ro} checked={pos.includes(o.id)} onChange={() => toggle(pos, setPos, o.id)} />{o.label}</label>)}</div>
        </div>
        <div>
          <div className="label">Áp dụng cho cấp bậc (bỏ trống = tất cả)</div>
          <div className="grid grid-cols-2 gap-0.5 text-xs">{p.grades.map((o) => <label key={o.id} className="flex gap-1"><input type="checkbox" disabled={ro} checked={grd.includes(o.id)} onChange={() => toggle(grd, setGrd, o.id)} />{o.label}</label>)}</div>
        </div>
        <div className="md:col-span-2"><label className="label">Ghi chú phiên bản / căn cứ quy chế</label><input className="input" disabled={ro} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>

      {rows.map((r, i) => (
        <div key={i} className="card space-y-2">
          <div className="grid gap-2 sm:grid-cols-12">
            <div className="sm:col-span-2"><label className="label">Mã</label><input className="input" disabled={ro} value={r.code} onChange={(e) => upd(i, { code: e.target.value })} /></div>
            <div className="sm:col-span-6"><label className="label">Tên tiêu chí</label><input className="input" disabled={ro} value={r.name} onChange={(e) => upd(i, { name: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label">Điểm tối đa</label><input className="input" type="number" step="0.5" disabled={ro} value={r.maxScore} onChange={(e) => upd(i, { maxScore: Number(e.target.value) })} /></div>
            <div className="sm:col-span-2"><label className="label">Trọng số</label><input className="input" type="number" step="0.1" disabled={ro} value={r.weight} onChange={(e) => upd(i, { weight: Number(e.target.value) })} /></div>
            <div className="sm:col-span-6"><label className="label">Mô tả</label><input className="input" disabled={ro} value={r.description} onChange={(e) => upd(i, { description: e.target.value })} /></div>
            <div className="sm:col-span-6"><label className="label">Nguồn minh chứng</label><input className="input" disabled={ro} value={r.evidenceSource} onChange={(e) => upd(i, { evidenceSource: e.target.value })} /></div>
            <div className="sm:col-span-3"><label className="label">Cách tính</label>
              <select className="input" disabled={ro} value={r.method} onChange={(e) => upd(i, { method: e.target.value as EditorCriterion["method"], params: {} })}>
                <option value="MANUAL">Nhập điểm trực tiếp</option><option value="RATIO">Công thức tỷ lệ</option><option value="TIERS">Mốc quy đổi</option>
              </select>
            </div>
            {r.method === "RATIO" && (
              <>
                <div className="sm:col-span-3"><label className="label">Nhãn tử số</label><input className="input" disabled={ro} value={(r.params.numeratorLabel as string) ?? ""} onChange={(e) => updParams(i, { numeratorLabel: e.target.value })} placeholder="Số việc đúng hạn" /></div>
                <div className="sm:col-span-3"><label className="label">Nhãn mẫu số</label><input className="input" disabled={ro} value={(r.params.denominatorLabel as string) ?? ""} onChange={(e) => updParams(i, { denominatorLabel: e.target.value })} placeholder="Số việc đến hạn" /></div>
                <div className="sm:col-span-3"><label className="label">Khi mẫu số = 0</label>
                  <select className="input" disabled={ro} value={(r.params.zeroDenominator as string) ?? "NA"} onChange={(e) => updParams(i, { zeroDenominator: e.target.value })}>
                    <option value="NA">Không áp dụng (quy đổi)</option><option value="FULL">Tính đủ điểm</option><option value="ZERO">Tính 0 điểm</option>
                  </select>
                </div>
              </>
            )}
            {r.method === "TIERS" && (
              <>
                <div className="sm:col-span-3"><label className="label">Nhãn giá trị</label><input className="input" disabled={ro} value={(r.params.valueLabel as string) ?? ""} onChange={(e) => updParams(i, { valueLabel: e.target.value })} /></div>
                <div className="sm:col-span-6"><label className="label">Mốc (mốc:điểm, cách bởi dấu phẩy)</label><input className="input" disabled={ro} value={tiersRaw[i] ?? ""} onChange={(e) => setTiersRaw(tiersRaw.map((t, k) => (k === i ? e.target.value : t)))} placeholder="95:20, 85:16, 70:12" /></div>
              </>
            )}
            <div className="sm:col-span-2"><label className="label">Làm tròn (số lẻ)</label><select className="input" disabled={ro} value={r.decimals} onChange={(e) => upd(i, { decimals: Number(e.target.value) })}><option value={0}>0</option><option value={1}>1</option><option value={2}>2</option></select></div>
            <label className="flex items-end gap-1 pb-2 text-sm sm:col-span-2"><input type="checkbox" disabled={ro} checked={r.allowNa} onChange={(e) => upd(i, { allowNa: e.target.checked })} /> Cho phép “Không áp dụng”</label>
            {r.allowNa && (
              <div className="sm:col-span-3"><label className="label">Xử lý khi không áp dụng</label>
                <select className="input" disabled={ro} value={r.naPolicy} onChange={(e) => upd(i, { naPolicy: e.target.value as EditorCriterion["naPolicy"] })}>
                  <option value="EXCLUDE">Loại khỏi mẫu, quy đổi thang điểm</option><option value="FULL">Tính đủ điểm</option><option value="ZERO">Tính 0 điểm</option>
                </select>
              </div>
            )}
            <label className="flex items-end gap-1 pb-2 text-sm sm:col-span-2"><input type="checkbox" disabled={ro} checked={r.requireEvidence} onChange={(e) => upd(i, { requireEvidence: e.target.checked })} /> Bắt buộc minh chứng</label>
          </div>
          {!ro && (
            <div className="flex gap-2">
              <button className="btn btn-sm" disabled={i === 0} onClick={() => { const x = [...rows]; [x[i - 1], x[i]] = [x[i], x[i - 1]]; setRows(x); const t = [...tiersRaw]; [t[i - 1], t[i]] = [t[i], t[i - 1]]; setTiersRaw(t); }}>↑</button>
              <button className="btn btn-sm text-red-600" onClick={() => { setRows(rows.filter((_, k) => k !== i)); setTiersRaw(tiersRaw.filter((_, k) => k !== i)); }}>Xóa tiêu chí</button>
            </div>
          )}
        </div>
      ))}
      <ErrorBox error={err} />
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 p-2">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-sm">Tổng điểm tối đa (× trọng số): <b>{total}</b> {total !== 100 && <span className="text-amber-700">(khác 100 — % vẫn quy đổi đúng)</span>}</span>
          <Link href="/quan-tri/tieu-chi" className="btn">Quay lại</Link>
          {!ro && <button className="btn" onClick={() => { setRows([...rows, blank()]); setTiersRaw([...tiersRaw, ""]); }}>+ Tiêu chí</button>}
          {!ro && <button className="btn btn-primary" onClick={save}>Lưu nháp</button>}
        </div>
      </div>
    </div>
  );
}
