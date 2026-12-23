"use client";
import { uiConfirm, uiAlert } from "@/components/dialog";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import type { SiteImportPreview } from "@/server/services/site-import";
import { FilePick, Stats, Status, Step, Steps } from "@/components/import-kit";

const ACT = { create: ["Thêm mới", "bg-emerald-100 text-emerald-800"], update: ["Cập nhật", "bg-sky-100 text-sky-800"], same: ["Không đổi", "bg-slate-100 text-slate-600"] } as const;

/** Nhập Cụm công trình + Công trình từ file "Thông tin cụm công trình": xem trước → áp dụng */
export default function SiteImport() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [p, setP] = useState<SiteImportPreview | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  // Cụm chọn ngừng dùng + xoá cả phiếu KPI cụm đã có số liệu
  type Opt = { codes: string[]; drop: boolean };
  const [opt, setOpt] = useState<Opt>({ codes: [], drop: false });
  const send = async <T,>(f: File, commit: boolean, o: Opt = opt) => {
    const form = new FormData(); form.append("file", f);
    const q = new URLSearchParams({ ...(commit ? { commit: "1" } : {}), ...(o.codes.length ? { retire: o.codes.join(",") } : {}), ...(o.codes.length && o.drop ? { drop: "1" } : {}) }).toString();
    return api<T>(`/api/admin/org/sites-import${q ? `?${q}` : ""}`, { form });
  };

  async function preview(f: File, o: Opt = opt) {
    setFile(f); setErr(null); setDone(null); setBusy(true); setOpt(o);
    try { setP(await send<SiteImportPreview>(f, false, o)); } catch (e) { setErr(e as ApiError); setP(null); } finally { setBusy(false); }
  }
  const pick = (o: Opt) => { if (file) preview(file, o); };
  async function commit() {
    if (!file || !p) return;
    const n = p.areas.flatMap((a) => a.clusters).filter((c) => c.action !== "same").length;
    const off = p.retired.filter((x) => x.selected);
    if (!n && !off.length) { await uiAlert("File không có thay đổi nào so với dữ liệu hiện có."); return; }
    const drop = p.dropData ? off.reduce((t, x) => t + x.dataSheets, 0) : 0;
    if (!await uiConfirm(`Ghi ${n} cụm công trình (kèm danh sách công trình của từng cụm)${off.length ? ` và NGỪNG DÙNG ${off.length} cụm: ${off.map((x) => x.code).join(", ")}` : ""}${drop ? `, XOÁ ${drop} phiếu KPI cụm đã có số liệu (không khôi phục được)` : ""}?`)) return;
    setBusy(true); setErr(null);
    try {
      const r = await send<{ created: number; updated: number; same: number; projects: number; retired: number }>(file, true, { codes: off.map((x) => x.code), drop: p.dropData });
      setDone(`Đã ghi: ${r.created} cụm thêm mới · ${r.updated} cụm cập nhật · ${r.same} không đổi · ${r.projects} công trình${r.retired ? ` · ngừng dùng ${r.retired} cụm` : ""}.`); setP(null); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <details className="ik-panel ik-coll text-sm" open={!!p || !!done || !!err || undefined}>
      <summary className="ik-head cursor-pointer">
        <div className="min-w-0">
          <h2 className="ik-title">⬆ Nhập Cụm công trình & Công trình từ Excel</h2>
          <p className="ik-lead">Danh sách công trình của mỗi cụm trong file thay thế danh sách cũ. Đọc được file danh mục hoặc file KPI cụm (sheet 4).</p>
        </div>
      </summary>
      <div className="mt-3 space-y-3">
        <Steps>
          <Step n={1} title="Chọn file" hint="Sheet “Thông tin cụm công trình”. Hệ thống chỉ xem trước — chưa ghi gì.">
            <FilePick onFile={(f) => preview(f, { codes: [], drop: false })} disabled={busy} name={file?.name ?? null} />
            {busy && <span className="muted">Đang đọc file…</span>}
          </Step>
          <Step n={2} title="Chọn cụm ngừng dùng (nếu gộp / tách cụm)" hint="Chỉ hiện khi có cụm đang dùng không còn trong file." />
          <Step n={3} title="Kiểm tra và ghi" hint="Không còn lỗi thì bấm Ghi vào Tổ chức." done={!!done} />
        </Steps>
        <details className="ik-help">
          <summary>Hướng dẫn chi tiết</summary>
          <div className="ik-help-body"><ul>
            <li>Khu vực I…IV / A1…A4 = <b>KV1…KV4</b> (cần có sẵn ở thẻ Văn phòng / Khu vực).</li>
            <li>Cụm khớp theo <b>Mã cụm</b>, không có thì theo tên (đổi mã theo file).</li>
            <li>File KPI cụm không có mã công trình: công trình khớp theo <b>tên</b> để giữ mã cũ và người đang làm việc; công trình mới được đặt mã tự động.</li>
            <li>Cụm ngừng dùng: công trình chuyển sang cụm mới cùng người làm việc; người chỉ gắn cụm chuyển sang cụm nhận phần lớn công trình; phiếu KPI cụm còn trống bị xoá, đại diện cụm bị bỏ.</li>
          </ul></div>
        </details>
        <ErrorBox error={err} />
        {done && <Status tone="ok">✓ {done}</Status>}
        {p && (
          <div className="space-y-2">
            <Status tone={p.errors.length ? "bad" : "ok"}>{p.errors.length ? `✕ ${p.errors.length} lỗi — xử lý rồi chọn lại` : "✓ Không có lỗi — sẵn sàng ghi"}</Status>
            {(() => { const cs = p.areas.flatMap((a) => a.clusters); const n = (k: string) => cs.filter((c) => c.action === k).length; return (
              <Stats items={[{ l: "Khu vực", v: p.totals.areas }, { l: "Cụm công trình", v: p.totals.clusters, sub: `${n("create")} mới · ${n("update")} cập nhật · ${n("same")} không đổi` }, { l: "Công trình", v: p.totals.projects }, { l: "Cụm ngừng dùng", v: p.retired.filter((x) => x.selected).length, tone: p.retired.some((x) => x.selected) ? "warn" : undefined }]} />
            ); })()}
            {p.retired.length > 0 && (
              <div className="warn space-y-1.5">
                <div className="font-semibold">{p.retired.length} cụm đang dùng không có trong file — chọn cụm ngừng dùng (gộp / tách cụm):</div>
                {p.retired.map((x) => (
                  <label key={x.code} className="flex items-start gap-2 text-xs">
                    <input type="checkbox" className="mt-0.5" checked={x.selected} disabled={busy}
                      onChange={(e) => pick({ ...opt, codes: e.target.checked ? [...opt.codes, x.code] : opt.codes.filter((c) => c !== x.code) })} />
                    <span><b>{x.code}</b> {x.name} · {x.projects} công trình · {x.people} người · {x.sheets} phiếu KPI cụm{x.dataSheets ? <b className="text-red-700"> ({x.dataSheets} đã có số liệu)</b> : null}
                      {" — "}{x.main ? <>người chưa gắn công trình chuyển sang <b>{x.main}</b></> : <span className="text-red-700">không có công trình nào trong file</span>}</span>
                  </label>
                ))}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => pick({ ...opt, codes: p.retired.filter((x) => x.main).map((x) => x.code) })}>Chọn các cụm có công trình trong file</button>
                  {opt.codes.length > 0 && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => pick({ codes: [], drop: false })}>Bỏ chọn hết</button>}
                </div>
                {p.retired.some((x) => x.selected && x.dataSheets > 0) && (
                  <label className="flex items-start gap-2 font-semibold text-red-700">
                    <input type="checkbox" className="mt-0.5" checked={opt.drop} disabled={busy} onChange={(e) => pick({ ...opt, drop: e.target.checked })} />
                    <span>Xoá cả phiếu KPI cụm ĐÃ CÓ SỐ LIỆU của các cụm ngừng dùng (không khôi phục được). Nếu là dữ liệu thử, nên dùng “Xóa dữ liệu thử” ở Quản trị → Đợt xét → Số liệu trước.</span>
                  </label>
                )}
                
              </div>
            )}
            {p.errors.length > 0 && <div className="err"><b>Lỗi (phải xử lý):</b><ul className="mt-1 list-disc pl-5">{p.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
            {p.warnings.length > 0 && (
              <details className="warn" open={p.warnings.length <= 6}>
                <summary className="cursor-pointer font-semibold">Cảnh báo ({p.warnings.length}) <span className="font-normal">— không chặn ghi</span></summary>
                <ul className="mt-1 list-disc pl-5">{p.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </details>
            )}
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
