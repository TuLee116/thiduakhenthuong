"use client";
import { useState } from "react";
import { api, ApiError, ErrorBox } from "@/components/client";

type Row = { row: number; data: Record<string, string>; errors: string[]; action?: "create" | "update" | "same"; changes?: string[] };
type Preview = { batchId: string; total: number; errorCount: number; summary: { create: number; update: number; same: number }; rows: Row[] };
type Filter = "all" | "err" | "create" | "update" | "same";
const ACT = { create: { label: "Tạo mới", cls: "bg-emerald-100 text-emerald-800" }, update: { label: "Cập nhật", cls: "bg-sky-100 text-sky-800" }, same: { label: "Không đổi", cls: "bg-slate-100 text-slate-600" } } as const;
type Done = { created: number; updated: number; unchanged: number; expires: string; credentials: { id: string; email: string; loginId: string; fullName: string; tempPassword: string }[] };

export default function ImportPage() {
  const [p, setP] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  async function preview(f: File) {
    setErr(null); setP(null); setDone(null); setBusy(true);
    const form = new FormData();
    form.append("file", f);
    try { setP(await api<Preview>("/api/admin/import/preview", { form })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!p) return;
    const parts = [p.summary.create && `tạo ${p.summary.create} tài khoản mới (cấp mật khẩu tạm)`, p.summary.update && `cập nhật ${p.summary.update} người`].filter(Boolean);
    if (!parts.length) { window.alert("File không có thay đổi nào so với dữ liệu hiện có."); return; }
    if (!window.confirm(`Ghi dữ liệu: ${parts.join(" và ")}?`)) return;
    setBusy(true); setErr(null);
    try { setDone(await api<Done>("/api/admin/import/commit", { body: { batchId: p.batchId } })); setP(null); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  function downloadCsv() {
    if (!done) return;
    // Ô bắt đầu bằng = + - @ bị Excel hiểu là công thức → thêm dấu ' (chống chèn công thức)
    const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const lines = ["ID đăng nhập,Email,Họ và tên,Mật khẩu tạm,Hết hạn", ...done.credentials.map((c) => [c.loginId, c.email, c.fullName, c.tempPassword, new Date(done.expires).toLocaleString("vi-VN")].map(cell).join(","))];
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "thong-tin-dang-nhap-tam.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const rows = !p ? [] : p.rows.filter((r) => filter === "all" || (filter === "err" ? r.errors.length > 0 : !r.errors.length && r.action === filter));

  return (
    <div className="space-y-4">
      <h1>Nhập / cập nhật CBNV từ Excel</h1>
      <div className="card space-y-2 text-sm">
        <p><b>Email (ID đăng nhập) là khóa định danh</b>: email chưa có → <b>tạo mới</b>; email đã có → <b>cập nhật</b> người đó theo file. Người không có trong file không bị ảnh hưởng.</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-sm no-underline" href="/api/admin/import/template">⬇ File mẫu trống (khai lần đầu)</a>
          <a className="btn btn-sm btn-primary no-underline" href="/api/admin/import/template?ds=1">⬇ Danh sách hiện có (để cập nhật)</a>
        </div>
        <p className="text-slate-600">Cột: <b>Họ và tên · ID đăng nhập · Chức vụ · Cấp bậc · Phòng ban · Vai trò · Ghi chú · Nơi làm việc</b>. Ghi <b>tên</b> (hoặc mã) đúng danh mục — file kèm sẵn các trang danh mục. Cập nhật hàng loạt: lọc / kéo thả trong Excel (vd đổi cả Ban chỉ huy sang Cụm mới) rồi nhập lại.</p>
        <p className="text-slate-600"><b>Tự động:</b> Cấp bậc bỏ trống = cấp mặc định của chức vụ; Nơi làm việc bỏ trống = Văn phòng; Vai trò mặc định của chức vụ (khai ở <a href="/quan-tri/to-chuc">Tổ chức → Chức vụ</a>) luôn được cộng thêm; Vai trò bỏ trống khi cập nhật = giữ nguyên, ghi <b>CBNV</b> = gỡ hết.</p>
        <p>Tải file lên để <b>xem trước</b> (chưa ghi gì), kiểm tra cột <b>Thao tác</b> rồi bấm <b>Ghi dữ liệu</b>. Tài khoản mới nhận mật khẩu tạm hiển thị <b>một lần</b>.</p>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => e.target.files?.[0] && preview(e.target.files[0])} />
        {busy && <p className="muted">Đang xử lý…</p>}
      </div>
      <ErrorBox error={err} />
      {p && (
        <div className="space-y-2">
          <div className={p.errorCount ? "err" : "ok"}>
            {p.total} dòng · {p.summary.create} tạo mới · {p.summary.update} cập nhật · {p.summary.same} không đổi · {p.errorCount ? `${p.errorCount} dòng lỗi — sửa file và tải lại` : "không có lỗi, sẵn sàng ghi"}
          </div>
          <div className="flex gap-2">
            <div className="flex flex-wrap gap-1">
              {([["all", `Tất cả (${p.total})`], ["update", `Cập nhật (${p.summary.update})`], ["create", `Tạo mới (${p.summary.create})`], ["same", `Không đổi (${p.summary.same})`], ["err", `Lỗi (${p.errorCount})`]] as [Filter, string][]).map(([k, l]) => (
                <button key={k} type="button" className={`btn btn-sm ${filter === k ? "btn-primary" : ""}`} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
            <button className="btn btn-primary ml-auto" disabled={busy || p.errorCount > 0} onClick={commit}>Ghi dữ liệu</button>
          </div>
          <div className="tbl-wrap max-h-[60vh] overflow-auto">
            <table className="tbl">
              <thead><tr><th>Dòng</th><th>Thao tác</th><th>Họ tên</th><th>ID đăng nhập</th><th>Chức vụ</th><th>Cấp bậc</th><th>Phòng ban</th><th>Vai trò</th><th>Ghi chú</th><th>Nơi làm việc</th><th>Lỗi</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.row} className={r.errors.length ? "bg-red-50" : ""}>
                    <td>{r.row}</td><td>{r.errors.length ? <span className="badge bg-red-100 text-red-700">Lỗi</span> : r.action && <><span className={`badge ${ACT[r.action].cls}`}>{ACT[r.action].label}</span>{r.changes?.length ? <div className="mt-0.5 text-[11px] text-slate-500">{r.changes.join(", ")}</div> : null}</>}</td><td>{r.data.fullName}</td><td className="text-xs">{r.data.email}</td><td>{r.data.position}</td><td>{r.data.grade}</td><td>{r.data.department}</td><td className="text-xs">{r.data.roles || (r.action === "create" ? "CBNV" : "(giữ nguyên)")}</td><td className="text-xs">{r.data.note}</td><td className="text-xs">{[r.data.place, r.data.site].filter(Boolean).join(" → ") || "Văn phòng"}</td>
                    <td className="text-xs text-red-700">{r.errors.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {done && (
        <div className="card space-y-2">
          <div className="ok">Đã tạo {done.created} tài khoản · cập nhật {done.updated} người · {done.unchanged} không đổi.{done.created > 0 && ` Mật khẩu tạm hết hạn lúc ${new Date(done.expires).toLocaleString("vi-VN")}.`}</div>
          {done.created > 0 && <>
          <div className="warn">Danh sách mật khẩu tạm CHỈ HIỂN THỊ LẦN NÀY. Tải về và giao an toàn cho từng CBNV, sau đó xóa file. Nếu mất, dùng “Cấp lại mã tạm”.</div>
          <button className="btn btn-primary" onClick={downloadCsv}>⬇ Tải danh sách (CSV)</button>
          <div className="tbl-wrap max-h-[50vh] overflow-auto">
            <table className="tbl"><thead><tr><th>ID đăng nhập</th><th>Họ tên</th><th>Mật khẩu tạm</th></tr></thead>
              <tbody>{done.credentials.map((c) => <tr key={c.id}><td className="font-mono">{c.loginId}</td><td>{c.fullName}</td><td className="font-mono">{c.tempPassword}</td></tr>)}</tbody>
            </table>
          </div>
          </>}
        </div>
      )}
    </div>
  );
}
