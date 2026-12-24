"use client";
/** BKS / quản trị: chọn phiếu trong bảng (ô tích name="u") → xoá phiếu + dòng BTH để đề xuất lại từ đầu */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { uiConfirm, uiPrompt } from "@/components/dialog";

export function PurgeBar({ formId, periodId }: { formId: string; periodId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState("");
  const form = () => document.getElementById(formId) as HTMLFormElement | null;
  const boxes = () => [...(form()?.querySelectorAll<HTMLInputElement>('input[name="u"]') ?? [])];
  const run = async () => {
    const picked = boxes().filter((b) => b.checked);
    const ids = [...new Set(picked.map((b) => b.value))];
    if (!ids.length) { setErr(new Error("Tích chọn ít nhất 1 phiếu ở cột đầu bảng.")); return; }
    const names = [...new Set(picked.map((b) => b.dataset.name))].join(", ");
    if (!(await uiConfirm(`Xoá phiếu KPI của ${ids.length} người (${names})? Xoá cả phần kiêm nhiệm, số liệu đã nhập và dòng trong BTH đề xuất — Cấp 1 phải chọn lại từ đầu.`, { danger: true, ok: "Xoá phiếu" }))) return;
    const reason = await uiPrompt("Lý do xoá (lưu vào nhật ký):");
    if (!reason?.trim()) return;
    setBusy(true); setErr(null); setMsg("");
    try {
      const r = await api<{ users: number; sheets: number; nominations: number }>("/api/de-xuat/xoa", { body: { periodId, userIds: ids, reason } });
      setMsg(`Đã xoá ${r.sheets} phiếu của ${r.users} người${r.nominations ? ` · ${r.nominations} dòng BTH` : ""}.`);
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-1"><input type="checkbox" onChange={(e) => boxes().forEach((b) => { b.checked = e.target.checked; })} /> Chọn tất cả</label>
      <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={run}>{busy ? "Đang xoá…" : "Xoá phiếu đã chọn"}</button>
      <span className="text-xs text-[var(--shell-muted)]">Xoá để Cấp 1 đề xuất lại từ đầu · có lưu nhật ký</span>
      {msg && <span className="font-semibold text-emerald-700">✓ {msg}</span>}
      {err && <div className="w-full"><ErrorBox error={err} /></div>}
    </div>
  );
}
