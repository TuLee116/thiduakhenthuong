"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";

type Item = { id: string; code: string; name: string; active: boolean; parentId?: string; parent?: string; extra?: string; locationType?: string; level?: number; defaultGradeId?: string; defaultRoles?: string[]; holders?: number; projects?: Project[] };
type Project = { code: string; name: string; parts: string };
type Kind = "block" | "department" | "location" | "site" | "position" | "grade";
const TITLE: Record<Kind, string> = { block: "Khối / Ban", department: "Phòng ban", location: "Văn phòng / Khu vực", site: "Cụm công trình", position: "Chức vụ", grade: "Cấp bậc" };
/** Vai trò mặc định theo chức vụ (khớp POSITION_DEFAULT_ROLES ở máy chủ) */
const DEFAULT_ROLES: [string, string][] = [["MANAGER", "CBQL/BCH"], ["FINALIZER", "Người chốt"], ["BOARD", "HĐQT"]];
const PARENT: Partial<Record<Kind, Kind>> = { department: "block", site: "location" };
/** Tên cột mã theo loại: cấp bậc dùng chính mã cấp (1A, 2B…) */
const CODE_LABEL: Record<Kind, string> = { block: "Mã", department: "Mã", location: "Mã", site: "Mã", position: "Mã", grade: "Cấp" };

