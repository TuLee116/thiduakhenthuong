"use client";
import { uiPrompt } from "@/components/dialog";
/** BKS / Lãnh đạo xem BTH dạng bảng tính (cả khi Cấp 1 đang lập) và duyệt BTH đã gửi đề xuất khen thưởng: Ghi chú (Đồng ý / Không đồng ý / Xem xét lại), điều chỉnh ưu tiên kèm lý do, trả lại kèm lý do */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { LimitBar, NO_CAPS, type LimitView } from "./limits";
import { awardLabel, type AwardOpt } from "./awards";

type Item = { /** kiêm nhiệm: Cấp 1 đề xuất (khác người lập BTH này) */ proposedBy?: string | null; /** chưa đủ 6 tháng */ short?: boolean; id: string; name: string; position: string; grade: string; award: string; awardOther: string | null; priority: number | null; /** xếp hạng Cấp 1 trong BTH */ rank?: number; sheetId: string | null; sheetType: string; kpi: number | null; review: { note: string | null; priority: number | null; reason: string | null } };
export type ReviewList = { id: string; limit: LimitView | null; status: string; returnReason: string | null; period: string; unit: string; proposer: string; items: Item[] };
const NOTES = ["Đồng ý", "Không đồng ý", "Xem xét lại"];
/** Cấp bậc so tự nhiên (2D < 3A < 3B < 4A < 5); chưa có xếp cuối */
export const gradeCmp = (a: string | null | undefined, b: string | null | undefined) => (a && b ? a.localeCompare(b, "vi", { numeric: true }) : a ? -1 : b ? 1 : 0);

/** Gộp BTH: công trình theo người đánh giá Cấp 1 (cột Cụm) · văn phòng theo Ban (cột Người đề xuất); máy chủ vẫn lưu theo từng đơn vị */
export function ReviewBoard({ lists, site, canReview, awards }: { lists: ReviewList[]; site: boolean; canReview: boolean; awards: AwardOpt[] }) {
  if (!lists.length) return null;
  const groups = new Map<string, ReviewList[]>();
  for (const l of lists) { const k = `${l.period}\u0000${site ? l.proposer : l.unit}`; groups.set(k, [...(groups.get(k) ?? []), l]); }
  const entries = [...groups.entries()];
  if (entries.length === 1) return <GroupCard ls={entries[0][1]} site={site} canReview={canReview} awards={awards} />;
  return <PickBoard entries={entries} site={site} canReview={canReview} awards={awards} />;
}

/** Nhiều BTH: chọn theo người đánh giá Cấp 1 (công trình) / Ban (văn phòng) → hiện bảng của mục đã chọn */
function PickBoard({ entries, site, canReview, awards }: { entries: [string, ReviewList[]][]; site: boolean; canReview: boolean; awards: AwardOpt[] }) {
  const stOf = (ls: ReviewList[]) => (ls.some((l) => l.status === "SUBMITTED") ? "SUBMITTED" : ls.some((l) => l.status === "RETURNED") ? "RETURNED" : "DRAFT");
  const first = entries.find(([, ls]) => stOf(ls) === "SUBMITTED")?.[0] ?? entries[0][0];
  const [cur, setCur] = useState(first);
  const sel = entries.find(([k]) => k === cur) ?? entries[0];
  const who = site ? "Cấp 1" : "Khối / Ban";
  return (
    <>
      <section className="crit-card">
        <div className="crit-head !mb-2"><div className="min-w-0"><h2 className="crit-title">Danh sách đề xuất khen thưởng theo {site ? "người đánh giá Cấp 1" : "Khối / Ban"}</h2>
          <span className="crit-sub">{entries.length} danh sách · {entries.reduce((a, [, ls]) => a + ls.reduce((b, l) => b + l.items.length, 0), 0)} người · chọn {who} để xem bảng</span></div></div>
        <div className="rb-pick">
          {entries.map(([k, ls]) => {
            const st = stOf(ls), n = ls.reduce((a, l) => a + l.items.length, 0);
            return (
              <button key={k} type="button" className={`rb-chip ${k === sel[0] ? "rb-chip--on" : ""}`} onClick={() => setCur(k)} aria-pressed={k === sel[0]}>
                <b>{site ? ls[0].proposer : ls[0].unit}</b>
                <span>{n} người · <i className={`badge ${(ST[st] ?? ST.DRAFT)[1]}`}>{(ST[st] ?? ST.DRAFT)[0]}</i></span>
              </button>
            );
          })}
        </div>
      </section>
      <GroupCard key={sel[0]} ls={sel[1]} site={site} canReview={canReview} awards={awards} />
    </>
  );
}

