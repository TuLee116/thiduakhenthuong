"use client";
import { uiPrompt } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox, UserPicker } from "@/components/client";

type Row = { id: string; fullName: string; loginId: string; email?: string | null; active: boolean; isOwner: boolean; position: string; department: string; modules: string[] };
type Mod = { key: string; label: string };

function RowEditor({ r, modules }: { r: Row; modules: Mod[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<string[]>(r.modules);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [ok, setOk] = useState(false);
  const dirty = JSON.stringify([...sel].sort()) !== JSON.stringify([...r.modules].sort());
  async function save(modules: string[]) {
    const reason = await uiPrompt(modules.length ? "Lý do cấp/điều chỉnh quyền (ghi nhật ký):" : "Lý do thu hồi toàn bộ quyền quản trị:");
    if (reason === null) return;
    setBusy(true); setErr(null); setOk(false);
    try { await api("/api/admin/permissions", { method: "PUT", body: { userId: r.id, modules, reason } }); setSel(modules); setOk(true); router.refresh(); }
    catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  return (
    <tr className={r.active ? "" : "opacity-60"}>
      <td>
        <div className="font-semibold">{r.fullName}{r.isOwner && <span className="badge ml-1 bg-navy-800 text-white">Chủ hệ thống</span>}</div>
        <div className="text-xs text-slate-500">{r.email ? `${r.email} · ` : ""}{r.position} · {r.department}</div>
      </td>
      <td>
        {r.isOwner ? <span className="text-sm text-slate-500">Toàn quyền</span> : (
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {modules.map((m) => (
              <label key={m.key} className="flex items-center gap-1 text-sm">
                <input type="checkbox" checked={sel.includes(m.key)} onChange={(e) => setSel(e.target.checked ? [...sel, m.key] : sel.filter((x) => x !== m.key))} />{m.label}
              </label>
            ))}
          </div>
        )}
        <ErrorBox error={err} />
      </td>
      <td className="whitespace-nowrap">
        {!r.isOwner && (
          <div className="flex flex-col gap-1">
            <button className="btn btn-sm btn-primary" disabled={busy || !dirty} onClick={() => save(sel)}>{busy ? "Đang lưu…" : "Lưu"}</button>
            <button className="btn btn-sm" disabled={busy || !sel.length} onClick={() => setSel(modules.map((m) => m.key))}>Chọn tất cả</button>
            {r.modules.length > 0 && <button className="btn btn-sm border-red-200 text-red-700" disabled={busy} onClick={() => save([])}>Thu hồi</button>}
            {ok && <span className="text-xs text-emerald-700">Đã lưu</span>}
          </div>
        )}
      </td>
    </tr>
  );
}

export default function GrantEditor({ rows, modules }: { rows: Row[]; modules: Mod[] }) {
  const [added, setAdded] = useState<Row[]>([]);
  const [pick, setPick] = useState<{ id: string; label: string } | null>(null);
  const all = [...rows, ...added.filter((a) => !rows.some((r) => r.id === a.id))];
  return (
    <div className="space-y-3">
      <section className="card flex flex-wrap items-end gap-2">
        <div className="min-w-72 flex-1">
          <span className="label">Thêm người cần cấp quyền</span>
          <UserPicker value={pick?.id ?? null} label={pick?.label} onChange={(id, l) => setPick(id ? { id, label: l! } : null)} placeholder="Gõ họ tên hoặc ID (≥2 ký tự)" />
        </div>
        <button className="btn" disabled={!pick} onClick={() => {
          if (!pick) return;
          const [name, rest] = pick.label.split(" (");
          setAdded((x) => [...x, { id: pick.id, fullName: name, loginId: rest?.split(")")[0] ?? "", active: true, isOwner: false, position: "", department: rest?.split(") – ")[1] ?? "", modules: [] }]);
          setPick(null);
        }}>Thêm vào danh sách</button>
      </section>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Người dùng</th><th>Mục Quản trị được mở</th><th></th></tr></thead>
          <tbody>{all.map((r) => <RowEditor key={r.id} r={r} modules={modules} />)}</tbody>
        </table>
      </div>
    </div>
  );
}
