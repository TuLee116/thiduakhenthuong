"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { CredentialModal, type Cred } from "./credential";

type Opt = { id: string; label: string; group?: string; parent?: string; roles?: string[] };
const ROLES = [
  ["MANAGER", "Cấp 1 – Đại diện chấm"],
  ["INSPECTOR", "Cấp 2 – Ban Kiểm soát"],
  ["FINALIZER", "Cấp 3 – Ban Lãnh đạo"],
  ["REPORT_VIEWER", "Xem báo cáo"],
  ["BOARD", "HĐQT"],
] as const;

const empty = { fullName: "", email: "", positionId: "", gradeId: "", departmentId: "", locationId: "", siteId: "", projectIds: [] as string[], evaluator: true, titleText: "", rankText: "", roles: [] as string[], note: "" };

function Select({ value, onChange, opts, placeholder }: { value: string; onChange: (v: string) => void; opts: Opt[]; placeholder: string }) {
  const groups = [...new Set(opts.map((o) => o.group ?? ""))];
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {groups.map((g) => g
        ? <optgroup key={g} label={g}>{opts.filter((o) => o.group === g).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>
        : opts.filter((o) => !o.group).map((o) => <option key={o.id} value={o.id}>{o.label}</option>))}
    </select>
  );
}

export default function NewAccount(props: { domain: string; positions: Opt[]; grades: Opt[]; depts: Opt[]; locs: Opt[]; sites: Opt[]; projects: Opt[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [cred, setCred] = useState<Cred | null>(null);
  const set = (p: Partial<typeof f>) => setF((s) => ({ ...s, ...p }));
  const sites = props.sites.filter((s) => s.parent === f.locationId);
  const projects = props.projects.filter((x) => x.parent === f.siteId);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await api<Cred>("/api/admin/accounts", {
        body: { ...f, locationId: f.locationId || null, siteId: f.siteId || null, projectIds: f.projectIds, titleText: f.titleText || null, rankText: f.rankText || null, note: f.note || null },
      });
      setOpen(false); setF(empty); setCred(r); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <>
      <button className="btn btn-primary" onClick={() => setOpen(true)}>+ Thêm tài khoản</button>
      {cred && <CredentialModal cred={cred} onClose={() => setCred(null)} />}
      {open && (
        <div className="fixed inset-0 z-30 flex items-start justify-center overflow-auto bg-black/40 p-4">
          <form onSubmit={save} className="card my-8 w-full max-w-lg space-y-3">
            <h2>Thêm tài khoản</h2>
            <ErrorBox error={err} />
            <label className="block"><span className="label">Họ và tên *</span><input className="input" value={f.fullName} onChange={(e) => set({ fullName: e.target.value })} required /></label>
            <label className="block"><span className="label">ID đăng nhập (email) *</span>
              <span className="flex items-stretch">
                <input className="input rounded-r-none" inputMode="email" autoCapitalize="none" placeholder="vd: nguyenvana" value={f.email} onChange={(e) => set({ email: e.target.value })} required />
                {!f.email.includes("@") && <span className="flex items-center whitespace-nowrap rounded-r-md border border-l-0 border-slate-300 bg-slate-50 px-2 text-sm text-slate-500">@{props.domain}</span>}
              </span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="label">Chức vụ *</span><Select value={f.positionId} onChange={(v) => { const p = props.positions.find((x) => x.id === v); set({ positionId: v, gradeId: p?.parent ?? f.gradeId, roles: [...new Set([...f.roles, ...((p?.roles ?? []) as typeof f.roles)])] }); }} opts={props.positions} placeholder="— Chọn —" /></label>
              <label className="block"><span className="label">Cấp bậc *</span><Select value={f.gradeId} onChange={(v) => set({ gradeId: v })} opts={props.grades} placeholder="— Chọn —" /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.evaluator} onChange={(e) => set({ evaluator: e.target.checked })} /> <b>Tài khoản đánh giá</b> (được đăng nhập: đại diện cụm/phòng ban, BKS, lãnh đạo, HĐQT) — bỏ tích = CBNV chỉ có trong danh sách</label>
            {f.evaluator && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="label">Chức danh hiển thị (tự nhập)</span><input className="input" maxLength={120} placeholder="vd: Đại diện Cụm Bà Nà" value={f.titleText} onChange={(e) => set({ titleText: e.target.value })} /></label>
                <label className="block"><span className="label">Cấp bậc hiển thị (tự nhập)</span><input className="input" maxLength={60} placeholder="vd: 2B" value={f.rankText} onChange={(e) => set({ rankText: e.target.value })} /></label>
              </div>
            )}
            <label className="block"><span className="label">Phòng ban *</span><Select value={f.departmentId} onChange={(v) => set({ departmentId: v })} opts={props.depts} placeholder="— Chọn —" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="label">Nơi làm việc</span><Select value={f.locationId} onChange={(v) => set({ locationId: v, siteId: "", projectIds: [] })} opts={props.locs} placeholder="Văn phòng (mặc định)" /></label>
              <label className="block"><span className="label">Cụm công trình</span>
                <select className="input" value={f.siteId} disabled={!sites.length} onChange={(e) => set({ siteId: e.target.value, projectIds: [] })}>
                  <option value="">{sites.length ? "— Không —" : "—"}</option>
                  {sites.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </label>
              {projects.length > 0 && (
                <div className="sm:col-span-2">
                  <span className="label">Công trình <span className="font-normal text-slate-500">— chọn 1; chọn nhiều = kiêm nhiệm; bỏ trống = cả cụm. Kiêm nhiệm khác cụm / trọng số %: sửa sau ở nút “Công trình / kiêm nhiệm” trong danh sách</span></span>
                  <div className="grid max-h-48 gap-1 overflow-auto rounded-md border border-slate-200 p-2 text-sm sm:grid-cols-2 dark:border-slate-700">
                    {projects.map((x) => (
                      <label key={x.id} className="flex items-start gap-1.5">
                        <input type="checkbox" className="mt-1" checked={f.projectIds.includes(x.id)} onChange={(e) => set({ projectIds: e.target.checked ? [...f.projectIds, x.id] : f.projectIds.filter((y) => y !== x.id) })} />
                        <span>{x.label}</span>
                      </label>
                    ))}
                  </div>
                  {f.projectIds.length > 1 && <p className="mt-1 text-xs text-amber-700">Kiêm nhiệm {f.projectIds.length} công trình — trọng số chia đều cho tới khi nhập %.</p>}
                </div>
              )}
            </div>
            <div>
              <span className="label">Vai trò (bỏ trống = CBNV)</span>
              <div className="flex flex-wrap gap-3 text-sm">
                {ROLES.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-1">
                    <input type="checkbox" checked={f.roles.includes(k)} onChange={(e) => set({ roles: e.target.checked ? [...f.roles, k] : f.roles.filter((x) => x !== k) })} />{l}
                  </label>
                ))}
              </div>
            </div>
            <label className="block"><span className="label">Ghi chú</span><textarea className="input min-h-16" maxLength={1000} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => { setOpen(false); setErr(null); }}>Hủy</button>
              <button className="btn btn-primary" disabled={busy || !f.positionId || !f.gradeId || !f.departmentId}>{busy ? "Đang tạo…" : "Tạo và cấp mật khẩu tạm"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
