"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox, UserPicker } from "@/components/client";

type Title = { no: number; name: string; section: string; assessor: string };
type Tpl = { id: string; label: string; titles: Title[] };
type Row = { userId: string; titleNo: number; siteId: string | null; assessorId: string; reviewerId: string; approverId?: string | null };
type Pos = { id: string; label: string; name: string; titleNo: number | null; suggest: number | null };
export type BchProps = { templateId: string | null; templates: Tpl[]; assignments: Row[]; labels: Record<string, string>; positions: Pos[]; sites: { id: string; label: string }[]; sheetCount: number; reviewerId: string | null; approverId: string | null };

/** Cấu hình KPI cá nhân Ban chỉ huy công trường (33 chức danh) cho đợt xét — lưu riêng, báo thay đổi chưa lưu cho trang cha */
export default function BchSetup({ periodId, draft, data, onDirtyChange }: { periodId: string; draft: boolean; data: BchProps; onDirtyChange: (d: boolean) => void }) {
  const router = useRouter();
  const [tpl, setTpl] = useState<string | null>(data.templateId);
  const [rows, setRows] = useState<Row[]>(data.assignments);
  const [labels, setLabels] = useState<Record<string, string>>(data.labels);
  const [map, setMap] = useState<Record<string, number | null>>(Object.fromEntries(data.positions.map((p) => [p.id, p.titleNo])));
  const [reviewer, setReviewer] = useState<string>(data.reviewerId ?? "");
  const [approver, setApprover] = useState<string>(data.approverId ?? "");
  const [q, setQ] = useState("");
  const [saved, setSaved] = useState(JSON.stringify({ tpl: data.templateId, rows: data.assignments, reviewer: data.reviewerId ?? "", approver: data.approverId ?? "" }));
  const [savedMap, setSavedMap] = useState(JSON.stringify(Object.fromEntries(data.positions.map((p) => [p.id, p.titleNo]))));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = JSON.stringify({ tpl, rows, reviewer, approver }) !== saved;
  const mapDirty = JSON.stringify(map) !== savedMap;
  useEffect(() => { onDirtyChange(dirty || mapDirty); }, [dirty, mapDirty, onDirtyChange]);
  const titles = useMemo(() => data.templates.find((t) => t.id === tpl)?.titles ?? data.templates[0]?.titles ?? [], [tpl, data.templates]);
  const sections = useMemo(() => [...new Set(titles.map((t) => t.section))], [titles]);
  const tname = (no: number) => titles.find((t) => t.no === no)?.name ?? `Chức danh ${no}`;
  const lab = (id: string) => labels[id] ?? null;
  const remember = (id: string | null, l: string | null) => id && l && setLabels((s) => ({ ...s, [id]: l }));
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const missing = rows.filter((r) => !r.assessorId || !r.reviewerId).length;
  const shown = rows.map((r, i) => ({ r, i })).filter(({ r }) => !q || `${lab(r.userId) ?? ""} ${tname(r.titleNo)}`.toLowerCase().includes(q.toLowerCase()));
  const titleSelect = (value: number | null, onChange: (v: number | null) => void, disabled = false) => (
    <select className="input !py-1 text-sm" disabled={disabled} value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">— Không thuộc KPI BCH —</option>
      {sections.map((s) => <optgroup key={s} label={s}>{titles.filter((t) => t.section === s).map((t) => <option key={t.no} value={t.no}>{t.no}. {t.name}</option>)}</optgroup>)}
    </select>
  );

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const saveMap = () => run(async () => {
    await api(`/api/admin/periods/${periodId}/bch-titles`, { method: "PUT", body: { rows: Object.entries(map).map(([positionId, titleNo]) => ({ positionId, titleNo })) } });
    setSavedMap(JSON.stringify(map));
  }, "Đã lưu ánh xạ chức vụ → chức danh KPI");
  const suggest = () => run(async () => {
    if (!tpl) throw new ApiError("Chọn mẫu KPI BCH trước", "VALIDATION");
    if (mapDirty) throw new ApiError("Lưu ánh xạ chức vụ trước khi gợi ý", "VALIDATION");
    if (rows.length && !window.confirm("Thay danh sách phân công hiện tại bằng gợi ý tự động?")) return;
    const r = await api<{ rows: Row[]; labels: Record<string, string> }>(`/api/admin/periods/${periodId}/bch-kpi`, { body: { templateId: tpl, reviewerId: reviewer || null } });
    setLabels((s) => ({ ...s, ...r.labels }));
    setRows(r.rows);
  }, "Đã gợi ý phân công — kiểm tra, chỉnh rồi bấm Lưu KPI chức danh");
  const save = () => run(async () => {
    const bad = tpl ? rows.find((r) => !r.assessorId || !r.reviewerId) : null;
    if (bad) throw new ApiError(`Còn ${missing} người chưa có người đánh giá cấp 1 / BKS duyệt (vd ${lab(bad.userId) ?? bad.userId})`, "VALIDATION");
    await api(`/api/admin/periods/${periodId}/bch-kpi`, { method: "PUT", body: { templateId: tpl, reviewerId: reviewer || null, approverId: approver || null, assignments: tpl ? rows.map((r) => ({ ...r, approverId: approver || null })) : [] } });
    setSaved(JSON.stringify({ tpl, rows, reviewer, approver }));
  }, "Đã lưu cấu hình KPI BCH");

  return (
    <div className="space-y-3 border-t border-[var(--shell-line)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="!mb-0">KPI cá nhân theo chức danh (33 bộ – mẫu B4)</h3>
        {draft && (dirty || mapDirty) && <span className="text-xs font-semibold text-amber-700">● Có thay đổi chưa lưu ở phần KPI BCH</span>}
      </div>
      <p className="text-xs text-slate-500">Mỗi chức danh là <b>1 bộ KPI riêng</b>. Có chọn thì người giữ chức vụ đã gắn chức danh được chấm theo <b>bộ KPI của chức danh mình</b> (người đánh giá cấp 1 nhập → BKS duyệt) <b>thay cho</b> hồ sơ tự đánh giá thường. Gắn chức vụ ↔ chức danh: Bước A dưới đây hoặc Hệ quy chiếu.</p>
      <select className="input max-w-xl" disabled={!draft} value={tpl ?? ""} onChange={(e) => setTpl(e.target.value || null)}>
        <option value="">— Không dùng KPI cá nhân theo chức danh —</option>
        {data.templates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      {!draft && data.sheetCount > 0 && <p className="text-xs text-slate-500">Đã tạo {data.sheetCount} phiếu KPI BCH khi mở đợt.</p>}
      <ErrorBox error={err} />
      {msg && !err && <div className="ok">{msg}</div>}

      {tpl && (
        <>
          <div className="grid gap-3 rounded-xl border border-[var(--shell-line)] p-3 sm:grid-cols-2">
            <div className="sm:col-span-2 text-sm"><b>Quy trình 3 cấp:</b> Cấp 1 – Đại diện cụm (BCH) đề xuất & chấm → Cấp 2 – BKS (mặc định = cấp 1, điều chỉnh nếu có) → Cấp 3 – Lãnh đạo xác nhận (kết quả = cấp 2). Đại diện cụm khai ở Tổ chức → Cụm công trình.</div>
            <div><span className="label">Cấp 2 – BKS duyệt *</span>
              <UserPicker value={reviewer || null} label={lab(reviewer)} onChange={(id, l) => { remember(id, l); setReviewer(id ?? ""); if (id) setRows(rows.map((r) => ({ ...r, reviewerId: id }))); }} />
            </div>
            <div><span className="label">Cấp 3 – Lãnh đạo xác nhận (bỏ trống = BKS duyệt là chốt)</span>
              <UserPicker value={approver || null} label={lab(approver)} onChange={(id, l) => { remember(id, l); setApprover(id ?? ""); }} />
            </div>
          </div>
          <details className="rounded-xl border border-[var(--shell-line)] p-3" open={data.positions.every((p) => !p.titleNo)}>
            <summary className="cursor-pointer text-sm font-semibold">Bước A — Ánh xạ Chức vụ → chức danh KPI ({Object.values(map).filter(Boolean).length}/{data.positions.length} chức vụ đã gán) <span className="font-normal text-slate-500">· dùng chung mọi đợt</span></summary>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn btn-sm" disabled={!draft} onClick={() => setMap((m) => ({ ...m, ...Object.fromEntries(data.positions.filter((p) => !m[p.id] && p.suggest).map((p) => [p.id, p.suggest])) }))}>Gợi ý theo tên chức vụ</button>
              <button type="button" className="btn btn-sm btn-primary" disabled={!draft || !mapDirty || busy} onClick={saveMap}>Lưu ánh xạ</button>
            </div>
            <div className="tbl-wrap mt-2 max-h-[50vh] overflow-auto"><table className="tbl">
              <thead><tr><th>Chức vụ</th><th>Chức danh KPI BCH</th></tr></thead>
              <tbody>{data.positions.map((p) => <tr key={p.id}><td className="text-sm">{p.label}</td><td>{titleSelect(map[p.id] ?? null, (v) => setMap({ ...map, [p.id]: v }), !draft)}</td></tr>)}</tbody>
            </table></div>
          </details>

          <div className="space-y-2">
            <div className="text-sm font-semibold">Bước B — Phân công trước (không bắt buộc — đại diện cụm tự đề xuất trong đợt) ({rows.length} người{missing ? <span className="text-red-600"> · {missing} chưa đủ người đánh giá</span> : null})</div>
            {draft && (
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-[var(--shell-line)] p-3 text-sm">
                <div className="min-w-56 flex-1"><span className="label">BKS duyệt (cấp 2) – áp dụng cho mọi người</span>
                  <UserPicker value={reviewer || null} label={lab(reviewer)} onChange={(id, l) => { remember(id, l); setReviewer(id ?? ""); if (id) setRows(rows.map((r) => ({ ...r, reviewerId: id }))); }} />
                </div>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={suggest}>⚙ Gợi ý phân công tự động</button>
                <input className="input max-w-56" placeholder="Tìm người, chức danh…" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            )}
            <p className="text-xs text-slate-500">Gợi ý: chức danh theo Chức vụ (bước A), cụm theo nơi làm việc; người đánh giá cấp 1 theo quy chế của chức danh, ưu tiên cùng cụm → cùng khu vực. Ô đỏ: chưa tìm được, chọn tay (vd Tổng Giám đốc, Trưởng Ban An toàn).</p>
            {rows.length > 0 && (
              <div className="tbl-wrap max-h-[60vh] overflow-auto"><table className="tbl">
                <thead><tr><th>Người được đánh giá</th><th>Chức danh KPI</th><th>Cụm công trình</th><th>Người đánh giá cấp 1</th><th>BKS duyệt</th>{draft && <th></th>}</tr></thead>
                <tbody>{shown.slice(0, 400).map(({ r, i }) => {
                  const t = titles.find((x) => x.no === r.titleNo);
                  return (
                    <tr key={r.userId}>
                      <td className="text-sm">{lab(r.userId) ?? r.userId}</td>
                      <td className="min-w-56">{titleSelect(r.titleNo, (v) => v && set(i, { titleNo: v }), !draft)}</td>
                      <td className="min-w-44"><select className="input !py-1 text-sm" disabled={!draft} value={r.siteId ?? ""} onChange={(e) => set(i, { siteId: e.target.value || null })}>
                        <option value="">— Không gắn cụm —</option>{data.sites.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></td>
                      <td className={`min-w-56 ${r.assessorId ? "" : "bg-red-50"}`}>
                        {draft ? <UserPicker value={r.assessorId || null} label={lab(r.assessorId)} onChange={(id, l) => { remember(id, l); set(i, { assessorId: id ?? "" }); }} /> : <span className="text-sm">{lab(r.assessorId)}</span>}
                        {t && <div className="mt-0.5 text-[11px] text-slate-500">Quy chế: {t.assessor}</div>}
                      </td>
                      <td className={`min-w-56 ${r.reviewerId ? "" : "bg-red-50"}`}>{draft ? <UserPicker value={r.reviewerId || null} label={lab(r.reviewerId)} onChange={(id, l) => { remember(id, l); set(i, { reviewerId: id ?? "" }); }} /> : <span className="text-sm">{lab(r.reviewerId)}</span>}</td>
                      {draft && <td><button type="button" className="text-xs text-red-600" onClick={() => setRows(rows.filter((_, k) => k !== i))}>Bỏ</button></td>}
                    </tr>
                  );
                })}</tbody>
              </table></div>
            )}
            {shown.length > 400 && <p className="muted text-xs">Đang hiện 400/{shown.length} dòng — dùng ô tìm kiếm để lọc.</p>}
          </div>
        </>
      )}
      {draft && <div><button type="button" className="btn btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? "Đang lưu…" : "Lưu KPI chức danh"}</button></div>}
    </div>
  );
}
