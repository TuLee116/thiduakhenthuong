"use client";
/** Khung đính kèm bản in PDF — điều kiện bắt buộc trước khi gửi BKS. Người chỉ xem: hiện tệp đang có */
import { useRef, useState } from "react";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { fmtDateTime } from "@/lib/labels";

export type PdfInfo = { id: string; fileName: string; size: number; at: string; by: string };
const MAX_MB = 15;
const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`);

export function PdfAttach({ kind, refId, file, canEdit, stale, onDone }: { kind: "SITE_KPI" | "BTH_SITE"; refId: string; file: PdfInfo | null; canEdit: boolean; /** số liệu sửa sau khi đính kèm */ stale?: boolean; onDone: (f: PdfInfo) => void }) {
  const inp = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [drag, setDrag] = useState(false);
  const send = async (f?: File | null) => {
    if (inp.current) inp.current.value = "";
    if (!f) return;
    setErr(null);
    if (f.size > MAX_MB * 1024 * 1024) { setErr(new Error(`Tệp ${mb(f.size)} — tối đa ${MAX_MB} MB. Scan lại ở độ phân giải thấp hơn (150–200 dpi).`)); return; }
    const form = new FormData(); form.append("kind", kind); form.append("refId", refId); form.append("file", f);
    setBusy(true);
    try { onDone(await api<PdfInfo>("/api/dinh-kem", { form })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  if (!canEdit && !file) return <div className="text-sm text-[var(--shell-muted)]">Chưa có tài liệu đính kèm.</div>;
  return (
    <div className="space-y-2">
      <div className={`pdf-box ${file ? "pdf-box--ok" : ""} ${drag ? "pdf-box--drag" : ""}`}
        onDragOver={canEdit ? (e) => { e.preventDefault(); setDrag(true); } : undefined} onDragLeave={() => setDrag(false)}
        onDrop={canEdit ? (e) => { e.preventDefault(); setDrag(false); if (!busy) void send(e.dataTransfer.files[0]); } : undefined}>
        <span className="pdf-ic" aria-hidden>PDF</span>
        <div className="min-w-0 flex-1">
          {file ? <><div className="truncate font-semibold" title={file.fileName}>{file.fileName}</div><div className="text-xs text-[var(--shell-muted)]">{mb(file.size)} · {file.by} · {fmtDateTime(file.at)}</div></>
            : <><div className="font-semibold">Chưa có tài liệu đính kèm</div><div className="text-xs text-[var(--shell-muted)]">Kéo thả hoặc chọn 1 tệp PDF, tối đa {MAX_MB} MB</div></>}
        </div>
        <span className="flex shrink-0 flex-wrap gap-2">
          {file && <a className="btn btn-sm no-underline" href={`/api/dinh-kem/${file.id}`} target="_blank" rel="noopener">Xem</a>}
          {file && <a className="btn btn-sm no-underline" href={`/api/dinh-kem/${file.id}?tai=1`}>Tải về</a>}
          {canEdit && <button type="button" className={`btn btn-sm ${file ? "" : "btn-primary"}`} disabled={busy} onClick={() => inp.current?.click()}>{busy ? "Đang tải lên…" : file ? "Thay tệp" : "Chọn tệp PDF"}</button>}
        </span>
        {canEdit && <input ref={inp} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => void send(e.target.files?.[0])} />}
      </div>
      {canEdit && file && stale && <div className="warn text-sm">Số liệu đã được sửa sau khi đính kèm — kiểm tra tài liệu còn đúng không, nếu khác hãy bấm <b>Thay tệp</b>.</div>}
      <ErrorBox error={err} />
    </div>
  );
}
