"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";
import { ROLE_LABEL, fmtDateTime } from "@/lib/labels";

type Role = keyof typeof ROLE_LABEL;
type U = { id: string; code: string; fullName: string; active: boolean; roles: Role[]; scopes: { role: Role; allDepartments: boolean; departmentId: string | null }[]; status: string };
const EDITABLE: Role[] = ["MANAGER", "FUNCTIONAL_BOARD", "FINALIZER", "REPORT_VIEWER", "ADMIN"];
const SCOPED: Role[] = ["FUNCTIONAL_BOARD", "REPORT_VIEWER"];

export default function AccountActions({ user, depts }: { user: U; depts: { id: string; name: string }[] }) {
  const router = useRouter();
  const [cred, setCred] = useState<{ email: string | null; loginId: string; code: string; fullName: string; tempPassword: string; expires: string } | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [edit, setEdit] = useState(false);
  const [roles, setRoles] = useState<Role[]>(user.roles);
  const [scopes, setScopes] = useState<Record<string, { all: boolean; ids: string[] }>>(() => {
    const m: Record<string, { all: boolean; ids: string[] }> = {};
    for (const r of SCOPED) {
      const s = user.scopes.filter((x) => x.role === r);
      m[r] = { all: s.some((x) => x.allDepartments), ids: s.map((x) => x.departmentId).filter(Boolean) as string[] };
    }
    return m;
  });

  async function issue() {
    const reason = window.prompt(user.status === "NOT_ISSUED" ? "Ghi chú cấp mã tạm (không bắt buộc):" : "Lý do cấp lại mã tạm (VD: quên mật khẩu):");
    if (reason === null) return;
    try {
      setCred(await api(`/api/admin/accounts/${user.id}/temp`, { body: { reason } }));
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }
  async function toggle() {
    const reason = window.prompt(user.active ? "Lý do khóa tài khoản:" : "Lý do mở khóa:");
    if (!reason?.trim()) return;
    try { await api(`/api/admin/accounts/${user.id}/active`, { body: { active: !user.active, reason } }); router.refresh(); } catch (e) { setErr(e as Error); }
  }
  async function saveRoles() {
    const reason = window.prompt("Lý do thay đổi vai trò/phạm vi:");
    if (!reason?.trim()) return;
    try {
      await api(`/api/admin/accounts/${user.id}/roles`, {
        body: { roles, reason, scopes: SCOPED.filter((r) => roles.includes(r)).map((r) => ({ role: r, allDepartments: scopes[r].all, departmentIds: scopes[r].ids })) },
      });
      setEdit(false);
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }

  return (
    <div className="flex flex-wrap gap-1">
      <button className="btn btn-sm" onClick={issue}>{user.status === "NOT_ISSUED" ? "Cấp mã tạm" : "Cấp lại mã tạm"}</button>
      <button className="btn btn-sm" onClick={toggle}>{user.active ? "Khóa" : "Mở khóa"}</button>
      <button className="btn btn-sm" onClick={() => setEdit(true)}>Vai trò</button>
      {err && <div className="w-full"><ErrorBox error={err} /></div>}
      {cred && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
          <div className="card w-full max-w-sm space-y-2">
            <h3>Thông tin đăng nhập tạm</h3>
            <div className="warn text-xs">Chỉ hiển thị MỘT LẦN. Hãy giao trực tiếp/qua kênh an toàn cho CBNV. Hệ thống không lưu bản rõ.</div>
            {cred.email
              ? <div className="text-sm">ID đăng nhập: <b className="select-all">{cred.loginId}</b> ({cred.fullName})<div className="text-xs text-slate-500">{cred.email}</div></div>
              : <div className="text-sm">Tài khoản chưa có email — đăng nhập bằng mã <b className="font-mono">{cred.code}</b> ({cred.fullName})</div>}
            <div className="text-sm">Mật khẩu tạm: <b className="select-all font-mono text-lg">{cred.tempPassword}</b></div>
            <div className="text-xs text-slate-500">Hết hạn: {fmtDateTime(cred.expires)} · Bắt buộc đổi khi đăng nhập lần đầu</div>
            <button className="btn btn-primary w-full" onClick={() => setCred(null)}>Đã giao, đóng</button>
          </div>
        </div>
      )}
      {edit && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
          <div className="card max-h-[90vh] w-full max-w-lg space-y-3 overflow-auto">
            <h3>Vai trò của {user.code} – {user.fullName}</h3>
            <div className="grid grid-cols-2 gap-1 text-sm">
              {EDITABLE.map((r) => (
                <label key={r} className="flex items-center gap-1">
                  <input type="checkbox" checked={roles.includes(r)} onChange={(e) => setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r))} /> {ROLE_LABEL[r]}
                </label>
              ))}
            </div>
            {SCOPED.filter((r) => roles.includes(r)).map((r) => (
              <div key={r} className="space-y-1 rounded border border-slate-200 p-2">
                <div className="text-sm font-medium">Phạm vi – {ROLE_LABEL[r]}</div>
                <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={scopes[r].all} onChange={(e) => setScopes({ ...scopes, [r]: { ...scopes[r], all: e.target.checked } })} /> Toàn bộ phòng ban công ty</label>
                {!scopes[r].all && (
                  <div className="grid max-h-40 grid-cols-1 gap-0.5 overflow-auto text-xs sm:grid-cols-2">
                    {depts.map((d) => (
                      <label key={d.id} className="flex items-center gap-1">
                        <input type="checkbox" checked={scopes[r].ids.includes(d.id)} onChange={(e) => setScopes({ ...scopes, [r]: { ...scopes[r], ids: e.target.checked ? [...scopes[r].ids, d.id] : scopes[r].ids.filter((x) => x !== d.id) } })} /> {d.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <p className="text-xs text-slate-500">Quyền chấm/duyệt/chốt cụ thể được xác định theo tuyến của từng đợt xét. Thay đổi vai trò buộc người dùng đăng nhập lại.</p>
            <div className="flex justify-end gap-2"><button className="btn" onClick={() => setEdit(false)}>Hủy</button><button className="btn btn-primary" onClick={saveRoles}>Lưu</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
