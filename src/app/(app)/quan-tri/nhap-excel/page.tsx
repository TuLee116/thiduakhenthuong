"use client";
import { useState } from "react";
import { api, ApiError, ErrorBox } from "@/components/client";

type Row = { row: number; data: Record<string, string>; errors: string[] };
type Preview = { batchId: string; total: number; errorCount: number; rows: Row[] };
type Done = { created: number; expires: string; credentials: { id: string; email: string; loginId: string; fullName: string; tempPassword: string }[] };

export default function ImportPage() {
  const [p, setP] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [onlyErr, setOnlyErr] = useState(false);

  async function preview(f: File) {
    setErr(null); setP(null); setDone(null); setBusy(true);
    const form = new FormData();
    form.append("file", f);
    try { setP(await api<Preview>("/api/admin/import/preview", { form })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!p || !window.confirm(`Tạo ${p.total} tài khoản và cấp mật khẩu tạm?`)) return;
    setBusy(true); setErr(null);
    try { setDone(await api<Done>("/api/admin/import/commit", { body: { batchId: p.batchId } })); setP(null); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  function downloadCsv() {
    if (!done) return;
    const lines = ["ID đăng nhập,Email,Họ và tên,Mật khẩu tạm,Hết hạn", ...done.credentials.map((c) => `${c.loginId},${c.email},"${c.fullName.replace(/"/g, '""')}",${c.tempPassword},${new Date(done.expires).toLocaleString("vi-VN")}`)];
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "thong-tin-dang-nhap-tam.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const rows = p ? (onlyErr ? p.rows.filter((r) => r.errors.length) : p.rows) : [];

  return (
    <div className="space-y-4">
      <h1>Nhập CBNV từ Excel</h1>
      <div className="card space-y-2 text-sm">
        <p>1. Tải <a href="/api/admin/import/template">file mẫu (.xlsx)</a>. Mỗi dòng một người: <b>STT · Họ và tên · ID đăng nhập · Chức vụ · Cấp bậc · Phòng ban · Vai trò · Ghi chú</b>, thêm cột <b>Nơi làm việc</b> (bỏ trống = Văn phòng; người ở công trình ghi tên Cụm hoặc Khu vực).</p>
        <p className="text-slate-600">ID đăng nhập: email công ty chỉ cần phần trước @. Chức vụ, cấp bậc, phòng ban, nơi làm việc ghi <b>tên</b> (hoặc mã) đúng như danh mục — file mẫu kèm sẵn các trang danh mục để tra.</p>
        <p>2. Tải file lên để <b>xem trước</b>: hệ thống kiểm tra từng dòng (email trùng, không có trong danh mục…) và <b>chưa ghi gì</b>.</p>
        <p>3. Khi không còn lỗi, bấm <b>Ghi dữ liệu</b>: tài khoản được tạo kèm mật khẩu tạm ngẫu nhiên, hiển thị <b>một lần</b>.</p>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => e.target.files?.[0] && preview(e.target.files[0])} />
        {busy && <p className="muted">Đang xử lý…</p>}
      </div>
      <ErrorBox error={err} />
      {p && (
        <div className="space-y-2">
          <div className={p.errorCount ? "err" : "ok"}>
            {p.total} dòng · {p.errorCount ? `${p.errorCount} dòng lỗi — sửa file và tải lại` : "Không có lỗi, sẵn sàng ghi"}
          </div>
          <div className="flex gap-2">
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={onlyErr} onChange={(e) => setOnlyErr(e.target.checked)} /> Chỉ hiện dòng lỗi</label>
            <button className="btn btn-primary ml-auto" disabled={busy || p.errorCount > 0} onClick={commit}>Ghi dữ liệu</button>
          </div>
          <div className="tbl-wrap max-h-[60vh] overflow-auto">
            <table className="tbl">
              <thead><tr><th>Dòng</th><th>STT</th><th>Họ tên</th><th>ID đăng nhập</th><th>Chức vụ</th><th>Cấp bậc</th><th>Phòng ban</th><th>Vai trò</th><th>Ghi chú</th><th>Nơi làm việc</th><th>Lỗi</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.row} className={r.errors.length ? "bg-red-50" : ""}>
                    <td>{r.row}</td><td>{r.data.stt}</td><td>{r.data.fullName}</td><td className="text-xs">{r.data.email}</td><td>{r.data.position}</td><td>{r.data.grade}</td><td>{r.data.department}</td><td className="text-xs">{r.data.roles || "CBNV"}</td><td className="text-xs">{r.data.note}</td><td className="text-xs">{[r.data.place, r.data.site].filter(Boolean).join(" → ") || "Văn phòng"}</td>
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
          <div className="ok">Đã tạo {done.created} tài khoản. Mật khẩu tạm hết hạn lúc {new Date(done.expires).toLocaleString("vi-VN")}.</div>
          <div className="warn">Danh sách mật khẩu tạm CHỈ HIỂN THỊ LẦN NÀY. Tải về và giao an toàn cho từng CBNV, sau đó xóa file. Nếu mất, dùng “Cấp lại mã tạm”.</div>
          <button className="btn btn-primary" onClick={downloadCsv}>⬇ Tải danh sách (CSV)</button>
          <div className="tbl-wrap max-h-[50vh] overflow-auto">
            <table className="tbl"><thead><tr><th>ID đăng nhập</th><th>Họ tên</th><th>Mật khẩu tạm</th></tr></thead>
              <tbody>{done.credentials.map((c) => <tr key={c.id}><td className="font-mono">{c.loginId}</td><td>{c.fullName}</td><td className="font-mono">{c.tempPassword}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
