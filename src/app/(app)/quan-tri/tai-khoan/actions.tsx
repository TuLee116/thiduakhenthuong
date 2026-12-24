"use client";
import { uiConfirm, uiPrompt, uiAlert } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";
import { ROLE_LABEL, fmtDateTime } from "@/lib/labels";
import { CredentialModal, type Cred } from "./credential";

type Role = keyof typeof ROLE_LABEL;
type U = { id: string; loginId: string; email?: string | null; fullName: string; active: boolean; roles: Role[]; status: string; evaluator?: boolean; titleText?: string | null; rankText?: string | null; repUnits?: string[] };
export type Unit = { key: string; name: string; kind: "SITE" | "BLOCK" };
/** Mô tả từng vai trò — nhóm theo việc người đó làm */
const ROLE_GROUPS: { title: string; items: { r: Role; name: string; desc: string }[] }[] = [
  { title: "Tham gia chấm – duyệt", items: [
    { r: "MANAGER", name: "Cấp 1 – Đại diện chấm (BCH cụm / Lãnh đạo phòng ban)", desc: "Chấm cá nhân theo bảng phân công (chỉ thấy CBNV được giao). Chọn cụm / phòng ban bên dưới nếu còn lập phiếu tập thể của đơn vị; bỏ trống = chỉ chấm người được phân công (vd TGĐ chấm vài người, không gắn khu vực)." },
    { r: "INSPECTOR", name: "Cấp 2 – Ban Kiểm soát", desc: "Nhận sẵn kết quả cấp 1, giữ nguyên hoặc điều chỉnh (ghi căn cứ); xem toàn bộ kết quả, Tổng quan, Báo cáo." },
    { r: "FINALIZER", name: "Cấp 3 – Ban Lãnh đạo", desc: "Xác nhận & chốt — kết quả bằng cấp 2 (không sửa số liệu), trả lại BKS nếu cần." },
  ] },
  { title: "Chỉ xem kết quả", items: [
    { r: "REPORT_VIEWER", name: "Xem báo cáo", desc: "Xem Tổng quan & Báo cáo tổng thể (xếp hạng, kết quả) — không tham gia chấm." },
    { r: "BOARD", name: "Hội đồng Quản trị", desc: "Xem Tổng quan & Báo cáo tổng thể; gán Ban Lãnh đạo (Cấp 3). Không tham gia chấm." },
  ] },
];

