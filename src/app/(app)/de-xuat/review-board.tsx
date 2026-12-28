"use client";
import { uiConfirm, uiPrompt } from "@/components/dialog";
/** BKS / Lãnh đạo xem BTH dạng bảng tính (cả khi Cấp 1 đang lập) và duyệt BTH đã gửi đề xuất khen thưởng: Ghi chú (Đồng ý / Không đồng ý / Xem xét lại), điều chỉnh ưu tiên kèm lý do, trả lại kèm lý do */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { LimitBar, NO_CAPS, type LimitView } from "./limits";
import type { PdfInfo } from "@/components/pdf-attach";
import { awardLabel, type AwardOpt } from "./awards";

type Item = { /** kiêm nhiệm: Cấp 1 đề xuất (khác người lập BTH này) */ proposedBy?: string | null; /** chưa đủ 6 tháng */ short?: boolean; id: string; name: string; position: string; grade: string; award: string; awardOther: string | null; priority: number | null; /** xếp hạng Cấp 1 trong BTH (null = Cấp 1 chưa xếp) */ rank?: number | null; sheetId: string | null; sheetType: string; kpi: number | null; review: Op; /** Cấp 3 – Lãnh đạo */ final?: Op };
type Op = { note: string | null; priority: number | null; reason: string | null };
type Lv = { l2: boolean; l3: boolean; /** BKS / quản trị đợt: chọn & xoá người khỏi BTH */ purge?: boolean };
export type ReviewList = { id: string; limit: LimitView | null; status: string; returnReason: string | null; period: string; unit: string; proposer: string; /** đợt đã công bố */ published?: boolean; /** bản in BTH công trình */ pdf?: PdfInfo | null; items: Item[] };
const NOTES = ["Đồng ý", "Không đồng ý", "Xem xét lại"];
/** Cấp bậc so tự nhiên (2D < 3A < 3B < 4A < 5); chưa có xếp cuối */
export const gradeCmp = (a: string | null | undefined, b: string | null | undefined) => (a && b ? a.localeCompare(b, "vi", { numeric: true }) : a ? -1 : b ? 1 : 0);

/** Gộp BTH: công trình theo người đánh giá Cấp 1 (cột Cụm) · văn phòng theo Ban (cột Người đề xuất); máy chủ vẫn lưu theo từng đơn vị */
export function ReviewBoard({ lists, site, lv, awards }: { lists: ReviewList[]; site: boolean; lv: Lv; awards: AwardOpt[] }) {
  if (!lists.length) return null;
  const groups = new Map<string, ReviewList[]>();
  for (const l of lists) { const k = `${l.period}\u0000${site ? l.proposer : l.unit}`; groups.set(k, [...(groups.get(k) ?? []), l]); }
  const entries = [...groups.entries()];
  if (entries.length === 1) return <GroupCard ls={entries[0][1]} site={site} lv={lv} awards={awards} />;
  return <PickBoard entries={entries} site={site} lv={lv} awards={awards} />;
}

/** Nhiều BTH: chọn theo người đánh giá Cấp 1 (công trình) / Ban (văn phòng) → hiện bảng của mục đã chọn */
function PickBoard({ entries, site, lv, awards }: { entries: [string, ReviewList[]][]; site: boolean; lv: Lv; awards: AwardOpt[] }) {
  // Bước chung của nhóm = bước chậm nhất trong các BTH đã gửi
  const stOf = (ls: ReviewList[]) => { const s = ls.map((l) => l.status); return s.includes("SUBMITTED") ? "SUBMITTED" : s.includes("PENDING_FINAL") ? "PENDING_FINAL" : s.includes("RETURNED") ? "RETURNED" : s.every((x) => x === "FINALIZED") ? "FINALIZED" : "DRAFT"; };
  const mine = (ls: ReviewList[]) => { const st = stOf(ls); return (st === "SUBMITTED" && lv.l2) || (st === "PENDING_FINAL" && lv.l3); };
  const first = entries.find(([, ls]) => mine(ls))?.[0] ?? entries[0][0];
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
      <GroupCard key={sel[0]} ls={sel[1]} site={site} lv={lv} awards={awards} />
    </>
  );
}

