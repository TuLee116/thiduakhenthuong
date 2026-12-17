"use client";
import { uiConfirm } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";

export function Decide({ id, name, admin }: { id: string; name: string; admin: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Error | null>(null);
  const go = async (approve: boolean) => {
    if (!await uiConfirm(approve ? `Đồng ý cấp lại đăng nhập cho ${name}?\n\nNgười này đăng nhập lại như lần đầu (chỉ nhập ID, tự đặt mật khẩu mới); mật khẩu cũ và các phiên đang mở bị huỷ.` : `Từ chối yêu cầu của ${name}?`)) return;
    setBusy(true); setErr(null);
    try { await api(`/api/login-requests/${id}`, { body: { approve } }); router.refresh(); } catch (e) { setErr(e as Error); } finally { setBusy(false); }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {!admin && <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => go(true)}>Đồng ý</button>}
      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => go(false)}>Từ chối</button>
      {err && <span className="w-full"><ErrorBox error={err} /></span>}
    </span>
  );
}
