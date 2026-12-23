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
  const [retire, setRetire] = useState(false);
  const send = async <T,>(f: File, commit: boolean, r = retire) => {
    const form = new FormData(); form.append("file", f);
    const q = new URLSearchParams({ ...(commit ? { commit: "1" } : {}), ...(r ? { retire: "1" } : {}) }).toString();
    return api<T>(`/api/admin/org/sites-import${q ? `?${q}` : ""}`, { form });
  };

  async function preview(f: File, r = retire) {
    setFile(f); setErr(null); setP(null); setDone(null); setBusy(true);
    try { setP(await send<SiteImportPreview>(f, false, r)); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!file || !p) return;
    const n = p.areas.flatMap((a) => a.clusters).filter((c) => c.action !== "same").length;
    const off = p.retire ? p.retired.length : 0;
    if (!n && !off) { await uiAlert("File không có thay đổi nào so với dữ liệu hiện có."); return; }
    if (!await uiConfirm(`Ghi ${n} cụm công trình (kèm danh sách công trình của từng cụm)${off ? ` và NGỪNG DÙNG ${off} cụm không có trong file: ${p.retired.map((x) => x.code).join(", ")}` : ""}?`)) return;
    setBusy(true); setErr(null);
    try {
      const r = await send<{ created: number; updated: number; same: number; projects: number; retired: number }>(file, true, p.retire);
      setDone(`Đã ghi: ${r.created} cụm thêm mới · ${r.updated} cụm cập nhật · ${r.same} không đổi · ${r.projects} công trình${r.retired ? ` · ngừng dùng ${r.retired} cụm` : ""}.`); setP(null); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <details className="card text-sm" open={!!p || !!done || !!err || undefined}>
      <summary className="cursor-pointer font-semibold">⬆ Nhập Cụm công trình & Công trình từ file Excel</summary>
      <div className="mt-2 space-y-2">
        <p className="text-slate-600">Dùng sheet <b>“Thông tin cụm công trình”</b> — file danh mục (có cột MÃ CT) hoặc <b>file KPI cụm</b> (KPI_xx_cum_CT_BCH_V…, sheet 4). Khu vực I…IV / A1…A4 = <b>KV1…KV4</b>; cụm khớp theo <b>Mã cụm</b>, không có thì theo tên; danh sách công trình của cụm trong file <b>thay thế</b> danh sách cũ. File KPI không có mã công trình: công trình khớp theo <b>tên</b> để giữ mã cũ và người đang làm việc, công trình mới được đặt mã tự động.</p>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => e.target.files?.[0] && preview(e.target.files[0])} />
        {busy && <p className="muted">Đang xử lý…</p>}
        <ErrorBox error={err} />
        {done && <div className="ok">{done}</div>}
        {p && (
          <div className="space-y-2">
            <div className={p.errors.length ? "err" : "ok"}>{p.totals.areas} khu vực · {p.totals.clusters} cụm · {p.totals.projects} công trình · {p.errors.length ? `${p.errors.length} lỗi — sửa file rồi tải lại` : "không có lỗi"}</div>
            {p.retired.length > 0 && (
              <div className="warn space-y-1">
                <label className="flex items-start gap-2 font-semibold">
                  <input type="checkbox" className="mt-0.5" checked={retire} disabled={busy} onChange={(e) => { setRetire(e.target.checked); if (file) preview(file, e.target.checked); }} />
                  <span>Ngừng dùng {p.retired.length} cụm không có trong file (gộp / tách cụm)</span>
                </label>
                <div className="text-xs">{p.retired.map((x) => `${x.code} ${x.name} (${x.projects} công trình · ${x.people} người · ${x.sheets} phiếu KPI cụm)`).join(" · ")}</div>
                <div className="text-xs">Công trình của các cụm này chuyển sang cụm mới theo file, người làm việc đi theo công trình; phiếu KPI cụm còn trống bị xoá, đại diện cụm bị bỏ. Không chọn: các cụm này giữ nguyên.</div>
              </div>
            )}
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
            <tr key={c.code + x.code}><td /><td className="pl-6">{x.name}{x.parts.length > 0 && <div className="text-xs text-slate-500">Hạng mục: {x.parts.join("; ")}</div>}</td><td className="font-mono text-xs">{x.code}</td>
              <td className="text-xs text-slate-500">{x.matched === "new" ? "Công trình mới" : x.from && x.from !== (c.renameFrom ?? c.code) ? `Chuyển từ ${x.from}` : x.matched === "loose" ? "Khớp gần đúng" : ""}</td></tr>
          ))}
        </Fragment>
      ))}
    </>
  );
}