const ST: Record<string, [string, string]> = { DRAFT: ["Đang lập · Cấp 1 chưa gửi", "bg-slate-100 text-slate-700"], SUBMITTED: ["Cấp 2 · chờ BKS duyệt", "bg-blue-100 text-blue-800"], PENDING_FINAL: ["Cấp 3 · chờ Lãnh đạo chốt", "bg-indigo-100 text-indigo-800"], FINALIZED: ["Lãnh đạo đã chốt", "bg-emerald-100 text-emerald-800"], RETURNED: ["Đã trả lại Cấp 1", "bg-amber-100 text-amber-800"] };
const ORDER = ["DRAFT", "RETURNED", "SUBMITTED", "PENDING_FINAL", "FINALIZED"];
const NOTE_CLS = (n: string) => (n === "Đồng ý" ? "text-emerald-700" : n === "Không đồng ý" ? "text-red-700" : "text-amber-700");

function GroupCard({ ls, site, lv, awards }: { ls: ReviewList[]; site: boolean; lv: Lv; awards: AwardOpt[] }) {
  const router = useRouter();
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [busy, setBusy] = useState(false);
  const l0 = ls[0];
  const atL2 = ls.filter((l) => l.status === "SUBMITTED"), atL3 = ls.filter((l) => l.status === "PENDING_FINAL");
  const fin = ls.filter((l) => l.status === "FINALIZED");
  const myL2 = lv.l2 && atL2.length > 0, myL3 = lv.l3 && atL3.length > 0;
  const anyEdit = myL2 || myL3;
  const sentN = ls.filter((l) => ORDER.indexOf(l.status) >= 2).length;
  const st = [...ls.map((l) => l.status)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).find((x) => x !== "DRAFT") ?? "DRAFT";
  const label = sentN && sentN < ls.length ? `Đã gửi ${sentN}/${ls.length} đơn vị` : ST[st]?.[0] ?? st;
  // Theo xếp hạng Cấp 1 (1, 2, 3…); Công trình chưa xếp hạng: theo cấp bậc (2D → 3A → 3B → 4A → 5), chức danh, họ tên
  const rows = ls.flatMap((l) => l.items.map((it) => ({ it, l }))).sort((a, b) => site ? (a.it.rank ?? 1e9) - (b.it.rank ?? 1e9) || gradeCmp(a.it.grade, b.it.grade) || a.it.position.localeCompare(b.it.position, "vi") || a.it.name.localeCompare(b.it.name, "vi") : a.l.proposer.localeCompare(b.l.proposer, "vi") || (a.it.rank ?? 0) - (b.it.rank ?? 0));
  const who = site ? `cho ${l0.proposer}` : `của ${l0.unit}`;
  const run = async (targets: ReviewList[], body: Record<string, string>) => {
    setBusy(true); setErr(null);
    try { for (const l of targets) await api(`/api/khen-thuong/bth/${l.id}`, { body }); router.refresh(); } catch (e) { setErr(e as ApiError); router.refresh(); } finally { setBusy(false); }
  };
  const ret = async (targets: ReviewList[], to: string) => {
    const reason = await uiPrompt(`Trả lại danh sách đề xuất ${who} về ${to}\n\nLý do trả lại:`);
    if (reason === null || !reason.trim()) return;
    await run(targets, { action: "return", reason });
  };
  const forward = async () => {
    const miss = atL2.flatMap((l) => l.items).filter((i) => !i.review.note).length;
    if (miss) { setErr(new Error(`Còn ${miss} người chưa có ý kiến BKS — chọn ý kiến và bấm Lưu từng dòng trước khi chuyển Lãnh đạo`)); return; }
    if (await uiConfirm(`Chuyển danh sách đề xuất ${who} lên Ban Lãnh đạo (Cấp 3)?`)) await run(atL2, { action: "forward" });
  };
  const finalize = async () => {
    const miss = atL3.flatMap((l) => l.items).filter((i) => !i.final?.note).length;
    if (await uiConfirm(`Chốt danh sách đề xuất ${who}?${miss ? `\n\n${miss} người chưa có ý kiến Lãnh đạo sẽ lấy theo ý kiến BKS.` : ""}`)) await run(atL3, { action: "finalize" });
  };
  const unitWord = site ? "Cụm công trình" : "Khối / phòng ban";
  const cols = (site ? 12 : 11) + (anyEdit ? 1 : 0);
  // Độ rộng cột (rem): số dòng · STT · Họ tên · Chức danh · Cấp bậc · Đơn vị · Nội dung · Ưu tiên · Xếp hạng · [Điểm KPI: Công trình] · Phiếu · Cấp 2 BKS · Cấp 3 Lãnh đạo · [Lưu]
  const w = [2.2, lv.purge ? 3.8 : 2.6, 10.5, 8, 4.5, 8, 10.5, 6, 6, ...(site ? [6] : []), site ? 9.5 : 7, 12.5, 12.5, ...(anyEdit ? [4.8] : [])]; // Công trình: 2 nút Đề xuất + KPI
  const letters = Array.from({ length: cols }, (_, i) => String.fromCharCode(65 + i));
  const lim = ls.find((l) => l.limit)?.limit ?? null;
  const canPurge = !!lv.purge;
  const [pick, setPick] = useState<Set<string>>(new Set());
  const purge = async () => {
    const sel = rows.filter((r) => pick.has(r.it.id));
    if (!sel.length) { setErr(new Error("Tích chọn ít nhất 1 người ở cột STT.")); return; }
    if (!(await uiConfirm(`Xoá ${sel.length} người khỏi BTH (${sel.map((r) => r.it.name).join(", ")})? Xoá cả phiếu đề xuất, xếp hạng, ý kiến BKS / Lãnh đạo${sel.some((r) => r.it.sheetId) ? " và PHIẾU KPI đã chấm (kể cả phần của người chấm kiêm nhiệm)" : ""} — Cấp 1 chọn lại từ đầu.`, { danger: true, ok: "Xoá đề xuất" }))) return;
    const reason = await uiPrompt("Lý do xoá (lưu vào nhật ký):");
    if (!reason?.trim()) return;
    setBusy(true); setErr(null);
    try { await api("/api/khen-thuong/xoa", { body: { ids: sel.map((r) => r.it.id), reason } }); setPick(new Set()); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  return (
    <section className="crit-card space-y-3">
      <header className="crit-head !mb-0 flex-wrap gap-2">
        <div className="min-w-0">
          <h2 className="crit-title">Đề xuất khen thưởng · {site ? `Cấp 1: ${l0.proposer}` : l0.unit}</h2>
          <span className="crit-sub">{l0.period} · {rows.length} người · {site ? `${ls.length} ${unitWord.toLowerCase()}` : `Cấp 1: ${[...new Set(ls.map((l) => l.proposer))].join(", ")}`}</span>
        </div>
        {site && (l0.pdf ? <a href={`/api/dinh-kem/${l0.pdf.id}`} target="_blank" rel="noopener" className="btn btn-sm ml-auto no-underline" title={`${l0.pdf.fileName} · ${l0.pdf.by}`}>📄 Tài liệu đính kèm</a> : <span className="ml-auto text-xs text-[var(--shell-muted)]">Chưa có tài liệu đính kèm</span>)}
        <span className={`badge ${site ? "" : "ml-auto"} ${ST[st]?.[1] ?? ""}`}>{label}</span>
        {myL2 && <><button type="button" className="btn btn-sm" disabled={busy} onClick={() => ret(atL2, "Cấp 1")}>Trả lại Cấp 1</button><button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={forward}>Chuyển Lãnh đạo →</button></>}
        {myL3 && <><button type="button" className="btn btn-sm" disabled={busy} onClick={() => ret(atL3, "Ban Kiểm soát")}>Trả lại BKS</button><button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={finalize}>✓ Chốt danh sách</button></>}
        {lv.l3 && !myL2 && !myL3 && fin.length > 0 && !fin.some((l) => l.published) && <button type="button" className="btn btn-sm" disabled={busy} title="Chốt nhầm: đưa về bước Lãnh đạo, giữ nguyên ý kiến" onClick={() => ret(fin, "bước Lãnh đạo (mở lại)")}>↺ Mở lại</button>}
      </header>
      {anyEdit && <div className="rb-step text-sm">{myL2 ? <><b>Bước Cấp 2 · Ban Kiểm soát:</b> chọn ý kiến (và điều chỉnh ưu tiên nếu cần) cho từng người → <b>Lưu</b> → <b>Chuyển Lãnh đạo</b>.</> : <><b>Bước Cấp 3 · Ban Lãnh đạo:</b> xem ý kiến BKS, ghi ý kiến của Lãnh đạo nếu khác → <b>Lưu</b> → <b>Chốt danh sách</b> (người không ghi = theo BKS).</>}</div>}
      {lim && <LimitBar l={{ ...lim, unit: NO_CAPS }} unitName="" awards={awards} meLabel="Cấp 1" />}
      {ls.filter((l) => (l.status === "RETURNED" || l.status === "SUBMITTED") && l.returnReason).map((l) => <div key={l.id} className="warn text-sm">{l.status === "RETURNED" ? "Đã trả lại Cấp 1" : "Lãnh đạo trả lại BKS"}{ls.length > 1 ? ` (${site ? l.unit : l.proposer})` : ""}: {l.returnReason!.replace(/^Lãnh đạo trả lại: /, "")}</div>)}
      <ErrorBox error={err} />
      {canPurge && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" checked={pick.size === rows.length} onChange={(e) => setPick(e.target.checked ? new Set(rows.map((r) => r.it.id)) : new Set())} /> Chọn tất cả</label>
          <button type="button" className="btn btn-sm btn-danger" disabled={busy || !pick.size} onClick={purge}>{busy ? "Đang xoá…" : `Xoá đề xuất đã chọn${pick.size ? ` (${pick.size})` : ""}`}</button>
          <span className="text-xs text-[var(--shell-muted)]">Xoá để Cấp 1 đề xuất lại từ đầu · có lưu nhật ký</span>
        </div>
      )}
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
            <td>Xếp hạng<span className="th-sub">Cấp 1</span></td>{site && <td>Điểm KPI<span className="th-sub">BCH đánh giá</span></td>}
            <td>Phiếu</td><td>Cấp 2 · BKS<span className="th-sub">ý kiến · điều chỉnh ưu tiên</span></td><td>Cấp 3 · Lãnh đạo<span className="th-sub">ý kiến · điều chỉnh ưu tiên</span></td>{anyEdit && <td />}
          </tr>
          {rows.map(({ it, l }, i) => <Row key={it.id} pick={canPurge ? { on: pick.has(it.id), set: (v: boolean) => setPick((p) => { const n = new Set(p); if (v) n.add(it.id); else n.delete(it.id); return n; }) } : undefined} it={it} i={i} unit={site ? l.unit : l.proposer} site={site} edit={l.status === "SUBMITTED" && lv.l2 ? "review" : l.status === "PENDING_FINAL" && lv.l3 ? "final" : null} saveCol={anyEdit} awards={awards} />)}
          {!rows.length && <tr><td className="xl-n">4</td><td colSpan={cols} className="py-3 text-center text-[var(--shell-muted)]">Cấp 1 chưa chọn CBNV nào.</td></tr>}
        </tbody>
      </table></div>
    </section>
  );
}

/** Ý kiến 1 cấp (chỉ xem) */
function OpView({ o }: { o?: Op | null }) {
  if (!o?.note && !o?.priority) return <span className="text-[var(--shell-muted)]">—</span>;
  return <div className="text-xs leading-snug">{o.note && <b className={`text-sm ${NOTE_CLS(o.note)}`}>{o.note}</b>}{o.priority && <div>→ <b>Ưu tiên {o.priority}</b></div>}{o.reason && <div className="text-[var(--shell-muted)]">{o.reason}</div>}</div>;
}

function Row({ it, i, unit, site, edit, saveCol, awards, pick }: { pick?: { on: boolean; set: (v: boolean) => void }; it: Item; i: number; unit: string; site: boolean; edit: "review" | "final" | null; saveCol: boolean; awards: AwardOpt[] }) {
  const router = useRouter();
  const cur: Op = (edit === "final" ? it.final : it.review) ?? { note: null, priority: null, reason: null };
  /** Mức so sánh: Cấp 2 so với Cấp 1; Cấp 3 so với ưu tiên sau BKS */
  const base = edit === "final" ? it.review.priority ?? it.priority : it.priority;
  const baseLabel = edit === "final" ? (it.review.priority ? "BKS" : "Cấp 1") : "Cấp 1";
  const [note, setNote] = useState(cur.note ?? "");
  const [pr, setPr] = useState<string>(cur.priority ? String(cur.priority) : "");
  const [reason, setReason] = useState(cur.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const dirty = note !== (cur.note ?? "") || pr !== (cur.priority ? String(cur.priority) : "") || reason !== (cur.reason ?? "");
  const changed = pr !== "" && Number(pr) !== base;
  // Sau khi lưu & tải lại: đồng bộ ô nhập theo dữ liệu đã lưu (tránh nút Lưu sáng mãi)
  useEffect(() => { setNote(cur.note ?? ""); setPr(cur.priority ? String(cur.priority) : ""); setReason(cur.reason ?? ""); }, [cur.note, cur.priority, cur.reason]);
  const save = async () => {
    if (changed && !reason.trim()) { setErr("Cần ghi lý do điều chỉnh ưu tiên"); return; }
    setBusy(true); setErr(null);
    try { await api(`/api/khen-thuong/${it.id}/duyet`, { body: { note: note || null, priority: changed ? Number(pr) : null, reason: changed ? reason || null : null } }); setOk(true); setTimeout(() => setOk(false), 2500); router.refresh(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const kpiHref = it.sheetId ? `${it.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${it.sheetId}` : null;
  const editor = (
    <div className="space-y-1">
      <select className="input !py-1 text-sm" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ý kiến">
        <option value="">— Ý kiến —</option>{NOTES.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <select className="input !py-1 text-sm" value={pr} onChange={(e) => setPr(e.target.value)} aria-label="Điều chỉnh ưu tiên">
        {/* Chọn trùng mức trước = giữ nguyên → chỉ liệt kê mức khác */}
        <option value="">{base ? `Giữ Ưu tiên ${base} (${baseLabel})` : `Giữ như ${baseLabel}`}</option>
        {[1, 2].filter((n) => n !== base).map((n) => <option key={n} value={n}>Ưu tiên {n}</option>)}
      </select>
      {(changed || reason) && <input className="input !py-1 text-sm" value={reason} placeholder="Lý do điều chỉnh (bắt buộc)…" onChange={(e) => setReason(e.target.value)} />}
      {err && <div className="text-xs text-red-700">{err}</div>}
    </div>
  );
  return (
    <tr>
      <td className="xl-n">{i + 4}</td><td className="text-center">{pick ? <label className="inline-flex items-center gap-1"><input type="checkbox" checked={pick.on} onChange={(e) => pick.set(e.target.checked)} aria-label={`Chọn ${it.name}`} />{i + 1}</label> : i + 1}</td><td className="font-semibold">{it.name}{it.short && <> <span className="nb-new font-semibold">Chưa đủ 6 tháng</span></>}{it.proposedBy && <span className="nb-by font-normal">Kiêm nhiệm · do <b>{it.proposedBy}</b> đề xuất</span>}</td><td>{it.position}</td><td className="text-center font-semibold">{it.grade || "—"}</td><td className="text-xs">{unit}</td>
      <td>{awardLabel(awards, it.award, it.awardOther)}</td>
      <td className="whitespace-nowrap text-center font-semibold">{it.priority ? `Ưu tiên ${it.priority}` : "—"}</td>
      <td className="text-center">{it.rank ? <span className={`rk rk-${it.rank}`}>{it.rank}</span> : <span className="text-[var(--shell-muted)]" title="Cấp 1 chưa xếp hạng">—</span>}</td>
      {site && <td className="text-center font-semibold tabular-nums">{it.kpi === null ? "—" : it.kpi.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</td>}
      <td className="text-center"><span className="inline-flex flex-nowrap gap-1"><Link href={`/de-xuat/${it.id}`} className="btn btn-sm no-underline">Đề xuất</Link>{kpiHref && <Link href={kpiHref} className="btn btn-sm no-underline">KPI</Link>}</span></td>
      <td>{edit === "review" ? editor : <OpView o={it.review} />}</td>
      <td>{edit === "final" ? editor : <OpView o={it.final} />}</td>
      {saveCol && <td>{edit && (ok && !dirty ? <span className="text-xs font-semibold text-emerald-700">✓ Đã lưu</span> : <button type="button" className="btn btn-sm btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>)}</td>}
    </tr>
  );
}
