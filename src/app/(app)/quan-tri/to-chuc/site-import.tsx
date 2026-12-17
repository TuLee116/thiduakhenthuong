"use client";
import { uiConfirm, uiAlert } from "@/components/dialog";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import type { SiteImportPreview } from "@/server/services/site-import";

const ACT = { create: ["Thêm mới", "bg-emerald-100 text-emerald-800"], update: ["Cập nhật", "bg-sky-100 text-sky-800"], same: ["Không đổi", "bg-slate-100 text-slate-600"] } as const;

/** Nhập Cụm công trình + Công trình từ file "Thông tin cụm công trình": xem trước → áp dụng */
export default function SiteImport() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [p, setP] = useState<SiteImportPreview | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const send = async <T,>(f: File, commit: boolean) => { const form = new FormData(); form.append("file", f); return api<T>(`/api/admin/org/sites-import${commit ? "?commit=1" : ""}`, { form }); };

  async function preview(f: File) {
    setFile(f); setErr(null); setP(null); setDone(null); setBusy(true);
    try { setP(await send<SiteImportPreview>(f, false)); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!file || !p) return;
    const n = p.areas.flatMap((a) => a.clusters).filter((c) => c.action !== "same").length;
    if (!n) { await uiAlert("File không có thay đổi nào so với dữ liệu hiện có."); return; }
    if (!await uiConfirm(`Ghi ${n} cụm công trình (kèm danh sách công trình của từng cụm)?`)) return;
    setBusy(true); setErr(null);
    try {
      const r = await send<{ created: number; updated: number; same: number; projects: number }>(file, true);
      setDone(`Đã ghi: ${r.created} cụm thêm mới · ${r.updated} cụm cập nhật · ${r.same} không đổi · ${r.projects} công trình.`); setP(null); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <details className="card text-sm" open={!!p || !!done || !!err || undefined}>
      <summary className="cursor-pointer font-semibold">⬆ Nhập Cụm công trình & Công trình từ file Excel</summary>
      <div className="mt-2 space-y-2">
        <p className="text-slate-600">Dùng sheet <b>“Thông tin cụm công trình”</b> (cột STT · MÃ CỤM · KHU VỰC / CỤM CÔNG TRÌNH / CÔNG TRÌNH · MÃ CT · SỐ CÔNG TRÌNH). Dòng A1…A4 = Khu vực <b>KV1…KV4</b>; cụm khớp theo <b>Mã cụm</b> (thêm mới hoặc cập nhật tên/khu vực); danh sách công trình của cụm trong file <b>thay thế</b> danh sách cũ. Cụm không có trong file giữ nguyên.</p>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => e.target.files?.[0] && preview(e.target.files[0])} />
        {busy && <p className="muted">Đang xử lý…</p>}
        <ErrorBox error={err} />
        {done && <div className="ok">{done}</div>}
        {p && (
          <div className="space-y-2">
            <div className={p.errors.length ? "err" : "ok"}>{p.totals.areas} khu vực · {p.totals.clusters} cụm · {p.totals.projects} công trình · {p.errors.length ? `${p.errors.length} lỗi — sửa file rồi tải lại` : "không có lỗi"}</div>
            {p.errors.map((e) => <div key={e} className="err !py-1">{e}</div>)}
            {p.warnings.map((w) => <div key={w} className="warn !py-1">{w}</div>)}
            <div className="tbl-wrap max-h-[60vh] overflow-auto">
              <table className="tbl text-sm">
                <thead><tr><th>Mã cụm</th><th>Cụm công trình / Công trình</th><th>Mã CT</th><th>Thao tác</th></tr></thead>
                <tbody>
                  {p.areas.map((a) => (
                    <FragmentRows key={a.no} a={a} />
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn btn-primary" disabled={busy || p.errors.length > 0} onClick={commit}>Ghi vào Tổ chức</button>
          </div>
        )}
      </div>
    </details>
  );
}

function FragmentRows({ a }: { a: SiteImportPreview["areas"][number] }) {
  return (
    <>
      <tr className="bg-slate-100 font-semibold dark:bg-slate-800"><td colSpan={4}>{a.name} → {a.locationName ?? <span className="text-red-600">chưa có khu vực KV{a.no}</span>}</td></tr>
      {a.clusters.map((c) => (
        <Fragment key={c.code}>
          <tr className="font-semibold">
            <td>{c.code}</td><td>{c.name} <span className="text-xs font-normal text-slate-500">· {c.projects.length} công trình</span></td><td />
            <td><span className={`badge ${ACT[c.action][1]}`}>{ACT[c.action][0]}</span>{c.changes.length > 0 && <div className="text-xs font-normal text-slate-500">{c.changes.join(" · ")}</div>}</td>
          </tr>
          {c.projects.map((x) => (
            <tr key={c.code + x.code}><td /><td className="pl-6">{x.name}{x.parts.length > 0 && <div className="text-xs text-slate-500">Hạng mục: {x.parts.join("; ")}</div>}</td><td className="font-mono text-xs">{x.code}</td><td /></tr>
          ))}
        </Fragment>
      ))}
    </>
  );
}
