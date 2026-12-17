"use client";
import { uiConfirm } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";

type Pos = { id: string; name: string; code: string; titleNo: number | null; people: number };

/** Gắn chức vụ cho từng chức danh KPI: mỗi chức danh = 1 bộ KPI riêng; người giữ chức vụ đã gắn → chấm theo bộ đó */
export function TitleBinding({ titleNo, titleName, positions, titles }: { titleNo: number; titleName: string; positions: Pos[]; titles: Record<number, string> }) {
  const router = useRouter();
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = positions.filter((p) => p.titleNo === titleNo);
  const set = async (positionId: string, no: number | null) => {
    setBusy(true); setErr(null);
    try { await api("/api/admin/bch-titles", { body: { action: "map", rows: [{ positionId, titleNo: no }] } }); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  return (
    <div className={`rounded-xl border p-2.5 text-sm ${mine.length ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/30" : "border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <b>Chức vụ chấm theo bộ KPI này:</b>
        {mine.length === 0 && <span className="text-amber-800 dark:text-amber-300">chưa có — chọn chức vụ bên cạnh</span>}
        {mine.map((p) => (
          <span key={p.id} className="badge bg-white text-slate-800 dark:bg-slate-800 dark:text-slate-100">
            {p.name} · {p.people} người
            <button type="button" className="ml-1 text-red-600" title="Bỏ gắn" disabled={busy} onClick={() => set(p.id, null)}>✕</button>
          </span>
        ))}
        <select className="input !w-auto !py-1 text-sm" disabled={busy} value="" onChange={(e) => e.target.value && set(e.target.value, titleNo)}>
          <option value="">+ Gắn chức vụ…</option>
          {positions.filter((p) => p.titleNo !== titleNo).map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.code}){p.titleNo ? ` — đang gắn: ${p.titleNo}. ${titles[p.titleNo] ?? ""}` : ""}</option>
          ))}
        </select>
      </div>
      {mine.length === 0 && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Chưa có chức vụ “{titleName}” trong Tổ chức? Bấm “Tạo chức vụ cho chức danh còn thiếu” ở đầu trang.</p>}
      <ErrorBox error={err} />
    </div>
  );
}

export function BindAll({ templateId, missing, unmappedSuggest }: { templateId: string; missing: number; unmappedSuggest: number }) {
  const router = useRouter();
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (action: "auto" | "create") => {
    if (action === "create" && !await uiConfirm(`Tạo chức vụ mới cho ${missing} chức danh chưa có chức vụ (tên = tên chức danh, cấp mặc định = cấp của chức danh) và gắn bộ KPI tương ứng?\n\nChức vụ đã có cùng tên (không phân biệt hoa/thường, dấu) sẽ được gắn, KHÔNG tạo trùng.`)) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await api<{ auto: number; created: number; skipped: string[] }>("/api/admin/bch-titles", { body: { action, templateId } });
      setMsg(`Đã gắn ${r.auto} chức vụ theo tên${action === "create" ? ` · tạo mới ${r.created} chức vụ` : ""}.${r.skipped.length ? ` Không tạo trùng tên: ${r.skipped.join("; ")} — gắn tay nếu cần.` : ""}`); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  return (
    <div className="card space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <b>{missing ? `${missing} chức danh chưa có chức vụ chấm theo` : "Cả 33 chức danh đã có chức vụ chấm theo"}</b>
        <button className="btn btn-sm" disabled={busy || !unmappedSuggest} onClick={() => go("auto")}>Tự gắn theo tên chức vụ{unmappedSuggest ? ` (${unmappedSuggest})` : ""}</button>
        <button className="btn btn-sm btn-primary" disabled={busy || !missing} onClick={() => go("create")}>Tạo chức vụ cho chức danh còn thiếu</button>
      </div>
      <p className="text-xs text-slate-500">Người giữ chức vụ đã gắn → khi mở đợt có KPI cá nhân theo chức danh, phiếu của người đó <b>chỉ gồm bộ KPI của chức danh này</b>. Gán chức vụ cho từng người ở Tài khoản / Nhập Excel.</p>
      {msg && <div className="ok">{msg}</div>}
      <ErrorBox error={err} />
    </div>
  );
}
