"use client";
import { useRef, useState } from "react";
import { api } from "@/components/client";

type Lock = { key: string; kind: string; who: string; count: number; minutes: number };

/** Mở khoá đăng nhập ngay (người dùng gõ sai mật khẩu / sai ID quá số lần) — không đổi mật khẩu */
export function LoginLocks() {
  const ref = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Lock[] | null>(null);
  const [msg, setMsg] = useState("");
  const load = async () => setRows(await api<Lock[]>("/api/admin/accounts/locks"));
  const clear = async (key: string | null) => {
    const r = await api<{ cleared: number }>("/api/admin/accounts/locks", { method: "POST", body: { key } });
    setMsg(`Đã mở khoá ${r.cleared} mục.`);
    await load();
  };
  return (
    <>
      <button type="button" className="btn" onClick={async () => { setMsg(""); ref.current?.showModal(); await load(); }}>🔓 Mở khoá đăng nhập</button>
      <dialog ref={ref} className="smp-dlg" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="smp-head">
          <div><div className="smp-eyebrow">Quản trị tài khoản</div><h3>Đang bị khoá đăng nhập</h3></div>
          <button type="button" className="smp-x" onClick={() => ref.current?.close()} aria-label="Đóng">✕</button>
        </div>
        <p className="smp-warn">Khoá do nhập sai quá số lần (5 lần / tài khoản, 100 lần / mạng trong 15 phút). Mở khoá không đổi mật khẩu. Nếu người dùng gõ sai ID (vd “hungnguyen” thay vì “hungn”), hãy nhắc ID đúng.</p>
        {msg && <div className="ok mb-2">{msg}</div>}
        {rows === null ? <p className="text-sm">Đang tải…</p> : rows.length === 0 ? <p className="text-sm text-[var(--shell-muted)]">Không có ai đang bị khoá.</p> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Loại</th><th>ID / mạng đã gõ</th><th className="w-20">Số lần sai</th><th className="w-28">Tự mở sau</th><th className="w-24" /></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.key}><td>{r.kind}</td><td className="font-mono text-sm">{r.who}</td><td className="text-center">{r.count}</td><td className="text-center">{r.minutes} phút</td>
                <td><button type="button" className="btn btn-sm" onClick={() => clear(r.key)}>Mở khoá</button></td></tr>
            ))}</tbody>
          </table></div>
        )}
        {!!rows?.length && <div className="mt-3 flex justify-end"><button type="button" className="btn btn-primary" onClick={() => clear(null)}>Mở khoá tất cả</button></div>}
      </dialog>
    </>
  );
}