const ST: Record<string, [string, string]> = { DRAFT: ["Đang lập · Cấp 1 chưa gửi", "bg-slate-100 text-slate-700"], SUBMITTED: ["Đã gửi · chờ duyệt", "bg-blue-100 text-blue-800"], RETURNED: ["Đã trả lại", "bg-amber-100 text-amber-800"] };

function GroupCard({ ls, site, canReview, awards }: { ls: ReviewList[]; site: boolean; canReview: boolean; awards: AwardOpt[] }) {
  const router = useRouter();
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [busy, setBusy] = useState(false);
  const l0 = ls[0];
  const sent = ls.filter((l) => l.status === "SUBMITTED");
  const anyEdit = canReview && sent.length > 0;
  const st = ls.every((l) => l.status === "SUBMITTED") ? "SUBMITTED" : ls.some((l) => l.status === "RETURNED") ? "RETURNED" : sent.length ? "SUBMITTED" : "DRAFT";
  const label = sent.length && sent.length < ls.length ? `Đã gửi ${sent.length}/${ls.length} đơn vị` : ST[st][0];
  // Công trình: theo cấp bậc (2D → 3A → 3B → 4A → 5), chức danh, họ tên · Phòng/Ban: theo xếp hạng Cấp 1 (1, 2, 3…)
  const rows = ls.flatMap((l) => l.items.map((it) => ({ it, l }))).sort((a, b) => site ? gradeCmp(a.it.grade, b.it.grade) || a.it.position.localeCompare(b.it.position, "vi") || a.it.name.localeCompare(b.it.name, "vi") : a.l.proposer.localeCompare(b.l.proposer, "vi") || (a.it.rank ?? 0) - (b.it.rank ?? 0));
  const ret = async () => {
    const reason = await uiPrompt(`Trả lại danh sách đề xuất ${site ? `cho ${l0.proposer}` : `của ${l0.unit}`}\n\nLý do trả lại:`);
    if (reason === null || !reason.trim()) return;
    setBusy(true); setErr(null);
    try { for (const l of sent) await api(`/api/khen-thuong/bth/${l.id}`, { body: { action: "return", reason } }); router.refresh(); } catch (e) { setErr(e as ApiError); router.refresh(); } finally { setBusy(false); }
  };
  const unitWord = site ? "Cụm công trình" : "Khối / phòng ban";
  const cols = 11 + (anyEdit ? 1 : 0);
  // Độ rộng cột (rem): số dòng · STT · Họ tên · Chức danh · Cấp bậc · Đơn vị · Nội dung · Ưu tiên · KPI (công trình) / Xếp hạng (phòng ban) · Phiếu · Ghi chú · Điều chỉnh · [Lưu]
  const w = [2.4, 3, 12, 11, 5, 11, 13, 6.5, 6.5, 9, 9, 14, ...(anyEdit ? [4.5] : [])];
  const letters = Array.from({ length: cols }, (_, i) => String.fromCharCode(65 + i));
  const lim = ls.find((l) => l.limit)?.limit ?? null;
  return (
    <section className="crit-card space-y-3">
      <header className="crit-head !mb-0">
        <div className="min-w-0">
          <h2 className="crit-title">Đề xuất khen thưởng · {site ? `Cấp 1: ${l0.proposer}` : l0.unit}</h2>
          <span className="crit-sub">{l0.period} · {rows.length} người · {site ? `${ls.length} ${unitWord.toLowerCase()}` : `Cấp 1: ${[...new Set(ls.map((l) => l.proposer))].join(", ")}`}</span>
        </div>
        <span className={`badge ml-auto ${ST[st][1]}`}>{label}</span>
        {anyEdit && <button type="button" className="btn btn-sm" disabled={busy} onClick={ret}>Trả lại</button>}
      </header>
      {lim && <LimitBar l={{ ...lim, unit: NO_CAPS }} unitName="" awards={awards} meLabel="Cấp 1" />}
      {ls.filter((l) => l.status === "RETURNED" && l.returnReason).map((l) => <div key={l.id} className="warn text-sm">Đã trả lại{ls.length > 1 ? ` (${site ? l.unit : l.proposer})` : ""}: {l.returnReason}</div>)}
      <ErrorBox error={err} />
      <div className="tbl-wrap"><table className="xl xl-fixed text-sm" style={{ minWidth: `${w.reduce((t, x) => t + x, 0)}rem` }}>
        <colgroup>{w.map((x, i) => <col key={i} style={{ width: `${x}rem` }} />)}</colgroup>
        <thead>
          <tr><th className="xl-n" />{letters.map((c) => <th key={c}>{c}</th>)}</tr>
        </thead>
        <tbody>
          <tr className="xl-title"><td className="xl-n">1</td><td colSpan={cols}>DANH SÁCH CÁ NHÂN ĐƯỢC ĐỀ XUẤT KHEN THƯỞNG</td></tr>
          <tr className="xl-cap"><td className="xl-n">2</td><td colSpan={cols}>{site ? <>Người đánh giá (Cấp 1): <b>{l0.proposer}</b></> : <>Đơn vị: <b>{l0.unit}</b></>} · {l0.period}</td></tr>
          <tr className="xl-h">
            <td className="xl-n">3</td><td>STT</td><td>Họ và tên</td><td>Chức danh</td><td>Cấp bậc</td><td>{site ? "Cụm" : "Người đề xuất"}</td><td>Nội dung khen thưởng</td><td>Ưu tiên<span className="th-sub">Cấp 1</span></td>
            {site ? <td>Điểm KPI<span className="th-sub">BCH đánh giá</span></td> : <td>Xếp hạng<span className="th-sub">Cấp 1</span></td>}
            <td>Phiếu</td><td>Ghi chú<span className="th-sub">BKS / Lãnh đạo</span></td><td>Điều chỉnh ưu tiên<span className="th-sub">kèm lý do</span></td>{anyEdit && <td />}
          </tr>
          {rows.map(({ it, l }, i) => <Row key={it.id} it={it} i={i} unit={site ? l.unit : l.proposer} site={site} edit={canReview && l.status === "SUBMITTED"} saveCol={anyEdit} awards={awards} />)}
          {!rows.length && <tr><td className="xl-n">4</td><td colSpan={cols} className="py-3 text-center text-[var(--shell-muted)]">Cấp 1 chưa chọn CBNV nào.</td></tr>}
        </tbody>
      </table></div>
    </section>
  );
}

