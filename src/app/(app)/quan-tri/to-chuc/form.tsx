"use client";
import { uiConfirm, uiAlert } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";

type Item = { id: string; code: string; name: string; active: boolean; parentId?: string; parent?: string; extra?: string; locationType?: string; level?: number; defaultGradeId?: string; defaultRoles?: string[]; holders?: number; projects?: Project[]; clusterKpi?: boolean; reps?: { id: string; name: string }[] };
type Person = { id: string; name: string; sub: string; evaluator: boolean };
type Project = { code: string; name: string; parts: string };
type Kind = "block" | "department" | "location" | "site" | "position" | "grade";
const TITLE: Record<Kind, string> = { block: "Khối / Ban", department: "Phòng ban", location: "Văn phòng / Khu vực", site: "Cụm công trình", position: "Chức vụ", grade: "Cấp bậc" };
/** Vai trò mặc định theo chức vụ (khớp POSITION_DEFAULT_ROLES ở máy chủ) */
const DEFAULT_ROLES: [string, string][] = [["MANAGER", "Cấp 1 – Đại diện chấm"], ["FINALIZER", "Cấp 3 – Ban Lãnh đạo"], ["BOARD", "HĐQT"]];
const PARENT: Partial<Record<Kind, Kind>> = { department: "block", site: "location" };
/** Tên cột mã theo loại: cấp bậc dùng chính mã cấp (1A, 2B…) */
const CODE_LABEL: Record<Kind, string> = { block: "Mã", department: "Mã", location: "Mã", site: "Mã", position: "Mã", grade: "Cấp" };

