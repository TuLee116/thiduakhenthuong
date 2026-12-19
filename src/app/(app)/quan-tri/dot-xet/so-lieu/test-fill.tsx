"use client";
/** Dữ liệu thử KPI cụm: tải file "KPI_15_cum…_du_lieu_gia_dinh.xlsx" → xem trước → điền đủ 3 cấp và chốt; xóa để khôi phục như cũ */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import type { TestFillPreview } from "@/server/services/site-kpi-testfill";

const fmt = (v: number | null) => (v === null ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 1 }));
const ST = { fill: ["Sẽ điền & chốt", "text-emerald-700"], finalized: ["Đã chốt — bỏ qua", "text-slate-500"], missing: ["Không có phiếu trong đợt", "text-amber-700"] } as const;

export function TestFillPanel({ periodId, last }: { periodId: string; last: { batchId: string; at: string; fileName: string; sheets: number } | null }) {
  const router = useRouter();
  const [p, setP] = useState<TestFillPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); setMsg(null); try { await fn(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); } };
  const upload = (f: File) => run(async () => {
    const form = new FormData(); form.append("file", f); form.append("periodId", periodId);
    setP(await api<TestFillPreview>("/api/admin/kpi-cum/thu", { form }));
  });
  const commit = () => run(async () => {
    const n = p!.rows.filter((r) => r.status === "fill").length;
    if (!await uiConfirm(`Điền số liệu file giả định cho ${n} cụm (Thông tin cụm + cột Cấp 1, BKS, Lãnh đạo) và CHỐT phiếu? Bấm “Xóa dữ liệu thử” để khôi phục như cũ.`)) return;
    const r = await api<{ filled: number }>("/api/admin/kpi-cum/thu", { method: "PUT", body: { batchId: p!.batchId, action: "commit" } });
    setP(null); setMsg(`Đã điền và chốt ${r.filled} phiếu cụm.`); router.refresh();
  });
  const revert = () => run(async () => {
    if (!await uiConfirm(`Xóa dữ liệu thử (${last!.sheets} phiếu cụm, điền lúc ${new Date(last!.at).toLocaleString("vi-VN")})? Các phiếu về đúng trạng thái trước khi điền.`)) return;
    const r = await api<{ reverted: number }>("/api/admin/kpi-cum/thu", { method: "PUT", body: { batchId: last!.batchId, action: "revert" } });
    setMsg(`Đã xóa dữ liệu thử — khôi phục ${r.reverted} phiếu.`); router.refresh();
  });

  const resetAll = () => run(async () => {
    const reason = await uiPrompt("Đánh giá lại từ đầu TOÀN BỘ phiếu KPI cụm của đợt: xóa số liệu cả 3 cột (Cấp 1 · BKS · Lãnh đạo), mọi phiếu về Cấp 1 chấm lại; Thông tin cụm giữ nguyên. Lý do:");
    if (!reason?.trim()) return;
    const r = await api<{ reset: number }>("/api/admin/kpi-cum/thu", { method: "PUT", body: { action: "reset", periodId, reason } });
    setP(null); setMsg(`Đã đưa ${r.reset} phiếu cụm về đánh giá lại từ đầu.`); router.refresh();
  });

  return (
    <details className="crit-card lim-card">
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0 flex-1">
          <h2 className="crit-title">Dữ liệu thử KPI cụm (file giả định) · Đánh giá lại từ đầu</h2>
          <span className="crit-sub">Tải file “KPI_15_cum_CT_BCH_V…_du_lieu_gia_dinh.xlsx” → tự điền Thông tin cụm và cả 3 cột (Cấp 1 · BKS · Lãnh đạo) cho từng cụm theo mã cụm, rồi chốt — không cần đăng nhập từng tài khoản</span>
        </div>
        {last && <span className="badge bg-amber-100 text-amber-800">Đang có dữ liệu thử · {last.sheets} phiếu</span>}
      </summary>
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="btn btn-sm cursor-pointer">⬆ Chọn file giả định (.xlsx)<input type="file" accept=".xlsx" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} /></label>
          {last && <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={revert}>Xóa dữ liệu thử ({last.sheets} phiếu)</button>}
          <button type="button" className="btn btn-sm ml-auto" disabled={busy} onClick={resetAll} title="Xóa số liệu cả 3 cột của mọi phiếu cụm trong đợt, về Cấp 1 chấm lại (giữ Thông tin cụm)">↺ Đánh giá lại từ đầu toàn bộ phiếu cụm</button>
          {busy && <span className="text-sm text-[var(--shell-muted)]">Đang xử lý…</span>}
          {msg && <span className="text-sm font-semibold text-emerald-700">✓ {msg}</span>}
        </div>
        {p && (
          <div className="space-y-2">
            <div className="tbl-wrap"><table className="xl">
              <thead><tr className="xl-h"><th className="xl-n">#</th><th className="text-left">Mã cụm</th><th className="text-left">Cụm công trình (file)</th><th>Tổng điểm (cột Lãnh đạo)</th><th>Kết quả</th><th className="text-left">Xử lý</th></tr></thead>
              <tbody>{p.rows.map((r, i) => (
                <tr key={r.code}><td className="xl-n">{i + 1}</td><td className="font-mono text-xs">{r.code}</td><td>{r.name}</td><td className="text-right font-semibold tabular-nums">{fmt(r.total)}</td><td>{r.result ?? "—"}</td>
                  <td className={ST[r.status][1]}>{ST[r.status][0]}{r.missing.length ? <div className="text-xs text-amber-700">Thiếu: {r.missing.join(", ")}</div> : null}</td></tr>
              ))}</tbody>
            </table></div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || !p.batchId} onClick={commit}>Điền {p.rows.filter((r) => r.status === "fill").length} cụm & chốt</button>
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setP(null)}>Hủy</button>
              {!p.batchId && <span className="text-sm text-amber-700">Không có phiếu nào để điền (mã cụm không khớp hoặc đã chốt).</span>}
            </div>
          </div>
        )}
        <ErrorBox error={err} />
      </div>
    </details>
  );
}
