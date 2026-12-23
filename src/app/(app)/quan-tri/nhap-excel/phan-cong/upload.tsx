"use client";
import { uiConfirm } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import type { AssignPreview } from "@/server/services/assignments";

export function AssignUpload() {
  const router = useRouter();
  const [p, setP] = useState<AssignPreview | null>(null);
  const [done, setDone] = useState<{ pairs: number; sheetsUpdated: number } | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function preview(f: File) {
    setErr(null); setP(null); setDone(null); setBusy(true);
    const form = new FormData();
    form.append("file", f);
    try { setP(await api<AssignPreview>("/api/admin/import/assign/preview", { form })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function fromNotes() {
    setErr(null); setP(null); setDone(null); setBusy(true);
    try { setP(await api<AssignPreview>("/api/admin/import/assign/from-notes", { body: {} })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!p) return;
    if (!await uiConfirm(`Ghi ${p.pairs} phân công cho ${p.subjects} CBNV (thay toàn bộ phân công cũ)?`)) return;
    setBusy(true); setErr(null);
    try { setDone(await api("/api/admin/import/assign/commit", { body: { batchId: p.batchId } })); setP(null); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <div className="card space-y-2 text-sm">
        <p><b>Cách 1 — lấy từ Ghi chú của danh sách ①</b> (không cần file): đọc phần <b>“NĐG: Người A, Người B”</b> trong Ghi chú từng CBNV.</p>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={fromNotes}>Lấy phân công từ ghi chú NĐG</button>
        <p className="pt-2"><b>Cách 2 — tải file</b> danh sách CBNV (.xlsx) có cột <b>HỌ VÀ TÊN</b> và <b>NGƯỜI ĐÁNH GIÁ</b>.</p>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => e.target.files?.[0] && preview(e.target.files[0])} />
        <p className="text-slate-600">Cả hai cách đều <b>xem trước</b> (chưa ghi gì); bấm Ghi mới thay toàn bộ phân công cũ.</p>
        {busy && <p className="muted">Đang xử lý…</p>}
      </div>
      <ErrorBox error={err} />
      {done && <div className="ok">Đã ghi {done.pairs} phân công. {done.sheetsUpdated ? `Cập nhật người chấm cho ${done.sheetsUpdated} phiếu chưa chốt.` : ""}</div>}
      {p && (
        <div className="space-y-2">
          <div className={p.errors.length ? "err" : "ok"}>
            {p.rows} dòng có Người đánh giá · {p.subjects} CBNV được phân công ({p.multi} kiêm nhiệm) · {p.skipped} không đánh giá (Lãnh đạo / Không xét) · {p.pairs} phân công
            {" · "}so với hiện tại: +{p.diff.added} / −{p.diff.removed} / giữ {p.diff.unchanged}{p.diff.reweighted ? ` · đổi trọng số ${p.diff.reweighted}` : ""}
            {p.errors.length ? ` · ${p.errors.length} lỗi — sửa file và tải lại` : " · sẵn sàng ghi"}
          </div>
          <div className="card text-sm">
            <b>Trọng số kiêm nhiệm:</b>{" "}
            {p.weightSheet
              ? <>đọc từ sheet <b>“{p.weightSheet}”</b> (cột Phân bổ trọng số) — <b>{p.weighted}</b>/{p.multi} CBNV kiêm nhiệm dùng trọng số của file; phiếu KPI chức danh / tự luận chưa chốt cập nhật theo trọng số này, phiếu đã chốt giữ nguyên.</>
              : <>file không có sheet “Phân bổ trọng số” — hệ thống tự tính (theo cụm nếu khớp, không thì chia đều).</>}
          </div>
          <div className="card text-sm">
            <b>Thời gian làm việc:</b>{" "}
            {p.tenure
              ? <><b>{p.tenure.full}</b> CBNV đủ 6 tháng · <b>{p.tenure.short}</b> CBNV chưa đủ 6 tháng (sheet “chưa đủ 6 tháng”){p.tenure.changed ? <> · đổi <b>{p.tenure.changed}</b> người so với hiện tại</> : ""}. CBNV chưa đủ 6 tháng vẫn được phân công chấm nhưng chỉ được đề xuất danh hiệu dành cho “Chưa đủ 6 tháng” / “Tất cả CBNV”, không cần phiếu KPI.</>
              : <>file không có sheet CBNV chưa đủ 6 tháng — giữ nguyên thời gian làm việc hiện có.</>}
          </div>
          {p.errors.length > 0 && (
            <div className="card text-sm"><b>Lỗi (phải sửa):</b>
              <ul className="ml-5 list-disc">{p.errors.map((x, i) => <li key={i}>{x.row ? `Dòng ${x.row}: ` : ""}{x.message}</li>)}</ul>
            </div>
          )}
          {p.warnings.length > 0 && (
            <details className="card text-sm" open={p.warnings.length <= 15}>
              <summary className="cursor-pointer"><b>Cảnh báo ({p.warnings.length})</b> — rà soát lại, không chặn ghi</summary>
              <ul className="ml-5 mt-1 list-disc">{p.warnings.map((x, i) => <li key={i}>{x.row ? `Dòng ${x.row}: ` : ""}{x.message}</li>)}</ul>
            </details>
          )}
          <div className="tbl-wrap">
            <table className="tbl text-sm">
              <thead><tr><th>Người chấm</th><th>ID đăng nhập</th><th className="text-right">Số CBNV</th><th className="text-right">Trong đó kiêm nhiệm</th><th /></tr></thead>
              <tbody>
                {p.evaluators.map((e) => (
                  <tr key={e.id}><td>{e.name}</td><td className="font-mono text-xs">{e.login}</td><td className="text-right">{e.count}</td><td className="text-right">{e.multi || ""}</td>
                    <td>{!e.canLogin && <span className="badge bg-amber-100 text-amber-800">chưa là tài khoản đánh giá</span>}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn btn-primary" disabled={busy || p.errors.length > 0} onClick={commit}>Ghi phân công</button>
        </div>
      )}
    </div>
  );
}
