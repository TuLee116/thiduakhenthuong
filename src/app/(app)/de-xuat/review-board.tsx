"use client";
/** BKS / Lãnh đạo duyệt BTH đề xuất khen thưởng: Ghi chú (Đồng ý / Không đồng ý / Xem xét lại), điều chỉnh ưu tiên kèm lý do, trả lại kèm lý do */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";

type Item = { id: string; name: string; position: string; grade: string; award: string; awardOther: string | null; priority: number | null; sheetId: string | null; sheetType: string; kpi: number | null; review: { note: string | null; priority: number | null; reason: string | null } };
export type ReviewList = { id: string; status: string; returnReason: string | null; period: string; unit: string; proposer: string; items: Item[] };
const AWARD: Record<string, string> = { XS: "Hoàn thành xuất sắc nhiệm vụ", TOT: "Hoàn thành tốt nhiệm vụ", KHAC: "Khác" };
const NOTES = ["Đồng ý", "Không đồng ý", "Xem xét lại"];

export function ReviewBoard({ lists, site, canReview }: { lists: ReviewList[]; site: boolean; canReview: boolean }) {
  if (!lists.length) return null;
  return <>{lists.map((l) => <ListCard key={l.id} l={l} site={site} canReview={canReview} />)}</>;
}

function ListCard({ l, site, canReview }: { l: ReviewList; site: boolean; canReview: boolean }) {
  const router = useRouter();
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [busy, setBusy] = useState(false);
  const edit = canReview && l.status === "SUBMITTED";
  const ret = async () => {
    const reason = window.prompt(`Lý do trả lại BTH ${l.unit} cho ${l.proposer}:`);
    if (reason === null || !reason.trim()) return;
    setBusy(true); setErr(null);
    try { await api(`/api/khen-thuong/bth/${l.id}`, { body: { action: "return", reason } }); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  return (
    <section className="crit-card space-y-3">
      <header className="crit-head !mb-0">
        <div className="min-w-0">
          <h2 className="crit-title">BTH đề xuất khen thưởng · {l.unit}</h2>
          <span className="crit-sub">{l.period} · Người đề xuất: {l.proposer} · {l.items.length} người</span>
        </div>
        <span className={`badge ml-auto ${l.status === "SUBMITTED" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"}`}>{l.status === "SUBMITTED" ? "Chờ duyệt" : "Đã trả lại"}</span>
        {edit && <button type="button" className="btn btn-sm" disabled={busy} onClick={ret}>Trả lại</button>}
      </header>
      {l.status === "RETURNED" && l.returnReason && <div className="warn text-sm">Lý do trả lại: {l.returnReason}</div>}
      <ErrorBox error={err} />
      <div className="tbl-wrap"><table className="tbl text-sm" style={{ minWidth: site ? "92rem" : "84rem" }}>
        <thead>
          <tr><th className="w-10">STT</th><th>Họ và tên</th><th>Chức danh</th><th>Cấp bậc</th><th>Nội dung khen thưởng</th><th className="text-center">Ưu tiên<span className="th-sub">Cấp 1</span></th>
            {site && <th className="text-right">Điểm KPI<span className="th-sub">BCH đánh giá</span></th>}
            <th>Phiếu</th><th>Ghi chú</th><th>Điều chỉnh ưu tiên<span className="th-sub">kèm lý do</span></th>{edit && <th />}</tr>
        </thead>
        <tbody>{l.items.map((it, i) => <Row key={it.id} it={it} i={i} site={site} edit={edit} />)}</tbody>
      </table></div>
    </section>
  );
}

function Row({ it, i, site, edit }: { it: Item; i: number; site: boolean; edit: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState(it.review.note ?? "");
  const [pr, setPr] = useState<string>(it.review.priority ? String(it.review.priority) : "");
  const [reason, setReason] = useState(it.review.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dirty = note !== (it.review.note ?? "") || pr !== (it.review.priority ? String(it.review.priority) : "") || reason !== (it.review.reason ?? "");
  const changed = pr !== "" && Number(pr) !== it.priority;
  const save = async () => {
    if (changed && !reason.trim()) { setErr("Cần ghi lý do điều chỉnh ưu tiên"); return; }
    setBusy(true); setErr(null);
    try { await api(`/api/khen-thuong/${it.id}/duyet`, { body: { note: note || null, priority: pr ? Number(pr) : null, reason: reason || null } }); router.refresh(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const kpiHref = it.sheetId ? `${it.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${it.sheetId}` : null;
  return (
    <tr>
      <td>{i + 1}</td><td className="font-semibold">{it.name}</td><td>{it.position}</td><td>{it.grade || "—"}</td>
      <td>{AWARD[it.award] ?? it.award}{it.award === "KHAC" && it.awardOther ? `: ${it.awardOther}` : ""}</td>
      <td className="text-center font-semibold">{it.priority ? `Ưu tiên ${it.priority}` : "—"}</td>
      {site && <td className="text-right font-semibold tabular-nums">{it.kpi === null ? "—" : it.kpi.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</td>}
      <td><span className="inline-flex flex-wrap gap-1"><Link href={`/de-xuat/${it.id}`} className="btn btn-sm no-underline">Đề xuất</Link>{kpiHref && <Link href={kpiHref} className="btn btn-sm no-underline">KPI</Link>}</span></td>
      <td>
        {edit ? (
          <select className="input !py-1 text-sm" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú">
            <option value="">—</option>{NOTES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        ) : <b className={note === "Đồng ý" ? "text-emerald-700" : note === "Không đồng ý" ? "text-red-700" : "text-amber-700"}>{note || "—"}</b>}
      </td>
      <td className="min-w-[16rem]">
        {edit ? (
          <div className="space-y-1">
            <select className="input !py-1 text-sm" value={pr} onChange={(e) => setPr(e.target.value)} aria-label="Điều chỉnh ưu tiên">
              <option value="">Giữ như Cấp 1</option><option value="1">Ưu tiên 1</option><option value="2">Ưu tiên 2</option>
            </select>
            {(changed || reason) && <input className="input !py-1 text-sm" value={reason} placeholder="Lý do điều chỉnh (bắt buộc khi đổi)…" onChange={(e) => setReason(e.target.value)} />}
            {err && <div className="text-xs text-red-700">{err}</div>}
          </div>
        ) : <span className="text-xs">{it.review.priority ? <b>Ưu tiên {it.review.priority}</b> : "—"}{it.review.reason && <div className="text-[var(--shell-muted)]">{it.review.reason}</div>}</span>}
      </td>
      {edit && <td><button type="button" className="btn btn-sm btn-primary" disabled={busy || !dirty} onClick={save}>Lưu</button></td>}
    </tr>
  );
}