export default function OrgForm({ data }: { data: Record<Kind, Item[]> }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("department");
  const [form, setForm] = useState<Partial<Item>>({});
  const [err, setErr] = useState<Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [showOff, setShowOff] = useState(false);
  const parentKind = PARENT[kind];
  const parents = parentKind ? data[parentKind].filter((p) => kind !== "site" || p.locationType === "CLUSTER") : [];
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      const r = await api<{ rolesAdded?: number }>("/api/admin/org", { body: { type: kind, id: form.id, code: form.code, name: form.name, parentId: form.parentId, locationType: form.locationType, level: form.level ? Number(form.level) : undefined, defaultGradeId: kind === "position" ? form.defaultGradeId || null : undefined, defaultRoles: kind === "position" ? form.defaultRoles ?? [] : undefined, projects: kind === "site" ? (form.projects ?? []).filter((x) => x.code.trim() || x.name.trim()) : undefined, active: form.active ?? true } });
      if (r?.rolesAdded) setMsg(`Đã cấp bổ sung ${r.rolesAdded} vai trò cho người đang giữ chức vụ “${form.name}”.`);
      setForm({});
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }
  async function remove(x: Item) {
    if (!window.confirm(`XOÁ SẠCH “${x.name}” (${x.code})?\n\nGỡ kèm mọi tham chiếu (phân quyền, tuyến duyệt, bình chọn, KPI, cấu hình đợt/tiêu chí). Còn người đang thuộc mục này thì phải chuyển họ đi trước.\nChỉ giữ Nhật ký + bản sao trong kho GitHub riêng.`)) return;
    setErr(null);
    try {
      const r = await api<{ kept: boolean; used: string[] }>("/api/admin/org", { method: "DELETE", body: { type: kind, id: x.id } });
      if (form.id === x.id) setForm({});
      setMsg(`Đã xoá sạch “${x.name}”${r?.used?.length ? ` (gỡ kèm: ${r.used.join(", ")})` : ""}. Nhật ký + kho GitHub giữ bản sao.`);
      router.refresh();
    } catch (e) { setErr(e as Error); window.alert((e as Error).message); }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {(Object.keys(TITLE) as Kind[]).map((k) => (
          <button key={k} className={`btn btn-sm ${k === kind ? "btn-primary" : ""}`} onClick={() => { setKind(k); setForm({}); }}>{TITLE[k]} ({data[k].length})</button>
        ))}
      </div>
      <form onSubmit={save} className="card grid gap-2 sm:grid-cols-6">
        <div><label className="label">{CODE_LABEL[kind]}</label><input className="input uppercase" placeholder={kind === "grade" ? "vd: 2A" : undefined} value={form.code ?? ""} onChange={(e) => setForm({ ...form, code: e.target.value })} required /></div>
        <div className="sm:col-span-2"><label className="label">Tên {TITLE[kind].toLowerCase()}</label><input className="input" value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
        {parentKind && (
          <div className="sm:col-span-2"><label className="label">Thuộc {TITLE[parentKind]}</label>
            <select className="input" value={form.parentId ?? ""} onChange={(e) => setForm({ ...form, parentId: e.target.value })} required>
              <option value="">— Chọn —</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
        {kind === "location" && (
          <div className="sm:col-span-2"><label className="label">Loại</label>
            <select className="input" value={form.locationType ?? "CLUSTER"} onChange={(e) => setForm({ ...form, locationType: e.target.value })}><option value="OFFICE">Văn phòng</option><option value="CLUSTER">Khu vực công trình</option></select>
          </div>
        )}
        {kind === "position" && (
          <div className="sm:col-span-2"><label className="label">Cấp bậc mặc định</label>
            <select className="input" value={form.defaultGradeId ?? ""} onChange={(e) => setForm({ ...form, defaultGradeId: e.target.value })}>
              <option value="">— Không —</option>{data.grade.filter((g) => g.active).map((g) => <option key={g.id} value={g.id}>{g.code} – {g.name}</option>)}
            </select>
          </div>
        )}
        {kind === "position" && (
          <div className="sm:col-span-3"><label className="label">Vai trò tự cấp cho người giữ chức vụ</label>
            <div className="flex flex-wrap gap-3 pt-1.5">
              {DEFAULT_ROLES.map(([k, l]) => (
                <label key={k} className="flex items-center gap-1 text-sm">
                  <input type="checkbox" checked={(form.defaultRoles ?? []).includes(k)} onChange={(e) => setForm({ ...form, defaultRoles: e.target.checked ? [...(form.defaultRoles ?? []), k] : (form.defaultRoles ?? []).filter((x) => x !== k) })} /> {l}
                </label>
              ))}
            </div>
            <p className="muted mt-1 text-xs">Tự cấp khi nhập Excel và khi lưu tại đây{form.id && form.holders ? ` (cấp bổ sung cho ${form.holders} người đang giữ chức vụ)` : ""}. Bỏ tích không gỡ vai trò đã cấp — gỡ ở Tài khoản.</p>
          </div>
        )}
        {kind === "site" && <ProjectsEditor value={form.projects ?? []} onChange={(projects) => setForm({ ...form, projects })} />}
        {kind === "grade" && <div><label className="label">Thứ tự sắp xếp (lớn = cấp cao hơn)</label><input className="input" type="number" value={form.level ?? 0} onChange={(e) => setForm({ ...form, level: Number(e.target.value) })} /></div>}
        <label className="flex items-end gap-1 pb-2 text-sm"><input type="checkbox" checked={form.active ?? true} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Đang dùng</label>
        <div className="flex items-end gap-2 sm:col-span-6">
          <button className="btn btn-primary">{form.id ? "Cập nhật" : "Thêm mới"}</button>
          {form.id && <button type="button" className="btn" onClick={() => setForm({})}>Hủy sửa</button>}
        </div>
        <div className="sm:col-span-6">{msg && <div className="ok">{msg}</div>}</div>
      </form>
      <ErrorBox error={err} />
      {data[kind].some((x) => !x.active) && (
        <label className="flex items-center gap-1.5 text-sm text-slate-600"><input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Hiện mục ngừng dùng ({data[kind].filter((x) => !x.active).length})</label>
      )}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>{CODE_LABEL[kind]}</th><th>Tên</th>{parentKind && <th>Thuộc</th>}<th>{kind === "site" ? "Công trình" : "Ghi chú"}</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>
            {data[kind].length === 0 && (
              <tr><td colSpan={parentKind ? 6 : 5} className="py-6 text-center text-sm text-slate-500">
                {kind === "department" ? "Chưa có phòng ban. Người thuộc thẳng Khối/Ban không cần phòng ban — chọn “Trực thuộc <Khối/Ban>” khi gán tài khoản." : `Chưa có ${TITLE[kind].toLowerCase()}.`}
              </td></tr>
            )}
            {data[kind].filter((x) => showOff || x.active).map((x) => (
              <tr key={x.id} className={x.active ? "" : "opacity-50"}>
                <td className={kind === "grade" ? "font-semibold" : "font-mono text-xs"}>{x.code}</td><td>{x.name}</td>{parentKind && <td>{x.parent}</td>}<td className="text-xs">{kind === "site" ? <ProjectList items={x.projects ?? []} /> : x.extra ?? (x.level !== undefined ? `Thứ tự ${x.level}` : "")}</td>
                <td>{x.active ? "Đang dùng" : "Ngừng dùng"}</td>
                <td className="whitespace-nowrap">
                  <button className="btn btn-sm" onClick={() => setForm(x)}>Sửa</button>
                  <button className="btn btn-sm ml-1 border-red-200 text-red-700 hover:bg-red-50" onClick={() => remove(x)}>Xoá</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Danh sách công trình của cụm (bấm để xem chi tiết) */
function ProjectList({ items }: { items: Project[] }) {
  if (!items.length) return <span className="text-slate-400">Chưa có công trình</span>;
  return (
    <details>
      <summary className="cursor-pointer">{items.length} công trình <span className="text-slate-500">· {items.map((p) => p.code).join(", ")}</span></summary>
      <ol className="mt-1 list-decimal space-y-0.5 pl-5">
        {items.map((p) => <li key={p.code}><span className="font-mono text-slate-500">{p.code}</span> — {p.name}{p.parts && <div className="text-slate-500">Hạng mục: {p.parts}</div>}</li>)}
      </ol>
    </details>
  );
}

/** Sửa danh sách công trình của cụm: Mã CT · Tên công trình · Hạng mục con */
function ProjectsEditor({ value, onChange }: { value: Project[]; onChange: (v: Project[]) => void }) {
  const set = (i: number, k: keyof Project, v: string) => onChange(value.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="space-y-1 sm:col-span-6">
      <div className="label">Công trình thuộc cụm ({value.length})</div>
      {value.length > 0 && (
        <div className="tbl-wrap"><table className="tbl text-sm">
          <thead><tr><th className="w-10">#</th><th className="w-40">Mã CT</th><th>Tên công trình</th><th>Hạng mục con (cách nhau “; ”)</th><th className="w-10" /></tr></thead>
          <tbody>
            {value.map((x, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td><input className="input" value={x.code} onChange={(e) => set(i, "code", e.target.value)} placeholder="vd KV1.1-14" /></td>
                <td><input className="input" value={x.name} onChange={(e) => set(i, "name", e.target.value)} /></td>
                <td><input className="input" value={x.parts} onChange={(e) => set(i, "parts", e.target.value)} /></td>
                <td><button type="button" className="btn btn-sm text-red-700" title="Bỏ công trình" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <button type="button" className="btn btn-sm" onClick={() => onChange([...value, { code: "", name: "", parts: "" }])}>+ Thêm công trình</button>
      <p className="muted text-xs">Bấm <b>Cập nhật</b> để lưu cả danh sách. Nhập hàng loạt: dùng mục “Nhập Cụm công trình & Công trình từ file Excel” phía trên.</p>
    </div>
  );
}