export default function AccountActions({ user, units = [], lead }: { user: U; units?: Unit[]; lead?: React.ReactNode }) {
  const [repUnits, setRepUnits] = useState<string[]>(user.repUnits ?? []);
  const router = useRouter();
  const [cred, setCred] = useState<Cred | null>(null);
  const [hist, setHist] = useState<{ at: string; label: string; ok: boolean; ip: string | null }[] | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [edit, setEdit] = useState(false);
  const [roles, setRoles] = useState<Role[]>(user.roles);
  const [reason, setReason] = useState("");

  async function issue() {
    const reason = await uiPrompt("Lý do cấp mã tạm (VD: quên mật khẩu):");
    if (reason === null) return;
    try {
      setCred(await api(`/api/admin/accounts/${user.id}/temp`, { body: { reason } }));
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }
  /** Reset mật khẩu: đăng nhập lại như lần đầu (chỉ nhập ID, tự đặt mật khẩu) */
  async function reset() {
    const reason = await uiPrompt(`Reset mật khẩu của ${user.fullName}?\n\nMật khẩu cũ bị xoá, mọi phiên đăng nhập bị thu hồi. Lần tới người này đăng nhập như lần đầu: nhập ID ${user.loginId}, để trống mật khẩu, rồi tự đặt mật khẩu mới.\n\nLý do (VD: quên mật khẩu):`);
    if (!reason?.trim()) return;
    try {
      await api(`/api/admin/accounts/${user.id}/reset`, { body: { reason } });
      await uiAlert(`Đã reset mật khẩu. Báo ${user.fullName}: vào trang đăng nhập, nhập ID “${user.loginId}”, để trống mật khẩu, bấm Đăng nhập rồi đặt mật khẩu mới.`);
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }
  async function history() {
    try { setHist(await api(`/api/admin/accounts/${user.id}/logins`)); } catch (e) { setErr(e as Error); }
  }
  async function toggle() {
    const reason = await uiPrompt(user.active ? "Lý do khóa tài khoản:" : "Lý do mở khóa:");
    if (!reason?.trim()) return;
    try { await api(`/api/admin/accounts/${user.id}/active`, { body: { active: !user.active, reason } }); router.refresh(); } catch (e) { setErr(e as Error); }
  }
  async function evaluator() {
    if (user.evaluator) {
      if (!await uiConfirm(`Bỏ ${user.fullName} khỏi danh sách người đánh giá? (gỡ khỏi đại diện đơn vị — vẫn đăng nhập và được đánh giá như CBNV)`)) return;
      try { await api(`/api/admin/accounts/${user.id}/evaluator`, { body: { evaluator: false } }); router.refresh(); } catch (e) { setErr(e as Error); }
      return;
    }
    const titleText = await uiPrompt(`Cho ${user.fullName} làm NGƯỜI ĐÁNH GIÁ (chọn được để chấm CBNV).\n\nChức danh hiển thị (tự nhập, bỏ trống = theo danh mục):`, user.titleText ?? "");
    if (titleText === null) return;
    const rankText = await uiPrompt("Cấp bậc hiển thị (tự nhập, bỏ trống = theo danh mục):", user.rankText ?? "");
    if (rankText === null) return;
    try { await api(`/api/admin/accounts/${user.id}/evaluator`, { body: { evaluator: true, titleText, rankText } }); router.refresh(); } catch (e) { setErr(e as Error); }
  }
  async function remove() {
    const reason = await uiPrompt(`XOÁ SẠCH tài khoản ${user.fullName} (${user.email ?? "chưa có email"})?\n\nXoá tài khoản cùng hồ sơ, điểm, minh chứng, phiếu KPI, bình chọn của người này. Ở hồ sơ người khác mà người này từng duyệt/chốt sẽ hiện “Tài khoản đã xoá”.\nChỉ giữ: Nhật ký + bản sao trong kho GitHub riêng. Không khôi phục trên hệ thống.\n\nLý do xoá:`);
    if (!reason?.trim()) return;
    try {
      const r = await api<{ done: number; skipped: { why: string }[] }>("/api/admin/accounts/bulk", { body: { action: "delete", ids: [user.id], reason } });
      if (r.done) router.refresh(); else await uiAlert(`Không xoá được: ${r.skipped[0]?.why ?? "không rõ lý do"}`);
    } catch (e) { setErr(e as Error); }
  }
  async function saveRoles() {
    if (!reason.trim()) { setErr(new Error("Nhập lý do thay đổi (ghi nhật ký)")); return; }
    setErr(null);
    try {
      await api(`/api/admin/accounts/${user.id}/roles`, {
        body: { roles, reason, repUnits: roles.includes("MANAGER") ? repUnits : [] },
      });
      setEdit(false);
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }

  return (
    <div className="acc-act">
      {lead}
      <button className="btn btn-sm" onClick={() => setEdit(true)}>Vai trò</button>
      <button className={`btn btn-sm ${user.evaluator ? "" : "btn-primary"}`} onClick={evaluator} title={user.evaluator ? "Bỏ khỏi danh sách người đánh giá (vẫn đăng nhập được)" : "Cho làm người đánh giá (chọn được để chấm CBNV)"}>{user.evaluator ? "Bỏ người chấm" : "Làm người chấm"}</button>
      <details className="acc-more">
        <summary className="btn btn-sm" title="Thao tác khác">⋯</summary>
        <div className="acc-menu" onClick={(e) => (e.currentTarget.parentElement as HTMLDetailsElement).removeAttribute("open")}>
          {user.roles.includes("ADMIN")
            ? <button onClick={issue} title="Tài khoản quản trị không đăng nhập lần đầu bằng ID">Cấp mã tạm (quản trị)</button>
            : <button onClick={reset}>Reset mật khẩu</button>}
          <button onClick={history}>Lịch sử đăng nhập</button>
          <button onClick={toggle}>{user.active ? "Khóa tài khoản" : "Mở khóa"}</button>
          <button className="text-red-700" onClick={remove}>Xoá tài khoản</button>
        </div>
      </details>
      {err && <div className="w-full"><ErrorBox error={err} /></div>}
      {cred && <CredentialModal cred={cred} onClose={() => setCred(null)} />}
      {hist && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setHist(null)}>
          <div className="card w-full max-w-md space-y-2" onClick={(e) => e.stopPropagation()}>
            <h3>Lịch sử đăng nhập – {user.fullName}</h3>
            <div className="text-xs text-slate-500">{user.email ?? "Chưa có email"} · 30 sự kiện gần nhất</div>
            {hist.length === 0 ? <p className="muted">Chưa có lịch sử.</p> : (
              <div className="max-h-80 overflow-auto">
                <table className="tbl">
                  <thead><tr><th>Thời gian</th><th>Sự kiện</th><th>IP</th></tr></thead>
                  <tbody>{hist.map((h, k) => (
                    <tr key={k}><td className="whitespace-nowrap text-xs">{fmtDateTime(h.at)}</td><td className={`text-xs ${h.ok ? "" : "text-red-700"}`}>{h.label}</td><td className="font-mono text-xs">{h.ip ?? "—"}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            <button className="btn w-full" onClick={() => setHist(null)}>Đóng</button>
          </div>
        </div>
      )}
      {edit && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setEdit(false)}>
          <div className="card max-h-[92vh] w-full max-w-2xl space-y-4 overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="!mb-0.5">Vai trò – {user.fullName}</h3>
              <div className="text-xs text-slate-500">{user.email ?? "Chưa có email"} · Không chọn vai trò = <b>CBNV</b> (được đánh giá; đăng nhập chỉ thấy phần được giao, vd Bình chọn). Chọn vai trò → thành tài khoản đánh giá (người chấm).</div>
            </div>
            {ROLE_GROUPS.map((g) => (
              <div key={g.title} className="space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</div>
                {g.items.map(({ r, name, desc }) => {
                  const on = roles.includes(r);
                  return (
                    <div key={r} className={`role-opt ${on ? "role-opt--on" : ""}`}>
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input type="checkbox" className="mt-1" checked={on} onChange={(e) => setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r))} />
                        <span><span className="block text-sm font-semibold">{name}</span><span className="block text-xs text-slate-500">{desc}</span></span>
                      </label>
                      {on && r === "MANAGER" && <UnitPicker units={units} value={repUnits} onChange={setRepUnits} />}
                    </div>
                  );
                })}
              </div>
            ))}
            <div>
              <label className="label">Lý do thay đổi <span className="text-red-600">*</span></label>
              <input className="input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="vd: Bổ nhiệm Trưởng phòng Kỹ thuật từ 01/12/2026" />
              <p className="mt-1 text-xs text-slate-500">Ghi vào nhật ký. Quyền chấm/duyệt/chốt cụ thể theo tuyến của từng đợt xét; người dùng phải đăng nhập lại sau khi đổi.</p>
            </div>
            {err && <ErrorBox error={err} />}
            <div className="flex justify-end gap-2"><button className="btn" onClick={() => setEdit(false)}>Hủy</button><button className="btn btn-primary" onClick={saveRoles}>Lưu vai trò</button></div>
          </div>
        </div>
      )}
    </div>
  );
}


/** Cấp 1: chọn cụm công trình / Khối-Ban phụ trách */
function UnitPicker({ units, value, onChange }: { units: Unit[]; value: string[]; onChange: (v: string[]) => void }) {
  const group = (k: "SITE" | "BLOCK", title: string) => (
    <div>
      <div className="mb-1 text-xs font-semibold text-slate-500">{title}</div>
      <div className="grid gap-1 sm:grid-cols-2">
        {units.filter((u) => u.kind === k).map((u) => (
          <label key={u.key} className="flex items-start gap-1.5 text-sm">
            <input type="checkbox" className="mt-1" checked={value.includes(u.key)} onChange={(e) => onChange(e.target.checked ? [...value, u.key] : value.filter((x) => x !== u.key))} />
            <span>{u.name}</span>
          </label>
        ))}
        {!units.some((u) => u.kind === k) && <span className="text-xs text-slate-400">Chưa có — thêm ở Tổ chức</span>}
      </div>
    </div>
  );
  return (
    <div className="mt-2 max-h-64 space-y-2 overflow-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
      {group("SITE", "Công trình – cụm phụ trách")}
      {group("BLOCK", "Văn phòng – phòng ban (Khối/Ban) phụ trách")}
    </div>
  );
}
