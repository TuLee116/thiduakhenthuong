"use client";
import { fmtDateTime } from "@/lib/labels";

export type Cred = { email: string | null; loginId: string; code?: string; fullName: string; tempPassword: string; expires: string };

/** Hiển thị thông tin đăng nhập tạm — đúng MỘT lần */
export function CredentialModal({ cred, onClose }: { cred: Cred; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
      <div className="card w-full max-w-sm space-y-2">
        <h3>Thông tin đăng nhập tạm</h3>
        <div className="warn text-xs">Chỉ hiển thị MỘT LẦN. Hãy giao trực tiếp/qua kênh an toàn. Hệ thống không lưu bản rõ.</div>
        <div className="text-sm">Họ tên: <b>{cred.fullName}</b></div>
        <div className="text-sm">ID đăng nhập: <b className="select-all">{cred.loginId}</b>{cred.email && cred.email !== cred.loginId && <span className="text-xs text-slate-500"> ({cred.email})</span>}</div>
        <div className="text-sm">Mật khẩu tạm: <b className="select-all font-mono text-lg">{cred.tempPassword}</b></div>
        <div className="text-xs text-slate-500">Hết hạn: {fmtDateTime(cred.expires)} · Bắt buộc đổi khi đăng nhập lần đầu</div>
        <button className="btn btn-primary w-full" onClick={onClose}>Đã giao, đóng</button>
      </div>
    </div>
  );
}
