"use client";
import { uiConfirm } from "@/components/dialog";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError, ErrorBox } from "@/components/client";

export type TplRow = { kind: "site" | "block" | "bch"; id: string; code: string; name: string; active: boolean; isDefault: boolean; periods: number; created: string };
type Preview = { ok: boolean; issues: { severity: "error" | "warning"; message: string }[]; changes: string[]; base: { code: string; name: string } };

export function KpiTemplateEditor({ title, rows }: { title: string; rows: TplRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [p, setP] = useState<Preview | null>(null);
  const [name, setName] = useState("");
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const form = (t: TplRow, f: File, extra: Record<string, string> = {}) => {
    const fd = new FormData();
    fd.append("file", f); fd.append("kind", t.kind); fd.append("baseId", t.id);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    return fd;
  };
  async function preview(t: TplRow, f: File) {
    setFile(f); setP(null); setErr(null); setMsg(null); setBusy(true);
    try { setP(await api<Preview>("/api/admin/criteria/kpi-templates/preview", { form: form(t, f) })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit(t: TplRow) {
    if (!file || !p) return;
    if (!await uiConfirm(`Ghi phiên bản mới “${name}” (${p.changes.length} thay đổi so với ${t.code})?`)) return;
    setBusy(true); setErr(null);
    try {
      const r = await api<{ code: string; moved: number }>("/api/admin/criteria/kpi-templates/commit", { form: form(t, file, { name, replace: replace ? "1" : "0" }) });
      setMsg(`Đã ghi phiên bản ${r.code}.${r.moved ? ` ${r.moved} đợt đang soạn thảo đã chuyển sang bản mới.` : ""}`);
      setOpen(null); setP(null); setFile(null); setName(""); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function toggle(t: TplRow) {
    setBusy(true); setErr(null);
    try { await api("/api/admin/criteria/kpi-templates/active", { body: { kind: t.kind, id: t.id, active: !t.active } }); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function makeDefault(t: TplRow) {
    if (!await uiConfirm(`Đặt “${t.name}” làm mẫu mặc định? Đợt mới tạo sẽ tự chọn mẫu này (đợt đã có giữ nguyên).`)) return;
    setBusy(true); setErr(null);
    try { await api("/api/admin/criteria/kpi-templates/default", { body: { kind: t.kind, id: t.id } }); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const errors = p?.issues.filter((i) => i.severity === "error") ?? [];
  const warns = p?.issues.filter((i) => i.severity === "warning") ?? [];

  return (
    <section className="card space-y-2">
      <h2 className="!mb-0">{title}</h2>
      {msg && <div className="ok">{msg}</div>}
      {!open && <ErrorBox error={err} />}
      <div className="tbl-wrap">
        <table className="tbl text-sm">
          <thead><tr><th>Mã</th><th>Tên phiên bản</th><th>Trạng thái</th><th className="text-right">Số đợt dùng</th><th>Tạo lúc</th><th /></tr></thead>
          <tbody>
            {rows.map((t) => (
              <Fragment key={t.id}>
                <tr>
                  <td className="font-mono text-xs">{t.code}</td>
                  <td>{t.name}</td>
                  <td>{t.active ? <span className="badge bg-emerald-100 text-emerald-800">Đang dùng được</span> : <span className="badge bg-slate-100 text-slate-600">Đã ẩn</span>}{t.isDefault && <span className="badge ml-1 bg-blue-100 text-blue-800" title="Đợt mới tạo tự chọn mẫu này">★ Mặc định</span>}</td>
                  <td className="text-right">{t.periods}</td>
                  <td className="text-xs text-slate-500">{new Date(t.created).toLocaleDateString("vi-VN")}</td>
                  <td className="whitespace-nowrap text-right">
                    <Link className="btn btn-sm btn-primary" href={t.kind === "bch" ? `/quan-tri/tieu-chi/kpi-bch/${t.id}/sua` : `/quan-tri/tieu-chi/mau-kpi/sua?kind=${t.kind}&id=${t.id}`}>✎ Sửa</Link>{" "}
                    {!t.isDefault && t.active && <><button type="button" className="btn btn-sm" disabled={busy} onClick={() => makeDefault(t)} title="Đợt mới tạo tự chọn mẫu này">★ Đặt mặc định</button>{" "}</>}
                    {t.kind !== "bch" && <><details className="relative inline-block">
                      <summary className="btn btn-sm list-none" title="Sửa bằng file Excel">Excel ▾</summary>
                      <div className="absolute right-0 z-20 mt-1 flex flex-col gap-1 rounded border bg-[var(--shell-bg,white)] p-1 shadow">
                        <a className="btn btn-sm" href={`/api/admin/criteria/kpi-templates/export?kind=${t.kind}&id=${t.id}`}>⬇ Tải Excel</a>
                        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => { setOpen(open === t.id ? null : t.id); setP(null); setFile(null); setErr(null); setMsg(null); setName(""); }}>⬆ Tải lên bản sửa</button>
                      </div>
                    </details>{" "}
                    <button type="button" className="btn btn-sm" disabled={busy} onClick={() => toggle(t)}>{t.active ? "Ẩn" : "Hiện"}</button></>}
                  </td>
                </tr>
                {open === t.id && (
                  <tr><td colSpan={6} className="space-y-2 bg-[var(--shell-soft,transparent)]">
                    <div className="text-sm">Chọn file Excel đã sửa từ mẫu <b>{t.code}</b>: <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => e.target.files?.[0] && preview(t, e.target.files[0])} /></div>
                    {busy && <p className="muted text-sm">Đang kiểm tra…</p>}
                    <ErrorBox error={err} />
                    {p && (
                      <div className="space-y-2 text-sm">
                        <div className={errors.length ? "err" : "ok"}>{errors.length ? `${errors.length} lỗi — sửa file rồi tải lại` : p.changes.length ? `Hợp lệ · ${p.changes.length} thay đổi so với ${p.base.code}` : "Hợp lệ nhưng không có thay đổi nào"}</div>
                        {errors.length > 0 && <ul className="ml-5 list-disc text-red-700">{errors.map((x, i) => <li key={i}>{x.message}</li>)}</ul>}
                        {warns.length > 0 && <ul className="ml-5 list-disc text-amber-700">{warns.map((x, i) => <li key={i}>{x.message}</li>)}</ul>}
                        {p.changes.length > 0 && (
                          <details open={p.changes.length <= 40}>
                            <summary className="cursor-pointer font-semibold">Danh sách thay đổi ({p.changes.length})</summary>
                            <ol className="ml-6 mt-1 list-decimal space-y-0.5">{p.changes.map((c, i) => <li key={i} className="break-words">{c}</li>)}</ol>
                          </details>
                        )}
                        {p.ok && p.changes.length > 0 && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <input className="input !w-96" placeholder="Tên phiên bản mới (vd V10 – theo Hội đồng 12/2026)" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
                            <label className="flex items-center gap-1"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />Thay bản gốc (ẩn {t.code}; đợt soạn thảo đang dùng chuyển sang bản mới)</label>
                            <button type="button" className="btn btn-primary" disabled={busy || !name.trim()} onClick={() => commit(t)}>Ghi phiên bản mới</button>
                          </div>
                        )}
                      </div>
                    )}
                  </td></tr>
                )}
              </Fragment>
            ))}
            {!rows.length && <tr><td colSpan={6} className="py-3 text-center text-slate-500">Chưa có mẫu.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
