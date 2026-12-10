"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";
import { ROLE_LABEL, fmtDateTime } from "@/lib/labels";
import { CredentialModal, type Cred } from "./credential";

type Role = keyof typeof ROLE_LABEL;
type U = { id: string; loginId: string; fullName: string; active: boolean; roles: Role[]; scopes: { role: Role; allDepartments: boolean; departmentId: string | null }[]; status: string; evaluator?: boolean; titleText?: string | null; rankText?: string | null };
const SCOPED: Role[] = ["FUNCTIONAL_BOARD", "REPORT_VIEWER"];
/** Mô tả từng vai trò — nhóm theo việc người đó làm */
const ROLE_GROUPS: { title: string; items: { r: Role; name: string; desc: string }[] }[] = [
  { title: "Tham gia chấm – duyệt", items: [
    { r: "MANAGER", name: "Cán bộ quản lý / Ban chỉ huy", desc: "Duyệt hồ sơ CBNV cấp dưới khi được gán trong tuyến duyệt của đợt (TP, PP, CHT…)." },
    { r: "FINALIZER", name: "Người chốt kết quả", desc: "Chốt kết quả cuối cùng khi được gán là người chốt trong tuyến (GĐ khối, BĐH…)." },
    { r: "FUNCTIONAL_BOARD", name: "Ban điều hành chức năng", desc: "Chấm phiếu đánh giá phòng ban và xem kết quả các phòng ban phụ trách — chọn phạm vi bên dưới." },
  ] },
  { title: "Chỉ xem kết quả", items: [
    { r: "REPORT_VIEWER", name: "Xem báo cáo", desc: "Xem điểm, xếp loại của phạm vi được chọn. Chọn “Toàn công ty” = xem tất cả." },
    { r: "BOARD", name: "Hội đồng Quản trị", desc: "Xem toàn bộ kết quả công ty, không tham gia chấm." },
  ] },
];
type Dept = { id: string; name: string; block: string };