export default function OrgForm({ data, people = [] }: { data: Record<Kind, Item[]>; people?: Person[] }) {
  const [repFor, setRepFor] = useState<Item | null>(null);
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("department");
  const [form, setForm] = useState<Partial<Item>>({});
  const [err, setErr] = useState<Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [showOff, setShowOff] = useState(false);
  const parentKind = PARENT[kind];
  const hasReps = kind === "site" || kind === "block";
  const parents = parentKind ? data[parentKind].filter((p) => kind !== "site" || p.locationType === "CLUSTER") : [];
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      const r = await api<{ rolesAdded?: number }>("/api/admin/org", { body: { type: kind, id: form.id, code: form.code, name: form.name, parentId: form.parentId, locationType: form.locationType, level: form.level ? Number(form.level) : undefined, defaultGradeId: kind === "position" ? form.defaultGradeId || null : undefined, defaultRoles: kind === "position" ? form.defaultRoles ?? [] : undefined, projects: kind === "site" ? (form.projects ?? []).filter((x) => x.code.trim() || x.name.trim()) : undefined, clusterKpi: kind === "site" ? form.clusterKpi ?? true : undefined, active: form.active ?? true } });
      if (r?.rolesAdded) setMsg(`Đã cấp bổ sung ${r.rolesAdded} vai trò cho người đang giữ chức vụ “${form.name}”.`);
      setForm({});
      router.refresh();
    } catch (e) { setErr(e as Error); }
  }
  async function remove(x: Item) {
    if (!await uiConfirm(`XOÁ SẠCH “${x.name}” (${x.code})?\n\nGỡ kèm mọi tham chiếu (phân quyền, tuyến duyệt, bình chọn, KPI, cấu hình đợt/tiêu chí). Còn người đang thuộc mục này thì phải chuyển họ đi trước.\nChỉ giữ Nhật ký + bản sao trong kho GitHub riêng.`)) return;
    setErr(null);
    try {
      const r = await api<{ kept: boolean; used: string[] }>("/api/admin/org", { method: "DELETE", body: { type: kind, id: x.id } });
      if (form.id === x.id) setForm({});
      setMsg(`Đã xoá sạch “${x.name}”${r?.used?.length ? ` (gỡ kèm: ${r.used.join(", ")})` : ""}. Nhật ký + kho GitHub giữ bản sao.`);
      router.refresh();
    } catch (e) { setErr(e as Error); await uiAlert((e as Error).message); }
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
        {kind === "site" && <label className="flex items-end gap-1 pb-2 text-sm" title="Bỏ tích: cụm chỉ đánh giá cá nhân (vd nhà tư) — không tạo phiếu KPI cụm, không vào tổng hợp Giải Tập thể Công trình"><input type="checkbox" checked={form.clusterKpi ?? true} onChange={(e) => setForm({ ...form, clusterKpi: e.target.checked })} /> Chấm KPI tập thể cụm</label>}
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
      {repFor && <RepPicker unit={kind === "site" ? "SITE" : "BLOCK"} item={repFor} people={people} onClose={() => setRepFor(null)} onSaved={() => { setRepFor(null); router.refresh(); }} />}
      {data[kind].some((x) => !x.active) && (
        <label className="flex items-center gap-1.5 text-sm text-slate-600"><input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Hiện mục ngừng dùng ({data[kind].filter((x) => !x.active).length})</label>
      )}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>{CODE_LABEL[kind]}</th><th>Tên</th>{parentKind && <th>Thuộc</th>}{hasReps && <th>Đại diện đánh giá</th>}<th>{kind === "site" ? "Công trình" : "Ghi chú"}</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>
            {data[kind].length === 0 && (
              <tr><td colSpan={(parentKind ? 6 : 5) + (hasReps ? 1 : 0)} className="py-6 text-center text-sm text-slate-500">
                {kind === "department" ? "Chưa có phòng ban. Người thuộc thẳng Khối/Ban không cần phòng ban — chọn “Trực thuộc <Khối/Ban>” khi gán tài khoản." : `Chưa có ${TITLE[kind].toLowerCase()}.`}
              </td></tr>
            )}
            {data[kind].filter((x) => showOff || x.active).map((x) => (
              <tr key={x.id} className={x.active ? "" : "opacity-50"}>
                <td className={kind === "grade" ? "font-semibold" : "font-mono text-xs"}>{x.code}</td><td>{x.name}</td>{parentKind && <td>{x.parent}</td>}{hasReps && (
                  <td className="text-sm">
                    {x.reps?.length ? x.reps.map((r) => r.name).join(", ") : <span className="text-xs text-amber-700">Chưa có</span>}
                    <button className="btn btn-sm ml-1" onClick={() => setRepFor(x)}>Chọn</button>
                  </td>
                )}<td className="text-xs">{kind === "site" ? <ProjectList items={x.projects ?? []} /> : x.extra ?? (x.level !== undefined ? `Thứ tự ${x.level}` : "")}</td>
                <td>{x.active ? "Đang dùng" : "Ngừng dùng"}{kind === "site" && x.clusterKpi === false && <div className="text-xs text-amber-700">Chỉ đánh giá cá nhân</div>}</td>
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

/** Chọn đại diện đánh giá cho Cụm / Khối-Ban (người được chọn tự thành tài khoản đánh giá) */
function RepPicker({ unit, item, people, onClose, onSaved }: { unit: "SITE" | "BLOCK"; item: Item; people: Person[]; onClose: () => void; onSaved: () => void }) {
  const [sel, setSel] = useState<string[]>(item.reps?.map((r) => r.id) ?? []);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<Error | null>(null);
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
  const list = people.filter((p) => sel.includes(p.id) || (q.trim().length >= 2 && norm(`${p.name} ${p.sub}`).includes(norm(q.trim())))).slice(0, 60);
  async function save() {
    try { await api("/api/admin/org", { method: "PUT", body: { unit, unitId: item.id, userIds: sel } }); onSaved(); } catch (e) { setErr(e as Error); }
  }
  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-auto bg-black/40 p-4" onClick={onClose}>
      <div className="card my-8 w-full max-w-lg space-y-3" onClick={(e) => e.stopPropagation()}>
        <h3>Đại diện đánh giá – {item.name}</h3>
        <p className="text-xs text-slate-500">{unit === "SITE" ? "Đại diện cụm (BCH) đề xuất & chấm cấp 1 KPI cá nhân của người thuộc cụm, lập phiếu KPI cụm." : "Lãnh đạo phòng ban đánh giá cấp 1 cho Khối/Ban."} Người được chọn tự thành <b>tài khoản đánh giá</b> (được đăng nhập).</p>
        <input className="input" autoFocus placeholder="Gõ tên hoặc ID (từ 2 ký tự)…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-72 space-y-1 overflow-auto">
          {list.map((p) => (
            <label key={p.id} className="flex items-start gap-2 rounded px-1 py-0.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
              <input type="checkbox" className="mt-1" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} />
              <span>{p.name} <span className="text-xs text-slate-500">· {p.sub}{p.evaluator ? " · đánh giá" : ""}</span></span>
            </label>
          ))}
          {!list.length && <p className="muted text-sm">Gõ tên để tìm người.</p>}
        </div>
        <ErrorBox error={err} />
        <div className="flex gap-2"><button className="btn btn-primary" onClick={save}>Lưu ({sel.length} người)</button><button className="btn" onClick={onClose}>Huỷ</button></div>
      </div>
    </div>
  );
}
