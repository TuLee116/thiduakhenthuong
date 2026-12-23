"use client";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { downloadCsv } from "@/lib/csv";
import { Help } from "@/components/page-intro";

type Filter = { search?: string; departmentId?: string; status?: string; active?: string; login?: string };
type Result = { action: "temp" | "lock" | "unlock" | "delete"; done: number; skipped: { fullName: string; why: string }[]; expires: string; credentials: { id: string; loginId: string; email: string | null; fullName: string; tempPassword: string }[] };
const Ctx = createContext<{ sel: Set<string>; toggle: (id: string, on: boolean) => void; setMany: (ids: string[], on: boolean) => void } | null>(null);
const ACTION = { temp: "Cấp mật khẩu tạm (mới / cấp lại)", lock: "Khóa", unlock: "Mở khóa", delete: "Xoá sạch tài khoản (kèm hồ sơ của người đó)" } as const;

/** Bọc bảng tài khoản: giữ danh sách đang chọn (theo trang hiện tại) */
export function BulkProvider({ children }: { children: React.ReactNode }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (id: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const setMany = (ids: string[], on: boolean) => setSel((s) => { const n = new Set(s); ids.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });
  return <Ctx.Provider value={{ sel, toggle, setMany }}>{children}</Ctx.Provider>;
}
const useBulk = () => useContext(Ctx)!;

export function RowCheck({ id, label }: { id: string; label: string }) {
  const b = useBulk();
  return <input type="checkbox" aria-label={`Chọn ${label}`} checked={b.sel.has(id)} onChange={(e) => b.toggle(id, e.target.checked)} />;
}
export function PageCheck({ ids }: { ids: string[] }) {
  const b = useBulk();
  const all = ids.length > 0 && ids.every((id) => b.sel.has(id));
  return <input type="checkbox" aria-label="Chọn cả trang" checked={all} onChange={(e) => b.setMany(ids, e.target.checked)} />;
}

/** Thanh thao tác: áp dụng cho người đã chọn, hoặc toàn bộ kết quả lọc */
export function BulkBar({ total, filter }: { total: number; filter: Filter }) {
  const b = useBulk();
  const router = useRouter();
  const [action, setAction] = useState<"temp" | "lock" | "unlock" | "delete">("temp");
  const [scope, setScope] = useState<"sel" | "filter">("sel");
  const [reason, setReason] = useState("");
  const [includeChanged, setIncludeChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const n = scope === "sel" ? b.sel.size : total;

  /** Xoá nhanh những người đã tích (nút đỏ riêng) */
  async function quickDelete() {
    const k = b.sel.size;
    if (!k) return;
    const why = await uiPrompt(`XOÁ SẠCH ${k} tài khoản đã chọn?\n\nXoá tài khoản + hồ sơ, điểm, minh chứng, KPI, bình chọn của từng người. Hồ sơ người khác họ từng duyệt/chốt sẽ hiện “Tài khoản đã xoá”. Bỏ qua tài khoản quản trị và chính bạn. Chỉ giữ Nhật ký + bản sao trong kho GitHub riêng.\n\nLý do xoá:`);
    if (!why?.trim()) return;
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await api<Result>("/api/admin/accounts/bulk", { body: { action: "delete", reason: why, ids: [...b.sel] } });
      setRes(r); b.setMany([...b.sel], false); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  async function run() {
    if (!n) return;
    if (!await uiConfirm(`${ACTION[action]} cho ${n} tài khoản${scope === "filter" ? " (toàn bộ kết quả lọc)" : ""}?${action === "delete" ? "\n\nXOÁ SẠCH: tài khoản + hồ sơ, điểm, minh chứng, KPI, bình chọn của từng người. Hồ sơ người khác họ từng duyệt/chốt sẽ hiện “Tài khoản đã xoá”. Chỉ giữ Nhật ký + bản sao trong kho GitHub riêng." : ""}`)) return;
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await api<Result>("/api/admin/accounts/bulk", { body: { action, reason, includeChanged, ...(scope === "sel" ? { ids: [...b.sel] } : { filter }) } });
      setRes(r); b.setMany([...b.sel], false); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label><span className="label">Thao tác hàng loạt</span>
          <select className="input" value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
            {Object.entries(ACTION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label><span className="label">Áp dụng cho</span>
          <select className="input" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
            <option value="sel">Người đã tích ({b.sel.size})</option>
            <option value="filter">Toàn bộ kết quả lọc ({total})</option>
          </select>
        </label>
        <label className="min-w-56 flex-1"><span className="label">Lý do (ghi nhật ký)</span>
          <input className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="vd: Cấp mật khẩu đợt triển khai T12/2026" />
        </label>
        <button className="btn btn-primary" disabled={busy || !n || !reason.trim()} onClick={run}>{busy ? "Đang xử lý…" : `Thực hiện (${n})`}</button>
        {b.sel.size > 0 && <button className="btn border-red-300 bg-red-50 text-red-700 hover:bg-red-100" disabled={busy} onClick={quickDelete}>🗑 Xoá {b.sel.size} tài khoản đã chọn</button>}
      </div>

      {action === "temp" && (
        <label className="flex items-center gap-1 text-xs text-slate-600">
          <input type="checkbox" checked={includeChanged} onChange={(e) => setIncludeChanged(e.target.checked)} /> Cấp lại cả cho người đã tự đổi mật khẩu (mặc định bỏ qua)
        </label>
      )}
      <Help label="Lưu ý thao tác hàng loạt" items={[<>Xoá nhiều người: tích ô đầu dòng (hoặc ô tiêu đề để chọn cả trang) → “Xoá … tài khoản đã chọn”. Xoá cả kết quả lọc: thao tác “Xoá sạch” + “Toàn bộ kết quả lọc”.</>, <>Luôn bỏ qua tài khoản quản trị và chính bạn.</>, <>Cấp mật khẩu tạm: mọi phiên của người đó bị thu hồi; danh sách mật khẩu chỉ hiện <b>một lần</b>.</>]} />
      <ErrorBox error={err} />
      {res && (
        <div className="space-y-2">
          <div className="ok">{ACTION[res.action]}: {res.done} tài khoản{res.skipped.length ? ` · bỏ qua ${res.skipped.length}` : ""}.{res.action === "temp" && res.done > 0 && ` Mật khẩu tạm hết hạn lúc ${new Date(res.expires).toLocaleString("vi-VN")}.`}</div>
          {res.credentials.length > 0 && <>
            <div className="warn">Danh sách mật khẩu tạm CHỈ HIỂN THỊ LẦN NÀY. Tải về, giao an toàn cho từng CBNV rồi xóa file.</div>
            <button className="btn btn-primary" onClick={() => downloadCsv("mat-khau-tam.csv", [["ID đăng nhập", "Email", "Họ và tên", "Mật khẩu tạm", "Hết hạn"], ...res.credentials.map((c) => [c.loginId, c.email, c.fullName, c.tempPassword, new Date(res.expires).toLocaleString("vi-VN")])])}>⬇ Tải danh sách mật khẩu tạm (CSV)</button>
          </>}
          {res.skipped.length > 0 && (
            <details className="text-xs"><summary className="cursor-pointer">Xem {res.skipped.length} tài khoản bị bỏ qua</summary>
              <ul className="mt-1 list-disc pl-5">{res.skipped.slice(0, 200).map((x, i) => <li key={i}>{x.fullName} — {x.why}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