export default function AccountActions({ user, depts }: { user: U; depts: Dept[] }) {
  const router = useRouter();
  const [cred, setCred] = useState<Cred | null>(null);
  const [hist, setHist] = useState<{ at: string; label: string; ok: boolean; ip: string | null }[] | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [edit, setEdit] = useState(false);
  const [roles, setRoles] = useState<Role[]>(user.roles);
  const [reason, setReason] = useState("");
  const [find, setFind] = useState<Record<string, string>>({});
  const [scopes, setScopes] = useState<Record<string, { all: boolean; ids: string[] }>>(() => {
    const m: Record<string, { all: boolean; ids: string[] }> = {};
    for (const r of SCOPED) {
      const s = user.scopes.filter((x) => x.role === r);
      m[r] = { all: s.some((x) => x.allDepartments), ids: s.map((x) => x.departmentId).filter(Boolean) as string[] };
    }
    return m;
  });

  async function issue() {
    const reason = window.prompt("Lý do cấp mã tạm (VD: quên mật khẩu):");
    if (reason === null) return;
    try {
      setCred(await api(`/api/admin/accounts/${user.id}/temp`, { body: { reason } }));
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }
  async function history() {
    try { setHist(await api(`/api/admin/accounts/${user.id}/logins`)); } catch (e) { setErr(e as Error); }
  }
  async function toggle() {
    const reason = window.prompt(user.active ? "Lý do khóa tài khoản:" : "Lý do mở khóa:");
    if (!reason?.trim()) return;
    try { await api(`/api/admin/accounts/${user.id}/active`, { body: { active: !user.active, reason } }); router.refresh(); } catch (e) { setErr(e as Error); }
  }
  async function evaluator() {
    if (user.evaluator) {
      if (!window.confirm(`Tắt quyền đăng nhập của ${user.fullName}? (thu hồi phiên, gỡ khỏi đại diện đơn vị — vẫn được đánh giá như CBNV)`)) return;
      try { await api(`/api/admin/accounts/${user.id}/evaluator`, { body: { evaluator: false } }); router.refresh(); } catch (e) { setErr(e as Error); }
      return;
    }
    const titleText = window.prompt(`Cho ${user.fullName} làm TÀI KHOẢN ĐÁNH GIÁ (được đăng nhập).\n\nChức danh hiển thị (tự nhập, bỏ trống = theo danh mục):`, user.titleText ?? "");
    if (titleText === null) return;
    const rankText = window.prompt("Cấp bậc hiển thị (tự nhập, bỏ trống = theo danh mục):", user.rankText ?? "");
    if (rankText === null) return;
    try { await api(`/api/admin/accounts/${user.id}/evaluator`, { body: { evaluator: true, titleText, rankText } }); router.refresh(); } catch (e) { setErr(e as Error); }
  }
  async function remove() {
    const reason = window.prompt(`XOÁ SẠCH tài khoản ${user.fullName} (${user.loginId})?\n\nXoá tài khoản cùng hồ sơ, điểm, minh chứng, phiếu KPI, bình chọn của người này. Ở hồ sơ người khác mà người này từng duyệt/chốt sẽ hiện “Tài khoản đã xoá”.\nChỉ giữ: Nhật ký + bản sao trong kho GitHub riêng. Không khôi phục trên hệ thống.\n\nLý do xoá:`);
    if (!reason?.trim()) return;
    try {
      const r = await api<{ done: number; skipped: { why: string }[] }>("/api/admin/accounts/bulk", { body: { action: "delete", ids: [user.id], reason } });
      if (r.done) router.refresh(); else window.alert(`Không xoá được: ${r.skipped[0]?.why ?? "không rõ lý do"}`);
    } catch (e) { setErr(e as Error); }
  }
  async function saveRoles() {
    if (!reason.trim()) { setErr(new Error("Nhập lý do thay đổi (ghi nhật ký)")); return; }
    const empty = SCOPED.find((r) => roles.includes(r) && !scopes[r].all && scopes[r].ids.length === 0);
    if (empty) { setErr(new Error(`Chọn phạm vi cho vai trò “${ROLE_LABEL[empty]}” (toàn công ty hoặc ít nhất 1 phòng ban)`)); return; }
    setErr(null);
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
      <button className={`btn btn-sm ${user.evaluator ? "" : "btn-primary"}`} onClick={evaluator} title="Chỉ tài khoản đánh giá được đăng nhập">{user.evaluator ? "Tắt đăng nhập" : "Cho đăng nhập"}</button>
      {user.evaluator && <button className="btn btn-sm" onClick={issue}>Cấp mã tạm (quên MK)</button>}
      <button className="btn btn-sm" onClick={history}>Lịch sử</button>
      <button className="btn btn-sm" onClick={toggle}>{user.active ? "Khóa" : "Mở khóa"}</button>
      <button className="btn btn-sm" onClick={() => setEdit(true)}>Vai trò</button>
      <button className="btn btn-sm border-red-200 text-red-700 hover:bg-red-50" onClick={remove} title="Xoá sạch tài khoản (lưu nhật ký + kho GitHub)">Xoá</button>
      {err && <div className="w-full"><ErrorBox error={err} /></div>}
      {cred && <CredentialModal cred={cred} onClose={() => setCred(null)} />}
      {hist && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setHist(null)}>
          <div className="card w-full max-w-md space-y-2" onClick={(e) => e.stopPropagation()}>
            <h3>Lịch sử đăng nhập – {user.fullName}</h3>
            <div className="text-xs text-slate-500">ID: {user.loginId} · 30 sự kiện gần nhất</div>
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
              <div className="text-xs text-slate-500">ID: {user.loginId} · Ai cũng mặc định là <b>CBNV</b> (tự đánh giá hồ sơ của mình). Chọn thêm vai trò nếu người này duyệt, chốt hoặc xem kết quả.</div>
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
                      {on && SCOPED.includes(r) && <ScopePicker depts={depts} value={scopes[r]} q={find[r] ?? ""} onQ={(v) => setFind({ ...find, [r]: v })} onChange={(v) => setScopes({ ...scopes, [r]: v })} />}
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

/** Chọn phạm vi phòng ban: toàn công ty hoặc từng phòng ban, nhóm theo khối, có tìm kiếm và chọn cả khối */
function ScopePicker({ depts, value, q, onQ, onChange }: { depts: Dept[]; value: { all: boolean; ids: string[] }; q: string; onQ: (v: string) => void; onChange: (v: { all: boolean; ids: string[] }) => void }) {
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
  const hit = depts.filter((d) => !q.trim() || norm(`${d.name} ${d.block}`).includes(norm(q)));
  const blocks = [...new Set(hit.map((d) => d.block))];
  const set = new Set(value.ids);
  const toggle = (ids: string[], on: boolean) => onChange({ all: false, ids: on ? [...new Set([...value.ids, ...ids])] : value.ids.filter((x) => !ids.includes(x)) });
  return (
    <div className="mt-2 space-y-2 pl-6">
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="flex items-center gap-1.5"><input type="radio" checked={value.all} onChange={() => onChange({ ...value, all: true })} /> Toàn công ty</label>
        <label className="flex items-center gap-1.5"><input type="radio" checked={!value.all} onChange={() => onChange({ ...value, all: false })} /> Chọn phòng ban <span className="text-xs text-slate-500">({value.ids.length} đã chọn)</span></label>
      </div>
      {!value.all && (
        <div className="rounded-lg border border-[var(--shell-line)]">
          <input className="input !rounded-b-none !border-0 !border-b" placeholder="Tìm phòng ban, khối…" value={q} onChange={(e) => onQ(e.target.value)} />
          <div className="max-h-56 overflow-auto p-2">
            {blocks.length === 0 && <p className="muted p-2 text-xs">Không có phòng ban phù hợp.</p>}
            {blocks.map((b) => {
              const list = hit.filter((d) => d.block === b);
              const all = list.every((d) => set.has(d.id));
              return (
                <div key={b} className="mb-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <input type="checkbox" checked={all} onChange={(e) => toggle(list.map((d) => d.id), e.target.checked)} /> {b} <span className="font-normal normal-case">· {list.length}</span>
                  </label>
                  <div className="mt-1 grid grid-cols-1 gap-x-4 gap-y-0.5 pl-5 text-sm sm:grid-cols-2">
                    {list.map((d) => (
                      <label key={d.id} className="flex items-center gap-1.5"><input type="checkbox" checked={set.has(d.id)} onChange={(e) => toggle([d.id], e.target.checked)} /> {d.name}</label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
