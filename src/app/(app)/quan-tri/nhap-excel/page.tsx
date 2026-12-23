"use client";
import { uiConfirm, uiAlert } from "@/components/dialog";
import { useState } from "react";
import { api, ApiError, ErrorBox } from "@/components/client";
import { ImportTabs } from "./tabs";
import { FilePick, Panel, Stats, Status, Step, Steps } from "@/components/import-kit";

type Row = { row: number; data: Record<string, string>; errors: string[]; action?: "create" | "update" | "same"; changes?: string[] };
type Preview = { batchId: string; total: number; errorCount: number; summary: { create: number; update: number; same: number }; rows: Row[] };
type Filter = "all" | "err" | "create" | "update" | "same";
const ACT = { create: { label: "Thêm mới", cls: "bg-emerald-100 text-emerald-800" }, update: { label: "Cập nhật", cls: "bg-sky-100 text-sky-800" }, same: { label: "Không đổi", cls: "bg-slate-100 text-slate-600" } } as const;
type Done = { created: number; updated: number; unchanged: number; expires: string; credentials: { id: string; email: string; loginId: string; fullName: string; tempPassword: string }[] };

export default function ImportPage() {
  const [p, setP] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [fname, setFname] = useState<string | null>(null);

  async function preview(f: File) {
    setFname(f.name);
    setErr(null); setP(null); setDone(null); setBusy(true);
    const form = new FormData();
    form.append("file", f);
    try { setP(await api<Preview>("/api/admin/import/preview", { form })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!p) return;
    const parts = [p.summary.create && `thêm ${p.summary.create} người mới`, p.summary.update && `cập nhật ${p.summary.update} người`].filter(Boolean);
    if (!parts.length) { await uiAlert("File không có thay đổi nào so với dữ liệu hiện có."); return; }
    if (!await uiConfirm(`Ghi dữ liệu: ${parts.join(" và ")}?`)) return;
    setBusy(true); setErr(null);
    try { setDone(await api<Done>("/api/admin/import/commit", { body: { batchId: p.batchId } })); setP(null); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const rows = !p ? [] : p.rows.filter((r) => filter === "all" || (filter === "err" ? r.errors.length > 0 : !r.errors.length && r.action === filter));

  return (
    <div className="space-y-4">
      <ImportTabs active="duoc" />
      <Panel title="CBNV được đánh giá" lead="Danh sách CBNV cần chấm điểm. Người đã có được cập nhật, người chưa có được thêm mới; người không có trong file giữ nguyên."
        help={<ul>
          <li><b>Cột bắt buộc:</b> Họ và tên · Chức vụ · Phòng ban. Cột thêm: Cấp bậc · Nơi làm việc · Công trình kiêm nhiệm · Ghi chú. Ghi đúng tên (hoặc mã) theo danh mục kèm trong file.</li>
          <li><b>Nhận ra người đã có:</b> theo email → Mã CBNV → Họ và tên. Hai người trùng tên: ghi thêm Mã CBNV.</li>
          <li><b>Để trống:</b> Cấp bậc = cấp mặc định của chức vụ · Nơi làm việc = Văn phòng · Vai trò khi cập nhật = giữ nguyên (ghi <b>CBNV</b> = gỡ hết). Vai trò mặc định của chức vụ luôn được cộng thêm (<a href="/quan-tri/to-chuc">Tổ chức → Chức vụ</a>).</li>
          <li><b>Ai chấm ai:</b> nhập ở bước <b>2 · Phân công chấm</b> (file có cột “Người đánh giá”), hoặc ghi “NĐG: Người A, Người B” ở cột Ghi chú.</li>
          <li>Không liên quan đăng nhập: để trống cột ID đăng nhập. Tài khoản đăng nhập cấp ở <a href="/quan-tri/tai-khoan">Quản trị → Tài khoản</a>.</li>
        </ul>}>
        <Steps>
          <Step n={1} title="Tải file" hint="Lần đầu: file mẫu trống. Cập nhật: tải danh sách hiện có, sửa trong Excel.">
            <a className="btn btn-sm no-underline" href="/api/admin/import/template">⬇ File mẫu trống</a>
            <a className="btn btn-sm no-underline" href="/api/admin/import/template?ds=1">⬇ Danh sách hiện có</a>
          </Step>
          <Step n={2} title="Chọn file đã điền" hint="Hệ thống chỉ xem trước — chưa ghi gì.">
            <FilePick onFile={preview} disabled={busy} name={fname} />
            {busy && <span className="muted">Đang đọc file…</span>}
          </Step>
          <Step n={3} title="Kiểm tra và ghi" hint="Xem cột Thao tác bên dưới, không còn lỗi thì bấm Ghi dữ liệu." done={!!done} />
        </Steps>
      </Panel>
      <ErrorBox error={err} />
      {p && (
        <div className="space-y-2">
          <Status tone={p.errorCount ? "bad" : "ok"}>{p.errorCount ? `✕ ${p.errorCount} dòng lỗi — sửa file rồi chọn lại` : "✓ Không có lỗi — sẵn sàng ghi"}</Status>
          <Stats items={[{ l: "Dòng trong file", v: p.total }, { l: "Thêm mới", v: p.summary.create, tone: p.summary.create ? "ok" : undefined }, { l: "Cập nhật", v: p.summary.update, tone: p.summary.update ? "info" : undefined }, { l: "Không đổi", v: p.summary.same }, { l: "Dòng lỗi", v: p.errorCount, tone: p.errorCount ? "bad" : undefined }]} />
          <div className="flex gap-2">
            <div className="flex flex-wrap gap-1">
              {([["all", `Tất cả (${p.total})`], ["update", `Cập nhật (${p.summary.update})`], ["create", `Thêm mới (${p.summary.create})`], ["same", `Không đổi (${p.summary.same})`], ["err", `Lỗi (${p.errorCount})`]] as [Filter, string][]).map(([k, l]) => (
                <button key={k} type="button" className={`btn btn-sm ${filter === k ? "btn-primary" : ""}`} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
            <button className="btn btn-primary ml-auto" disabled={busy || p.errorCount > 0} onClick={commit}>Ghi dữ liệu</button>
          </div>
          <div className="tbl-wrap max-h-[60vh] overflow-auto">
            <table className="tbl">
              <thead><tr><th>Dòng</th><th>Thao tác</th><th>Họ tên</th><th>ID đăng nhập (nếu có)</th><th>Chức vụ</th><th>Cấp bậc</th><th>Phòng ban</th><th>Vai trò</th><th>Ghi chú</th><th>Nơi làm việc</th><th>Lỗi</th></tr></thead>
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
          <Status tone="ok">✓ Đã ghi: thêm {done.created} · cập nhật {done.updated} · không đổi {done.unchanged}</Status>
        </div>
      )}
    </div>
  );
}