function Row({ it, i, unit, site, edit, saveCol, awards }: { it: Item; i: number; unit: string; site: boolean; edit: boolean; saveCol: boolean; awards: AwardOpt[] }) {
  const router = useRouter();
  const [note, setNote] = useState(it.review.note ?? "");
  const [pr, setPr] = useState<string>(it.review.priority ? String(it.review.priority) : "");
  const [reason, setReason] = useState(it.review.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dirty = note !== (it.review.note ?? "") || pr !== (it.review.priority ? String(it.review.priority) : "") || reason !== (it.review.reason ?? "");
  const changed = pr !== "" && Number(pr) !== it.priority;
  const [ok, setOk] = useState(false);
  // Sau khi lưu & tải lại: đồng bộ ô nhập theo dữ liệu đã lưu (tránh nút Lưu sáng mãi)
  useEffect(() => { setNote(it.review.note ?? ""); setPr(it.review.priority ? String(it.review.priority) : ""); setReason(it.review.reason ?? ""); }, [it.review.note, it.review.priority, it.review.reason]);
  const save = async () => {
    if (changed && !reason.trim()) { setErr("Cần ghi lý do điều chỉnh ưu tiên"); return; }
    setBusy(true); setErr(null);
    try { await api(`/api/khen-thuong/${it.id}/duyet`, { body: { note: note || null, priority: changed ? Number(pr) : null, reason: changed ? reason || null : null } }); setOk(true); setTimeout(() => setOk(false), 2500); router.refresh(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const kpiHref = it.sheetId ? `${it.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${it.sheetId}` : null;
  return (
    <tr>
      <td className="xl-n">{i + 4}</td><td className="text-center">{i + 1}</td><td className="font-semibold">{it.name}{it.short && <> <span className="nb-new font-semibold">Chưa đủ 6 tháng</span></>}{it.proposedBy && <span className="nb-by font-normal">Kiêm nhiệm · do <b>{it.proposedBy}</b> đề xuất</span>}</td><td>{it.position}</td><td className="text-center font-semibold">{it.grade || "—"}</td><td className="text-xs">{unit}</td>
      <td>{awardLabel(awards, it.award, it.awardOther)}</td>
      <td className="whitespace-nowrap text-center font-semibold">{it.priority ? `Ưu tiên ${it.priority}` : "—"}</td>
      {site ? <td className="text-center font-semibold tabular-nums">{it.kpi === null ? "—" : it.kpi.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</td> : <td className="text-center">{it.rank ? <span className={`rk rk-${it.rank}`}>{it.rank}</span> : "—"}</td>}
      <td className="text-center"><span className="inline-flex flex-nowrap gap-1"><Link href={`/de-xuat/${it.id}`} className="btn btn-sm no-underline">Đề xuất</Link>{kpiHref && <Link href={kpiHref} className="btn btn-sm no-underline">KPI</Link>}</span></td>
      <td>
        {edit ? (
          <select className="input !py-1 text-sm" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú">
            <option value="">—</option>{NOTES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        ) : note ? <b className={note === "Đồng ý" ? "text-emerald-700" : note === "Không đồng ý" ? "text-red-700" : "text-amber-700"}>{note}</b> : <span className="text-[var(--shell-muted)]">—</span>}
      </td>
      <td>
        {edit ? (
          <div className="space-y-1">
            <select className="input !py-1 text-sm" value={pr} onChange={(e) => setPr(e.target.value)} aria-label="Điều chỉnh ưu tiên">
              {/* Chọn trùng ưu tiên Cấp 1 = giữ nguyên → chỉ liệt kê mức khác với Cấp 1 */}
              <option value="">{it.priority ? `Giữ như Cấp 1 (Ưu tiên ${it.priority})` : "Giữ như Cấp 1"}</option>
              {[1, 2].filter((n) => n !== it.priority).map((n) => <option key={n} value={n}>Ưu tiên {n}</option>)}
            </select>
            {(changed || reason) && <input className="input !py-1 text-sm" value={reason} placeholder="Lý do điều chỉnh (bắt buộc khi đổi)…" onChange={(e) => setReason(e.target.value)} />}
            {err && <div className="text-xs text-red-700">{err}</div>}
          </div>
        ) : <span className="text-xs">{it.review.priority ? <b>Ưu tiên {it.review.priority}</b> : "—"}{it.review.reason && <div className="text-[var(--shell-muted)]">{it.review.reason}</div>}</span>}
      </td>
      {saveCol && <td>{edit && (ok && !dirty ? <span className="text-xs font-semibold text-emerald-700">✓ Đã lưu</span> : <button type="button" className="btn btn-sm btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>)}</td>}
    </tr>
  );
}
