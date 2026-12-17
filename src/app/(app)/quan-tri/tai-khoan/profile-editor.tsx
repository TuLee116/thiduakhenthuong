"use client";
/** Sửa thông tin tài khoản: họ tên, email (ID đăng nhập), chức vụ, cấp bậc, phòng ban, người đánh giá (tick chọn), ghi chú */
import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";

type Opt = { id: string; label: string; group?: string };
type Opts = { domain: string; positions: Opt[]; grades: Opt[]; depts: Opt[]; evaluators: Opt[] };
const Ctx = createContext<Opts>({ domain: "", positions: [], grades: [], depts: [], evaluators: [] });

/** Danh mục dùng chung cho mọi dòng (gửi 1 lần) */
export function ProfileOptions({ value, children }: { value: Opts; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

type U = { id: string; fullName: string; email: string | null; positionId: string; gradeId: string; departmentId: string; note: string | null; evaluatorIds: string[] };

export function ProfileEditor({ user }: { user: U }) {
  const o = useContext(Ctx);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(user);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Error | null>(null);
  const set = (p: Partial<U>) => setF({ ...f, ...p });
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await api(`/api/admin/accounts/${user.id}/profile`, { method: "PUT", body: { fullName: f.fullName, email: f.email?.trim() || null, evaluatorIds: f.evaluatorIds, positionId: f.positionId, gradeId: f.gradeId, departmentId: f.departmentId, note: f.note || null } });
      setOpen(false); router.refresh();
    } catch (e) { setErr(e as Error); } finally { setBusy(false); }
  };
  const sel = (label: string, key: "positionId" | "gradeId" | "departmentId", opts: Opt[]) => {
    const groups = [...new Set(opts.map((x) => x.group ?? ""))];
    return (
      <label className="block"><span className="label">{label}</span>
        <select className="input" value={f[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<U>)}>
          {groups.map((g) => g ? <optgroup key={g} label={g}>{opts.filter((x) => x.group === g).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>
            : opts.filter((x) => !x.group).map((x) => <option key={x.id} value={x.id}>{x.label}</option>))}
        </select>
      </label>
    );
  };
  return (
    <>
      <button className="btn btn-sm" onClick={() => { setF(user); setErr(null); setOpen(true); }}>Sửa</button>
      {open && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="card max-h-[92vh] w-full max-w-xl space-y-3 overflow-auto text-left" onClick={(e) => e.stopPropagation()}>
            <h3 className="!mb-0">Sửa thông tin – {user.fullName}</h3>
            <label className="block"><span className="label">Họ và tên</span><input className="input" value={f.fullName} maxLength={120} onChange={(e) => set({ fullName: e.target.value })} /></label>
            <label className="block"><span className="label">Email (ID đăng nhập)</span>
              <input className="input" value={f.email ?? ""} maxLength={200} placeholder={`ten@${o.domain}`} onChange={(e) => set({ email: e.target.value })} />
              <span className="mt-1 block text-xs text-slate-500">Chỉ nhập phần trước @ → tự thêm @{o.domain}. Để trống = chưa có email.</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {sel("Chức vụ", "positionId", o.positions)}
              {sel("Cấp bậc", "gradeId", o.grades)}
            </div>
            {sel("Phòng ban", "departmentId", o.depts)}
            <EvaluatorPicker opts={o.evaluators.filter((x) => x.id !== user.id)} value={f.evaluatorIds} onChange={(v) => set({ evaluatorIds: v })} />
            <label className="block"><span className="label">Ghi chú</span><input className="input" value={f.note ?? ""} maxLength={1000} onChange={(e) => set({ note: e.target.value })} /></label>
            <p className="text-xs text-slate-500">Nơi làm việc / công trình kiêm nhiệm sửa ở cột Phòng ban (“Công trình / kiêm nhiệm”); vai trò ở nút Vai trò. Mọi thay đổi ghi nhật ký.</p>
            {err && <ErrorBox error={err} />}
            <div className="flex justify-end gap-2"><button className="btn" onClick={() => setOpen(false)}>Hủy</button><button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button></div>
          </div>
        </div>
      )}
    </>
  );
}

/** Người đánh giá Cấp 1: tick chọn 1–3 người (kiêm nhiệm), tìm theo tên; thứ tự tick = thứ tự người chấm */
function EvaluatorPicker({ opts, value, onChange }: { opts: Opt[]; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
  const shown = opts.filter((x) => !q || norm(`${x.label} ${x.group ?? ""}`).includes(norm(q)));
  const name = (id: string) => opts.find((x) => x.id === id)?.label ?? "—";
  return (
    <div className="block">
      <span className="label">Người đánh giá (Cấp 1) — tick chọn, tối đa 3 người (kiêm nhiệm)</span>
      <div className="mb-1.5 flex flex-wrap gap-1">
        {value.length ? value.map((id, i) => <span key={id} className="badge bg-indigo-50 text-indigo-800">{i + 1}. {name(id)} <button type="button" className="ml-1 font-bold" aria-label={`Bỏ ${name(id)}`} onClick={() => onChange(value.filter((x) => x !== id))}>×</button></span>)
          : <span className="text-xs text-slate-500">Chưa có người đánh giá — người này chưa được chấm cá nhân.</span>}
      </div>
      <input className="input !py-1.5 text-sm" value={q} placeholder="Tìm người đánh giá theo tên, chức vụ, phòng ban…" onChange={(e) => setQ(e.target.value)} />
      <div className="mt-1 max-h-44 overflow-auto rounded-lg border border-[var(--shell-line)] p-1">
        {shown.map((x) => {
          const on = value.includes(x.id);
          const full = !on && value.length >= 3;
          return (
            <label key={x.id} className={`flex items-center gap-2 rounded px-2 py-1 text-sm ${full ? "opacity-50" : "cursor-pointer hover:bg-slate-50"}`}>
              <input type="checkbox" checked={on} disabled={full} onChange={() => onChange(on ? value.filter((v) => v !== x.id) : [...value, x.id])} />
              <span className="font-medium">{x.label}</span><span className="truncate text-xs text-slate-500">{x.group}</span>
            </label>
          );
        })}
        {!shown.length && <div className="px-2 py-1 text-xs text-slate-500">Không tìm thấy tài khoản đánh giá phù hợp.</div>}
      </div>
    </div>
  );
}
