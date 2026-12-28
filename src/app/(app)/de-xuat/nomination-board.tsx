"use client";
import { uiAlert, uiConfirm } from "@/components/dialog";
/**
 * BTH ĐỀ XUẤT KHEN THƯỞNG (Cấp 1): chọn CBNV → nội dung khen thưởng, Ưu tiên 1 / 2, phiếu đề xuất, phiếu KPI → Gửi BKS.
 * Cột Ghi chú do BKS / Lãnh đạo chọn (Cấp 1 chỉ xem). Không có điểm KPI của BKS.
 */
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { EVAL_STATUS } from "@/lib/labels";
import { RangeQuota, fullAward, fullFor, ruleText, type LimitView, type Pick } from "./limits";
import { gradeCmp } from "./review-board";
import { PdfAttach, type PdfInfo } from "@/components/pdf-attach";
import { awardChoices, awardLabel, awardNeedsText, awardOf, isOther, shortAward, tenureOk, TENURE_HINT, type AwardOpt } from "./awards";

export type BoardUnit = {
  type: "SITE" | "BLOCK"; id: string; name: string; limit: LimitView | null; periodId: string; periodName: string; open: boolean;
  /** Công trình: bản in BTH (PDF) đính kèm — bắt buộc trước khi gửi BKS */ pdf?: { refId: string; file: PdfInfo | null; stale: boolean; required: boolean } | null;
  /** Người mình đang đề xuất giải khác trong cả đợt (mọi cụm + Phòng/Ban) */ others?: { userId: string; name: string; award: string }[];
  list: { id: string; status: string; returnReason: string | null } | null;
  members: {
    userId: string; name: string; position: string; title: string | null; grade: string | null; selectable: boolean; /** chưa đủ 6 tháng */ short?: boolean;
    item: { /** kiêm nhiệm: do Cấp 1 khác đề xuất — chỉ người đó gỡ được (không hiện tên) */ byOther?: boolean; id: string; award: string; awardOther: string | null; priority: number | null; rank: number; sheetId: string | null; sheetType: string; sheetStatus: string | null; kpi: number | null; formDone: boolean; review: { note: string | null; priority: number | null; reason: string | null }; final?: { note: string | null; priority: number | null; reason: string | null } } | null;
  }[];
};
const LIST_ST: Record<string, [string, string]> = { DRAFT: ["Đang lập", "bg-slate-100 text-slate-700"], SUBMITTED: ["Đã gửi · chờ BKS duyệt", "bg-blue-100 text-blue-800"], PENDING_FINAL: ["BKS đã duyệt · chờ Lãnh đạo chốt", "bg-indigo-100 text-indigo-800"], FINALIZED: ["Lãnh đạo đã chốt", "bg-emerald-100 text-emerald-800"], RETURNED: ["Bị trả lại", "bg-amber-100 text-amber-800"] };
const fmt = (v: number | null) => (v === null ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

type Member = BoardUnit["members"][number];
const SENT = (st: string | null) => !!st && st !== "DRAFT" && st !== "RETURNED";
/** Đủ điều kiện gửi BKS: đã điền phiếu đề xuất + phiếu KPI (nếu có) đã gửi Cấp 2 */
const missing = (m: Member, awards: AwardOpt[]) => {
  const it = m.item!; const out: string[] = [];
  if (!it.award) out.push("chọn danh hiệu");
  if (awardNeedsText(awards, it.award) && !it.awardOther?.trim()) out.push("ghi rõ nội dung khen thưởng");
  if (!it.formDone) out.push("phiếu đề xuất");
  if (it.award && !tenureOk(awardOf(awards, it.award), !!m.short)) out.push("đổi danh hiệu (điều kiện 6 tháng)");
  if (it.sheetType === "BCH" && !m.short && !SENT(it.sheetStatus)) out.push("gửi phiếu KPI"); // Phòng/Ban, chưa đủ 6 tháng: chỉ phiếu đề xuất
  return out;
};

/** Gộp mọi đơn vị bạn phụ trách thành 1 danh sách chung (mỗi đợt 1 khung); máy chủ vẫn lưu BTH theo từng đơn vị */
export function NominationBoard({ units, awards }: { units: BoardUnit[]; awards: AwardOpt[] }) {
  const periods = [...new Map(units.map((u) => [u.periodId, u.periodName])).entries()];
  return <>{periods.map(([pid, name]) => <Board key={pid} awards={awards} periodName={periods.length > 1 ? name : null} units={units.filter((u) => u.periodId === pid)} />)}</>;
}

type Row = { u: BoardUnit; m: Member };
const editable = (u: BoardUnit) => { const st = u.list?.status ?? "DRAFT"; return u.open && (st === "DRAFT" || st === "RETURNED"); };

function Board({ units, periodName, awards }: { units: BoardUnit[]; periodName: string | null; awards: AwardOpt[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [q, setQ] = useState("");
  const site = units[0].type === "SITE";
  const multi = units.length > 1;
  const edit = units.some(editable);
  /** Mỗi người 1 thẻ: đã đề xuất ở đơn vị nào thì lấy đơn vị đó, chưa thì đơn vị đầu tiên chọn được */
  const people = useMemo(() => {
    const by = new Map<string, Row>();
    for (const u of units) for (const m of u.members) {
      const cur = by.get(m.userId);
      if (!cur || (!cur.m.item && (m.item || (!editable(cur.u) && editable(u)) || (!cur.m.selectable && m.selectable)))) by.set(m.userId, { u, m });
    }
    return [...by.values()];
  }, [units]);
  const picked = people.filter((r) => r.m.item).sort((a, b) => gradeCmp(a.m.grade, b.m.grade) || a.m.position.localeCompare(b.m.position, "vi") || a.m.name.localeCompare(b.m.name, "vi"));
  const shown = useMemo(() => { const k = q.trim().toLowerCase(); return k ? people.filter(({ u, m }) => `${m.name} ${m.position} ${m.grade ?? ""} ${u.name}`.toLowerCase().includes(k)) : people; }, [q, people]);
  const todo = picked.map((r) => ({ r, miss: missing(r.m, awards) })).filter((x) => x.miss.length && editable(x.r.u));
  const [openG, setOpenG] = useState<Set<string>>(new Set());
  const sentUnits = units.filter((u) => ["SUBMITTED", "PENDING_FINAL", "FINALIZED"].includes(u.list?.status ?? ""));
  const returned = units.filter((u) => u.list?.status === "RETURNED" && u.list.returnReason);
  const toSend = units.filter((u) => editable(u) && u.list && u.members.some((m) => m.item));
  const sentAll = picked.length > 0 && !toSend.length && units.every((u) => !u.members.some((m) => m.item) || ["SUBMITTED", "PENDING_FINAL", "FINALIZED"].includes(u.list?.status ?? ""));

  /** Phản hồi tức thì: đổi trên màn hình ngay, gửi máy chủ theo hàng đợi, xong hết mới tải lại; lỗi thì hoàn lại */
  const [opt, setOpt] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Record<string, { award?: string; priority?: number | null }>>({});
  // Sắp theo xếp hạng Cấp 1 (1, 2, 3…): Phòng/Ban trong từng đơn vị · Công trình chung mọi cụm của mình
  const byRank = [...picked].sort((a, b) => (site ? 0 : a.u.name.localeCompare(b.u.name, "vi")) || a.m.item!.rank - b.m.item!.rank);
  const unitN = (u: BoardUnit) => (site ? units : [u]).reduce((t, x) => t + x.members.filter((m) => m.item).length, 0);
  /** Hạng của người ở cụm đã gửi BKS: giữ nguyên, không chọn được */
  const heldRank = new Set(site ? units.filter((u) => !editable(u)).flatMap((u) => u.members.flatMap((m) => (m.item ? [m.item.rank] : []))) : []);
  const [, startRefresh] = useTransition();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inflight = useRef(0);
  const [syncing, setSyncing] = useState(false);
  const enqueue = (fn: () => Promise<unknown>, undo: () => void, who = "") => {
    inflight.current++; setSyncing(true); setErr(null);
    queue.current = queue.current.then(fn).catch((e) => { undo(); setErr(e as ApiError); void uiAlert(`${who ? `${who}: ` : ""}${(e as Error).message || "Chưa lưu được — thử lại"}`); }) // báo ngay giữa màn hình, không để lỗi nằm khuất đầu trang
.finally(() => {
      if (--inflight.current === 0) { setSyncing(false); startRefresh(() => router.refresh()); }
    });
  };
  useEffect(() => {
    setOpt((o) => { const n = { ...o }; for (const { m } of people) if (m.userId in n && n[m.userId] === !!m.item) delete n[m.userId]; return n; });
    setEdits({});
  }, [people]);
  const isOn = (m: Member) => opt[m.userId] ?? !!m.item;
  /** Cấp bậc: so tự nhiên (2D < 3A < 4A < 5); chưa có cấp bậc xếp cuối */
  const gcmp = (a: string | null, b: string | null) => (a && b ? a.localeCompare(b, "vi", { numeric: true }) : a ? -1 : b ? 1 : 0);
  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of shown) { const k = r.m.position || "Chưa có chức danh"; m.set(k, [...(m.get(k) ?? []), r]); }
    return [...m.entries()].map(([position, rows]) => {
      const grades = [...new Set(rows.map((r) => r.m.grade).filter((x): x is string => !!x))].sort(gcmp);
      return { key: position, position, grade: grades.join(", ") || null, top: grades[0] ?? null, rows: [...rows].sort((a, b) => gcmp(a.m.grade, b.m.grade) || a.m.name.localeCompare(b.m.name, "vi")) };
    }).sort((a, b) => gcmp(a.top, b.top) || a.position.localeCompare(b.position, "vi"));
  }, [shown]);
  const chosen = people.filter((r) => isOn(r.m)).sort((a, b) => gcmp(a.m.grade, b.m.grade) || a.m.position.localeCompare(b.m.position, "vi") || a.m.name.localeCompare(b.m.name, "vi"));
  const toggle = ({ u, m }: Row, on: boolean) => {
    setOpt((o) => ({ ...o, [m.userId]: on }));
    const body = { periodId: u.periodId, unitType: u.type, unitId: u.id, userId: m.userId, on };
    // Bỏ người đã nhập số liệu phiếu đánh giá: hỏi xác nhận rồi xoá phiếu cùng số liệu
    enqueue(() => api("/api/khen-thuong/chon", { body }).catch(async (e: ApiError) => {
      if (!on && (e.details as { confirmWithdraw?: boolean } | undefined)?.confirmWithdraw && await uiConfirm(`${m.name}: ${e.message}`, { danger: true, ok: "Xoá phiếu và bỏ đề xuất" })) return api("/api/khen-thuong/chon", { body: { ...body, force: true } });
      throw e;
    }),
      () => setOpt((o) => { const n = { ...o }; delete n[m.userId]; return n; }), m.name);
  };
  const save = (id: string, body: { award?: string; priority?: number | null; awardOther?: string; rank?: number }) => {
    const { awardOther, ...vis } = body; void awardOther;
    if (Object.keys(vis).length) setEdits((e) => ({ ...e, [id]: { ...e[id], ...vis } }));
    enqueue(() => api(`/api/khen-thuong/${id}`, { method: "PUT", body }), () => setEdits((e) => { const n = { ...e }; delete n[id]; return n; }));
  };
  const pdf0 = units[0].pdf ?? null;
  const [upPdf, setUpPdf] = useState<PdfInfo | null>(null); // vừa tải lên, chưa làm mới trang
  const pdf = upPdf ?? pdf0?.file ?? null;
  const needPdf = !!pdf0?.required && !pdf;
  const submit = async () => {
    const n = toSend.reduce((a, u) => a + u.members.filter((m) => m.item).length, 0);
    if (!(await uiConfirm(`Gửi danh sách đề xuất (${n} người) cho Ban Kiểm soát?`))) return;
    setBusy(true); setErr(null);
    try { for (const u of toSend) await api(`/api/khen-thuong/bth/${u.list!.id}`, { body: { action: "submit" } }); router.refresh(); }
    catch (e) { setErr(e as ApiError); router.refresh(); } finally { setBusy(false); }
  };
  const kpiHref = (m: Member) => (m.item?.sheetId ? `${m.item.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${m.item.sheetId}` : null);
  const step = !picked.length ? 1 : todo.length ? 2 : 3;
  const [cur, setCur] = useState<1 | 2 | 3>(() => (sentAll ? 3 : (step as 1 | 2 | 3)));
  const go = (n: 1 | 2 | 3) => { setCur(n); setTimeout(() => document.getElementById("nb-top")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); };
  const doneN = picked.length - todo.length;
  const cnt = (k: string) => picked.filter((r) => (edits[r.m.item!.id]?.award ?? r.m.item!.award) === k).length;
  const WZ = [
    { n: 1 as const, t: "Chọn cá nhân đề xuất", s: `${chosen.length}/${people.length} người`, done: picked.length > 0 },
    { n: 2 as const, t: site ? "Điền thông tin đề xuất · KPI · BTH" : "Điền phiếu đề xuất · BTH", s: picked.length ? `${doneN}/${picked.length} người hoàn thành` : "Chưa có người", done: picked.length > 0 && !todo.length },
    { n: 3 as const, t: "Chuyển thông tin đến BKS", s: sentAll ? "Đã chuyển thành công" : toSend.length ? "Chưa gửi" : "—", done: sentAll },
  ];
  const lim = units.find((u) => u.limit)?.limit ?? null;
  const picks: Pick[] = chosen.map((r) => ({ userId: r.m.userId, grade: r.m.grade, award: (r.m.item ? edits[r.m.item.id]?.award ?? r.m.item.award : "") ?? "" }));
  /** Khung Đã chọn: nhóm theo giải — "Chưa chọn giải" lên đầu (còn dôi dư, cần phân bổ), rồi từng giải theo danh mục; mỗi giải 1 màu */
  const AW_COLORS = ["#7c3aed", "#2563eb", "#0d9488", "#db2777", "#0891b2", "#4f46e5", "#65a30d", "#be185d"]; // tránh vàng / cam (màu của "Chưa chọn giải")
  const colorOf = (code: string) => { const i = awards.findIndex((a) => a.code === code); return i < 0 ? "#64748b" : AW_COLORS[i % AW_COLORS.length]; };
  const awardNow = (r: Row) => (r.m.item ? edits[r.m.item.id]?.award ?? r.m.item.award : "") || "";
  /** Suất giải khác: 1 người / 1 giải cho mỗi Cấp 1 trong cả đợt — người đang giữ (gồm người ở trang Công trình / Phòng Ban kia) */
  const here = new Set(people.map((r) => r.m.userId));
  const holders = [...picked.filter((r) => isOther(awardNow(r))).map((r) => ({ userId: r.m.userId, name: r.m.name, award: awardNow(r) })), ...(units[0].others ?? []).filter((x) => !here.has(x.userId))];
  const takenBy = (self: string) => holders.find((x) => x.userId !== self) ?? null;
  const hasOther = awards.some((a) => a.active && isOther(a.code));
  /** Chỉ còn giải khác để chọn (chưa đủ 6 tháng) mà suất đã có người giữ → không chọn thêm */
  const noSlot = (m: Member) => !!takenBy(m.userId) && !awards.some((a) => a.active && !isOther(a.code) && tenureOk(a, !!m.short));
  const selGroups = (() => {
    const order = ["", ...awards.map((a) => a.code)];
    const by = new Map<string, Row[]>();
    for (const r of chosen) { const k = awardNow(r); by.set(k, [...(by.get(k) ?? []), r]); }
    for (const k of by.keys()) if (!order.includes(k)) order.push(k);
    let no = 0;
    return order.filter((k) => by.get(k)?.length).map((k) => ({ code: k, name: k ? awards.find((a) => a.code === k)?.name ?? k : "Chưa chọn giải", color: k ? colorOf(k) : "#d97706", rows: by.get(k)!.map((r) => ({ r, no: ++no, award: k })) }));
  })();
  const fullUnits = units.filter((u) => editable(u) && fullFor(u.limit, null, picks)?.r.grades === null).map((u) => u.name);
  // Đã gửi hết: bước chung = bước chậm nhất của các BTH (chờ BKS → chờ Lãnh đạo → đã chốt)
  const ls = units.filter((u) => u.members.some((m) => m.item)).map((u) => u.list?.status ?? "");
  const st = sentAll ? (ls.every((x) => x === "FINALIZED") ? "FINALIZED" : ls.every((x) => x !== "SUBMITTED") ? "PENDING_FINAL" : "SUBMITTED") : returned.length ? "RETURNED" : "DRAFT";

  return (
    <section className="crit-card nb space-y-4">
      <div className="nb-unit">
        <div className="min-w-0">
          <h2 className="crit-title">Đề xuất khen thưởng cá nhân{periodName ? ` · ${periodName}` : ""}</h2>
          <div className="crit-sub">{picked.length} người được đề xuất</div>
        </div>
        <span className={`badge ${LIST_ST[st][1]}`}>{LIST_ST[st][0]}</span>
      </div>
      <ol className="nb-wz" id="nb-top" aria-label="Các bước đề xuất">
        {WZ.map((w, i) => (
          <li key={w.n} className={`${cur === w.n ? "on" : ""} ${w.done ? "done" : ""}`}>
            <button type="button" onClick={() => go(w.n)} aria-current={cur === w.n ? "step" : undefined}>
              <span className="nb-wz-no">{w.done && cur !== w.n ? "✓" : w.n}</span>
              <span className="min-w-0"><span className="nb-wz-k">Bước {w.n}</span><span className="nb-wz-t">{w.t}</span><span className="nb-wz-s">{w.s}</span></span>
            </button>
            {i < WZ.length - 1 && <span className="nb-wz-line" aria-hidden />}
          </li>
        ))}
      </ol>
      {fullUnits.length > 0 && <div className="warn text-sm">Đã đủ trần BKS đặt: {fullUnits.join(", ")} — bỏ bớt người mới chọn thêm được.</div>}
      {cur === 1 && edit && sentUnits.length > 0 && <div className="warn text-sm"><b>Đã gửi BKS: {sentUnits.map((u) => u.name).join(", ")}</b> — người thuộc {site ? "các cụm" : "các đơn vị"} này không chọn thêm được. Cần bổ sung thì đề nghị BKS bấm <b>Trả lại Cấp 1</b>.</div>}
      {returned.map((u) => <div key={u.id} className="warn text-sm">BKS / Lãnh đạo trả lại{multi ? ` (${u.name})` : ""}: {u.list!.returnReason}</div>)}
      {edit && cur === 2 && hasOther && holders.length < 2 && <div className="nb-other"><b>Giải khác {holders.length}/1</b> — {holders.length ? <>đã dành cho <b>{holders[0].name}</b> ({awardLabel(awards, holders[0].award)}). Muốn đổi người thì đổi giải của người này trước.</> : <>bạn được đề xuất 1 người duy nhất cho 1 trong các giải: {awards.filter((a) => a.active && isOther(a.code)).map((a) => a.name).join(" · ")}.</>}</div>}
      {edit && holders.length > 1 && <div className="warn text-sm"><b>Giải khác đang chọn {holders.length} người, chỉ được 1:</b> {holders.map((x) => `${x.name} (${awardLabel(awards, x.award)})`).join(" · ")}. Giữ lại 1 người, những người còn lại đổi giải hoặc bỏ khỏi danh sách rồi mới gửi BKS được.</div>}
      <ErrorBox error={err} />

      {cur === 1 && !edit && <div className="nb-empty">Danh sách đã gửi BKS hoặc đợt đã đóng — xem ở Bước 2.</div>}
      {cur === 1 && edit && (
        <div className="nb-block">
          <div className="nb-block-h">
            <span className="nb-no">1</span>
            <div className="min-w-0 flex-1"><b>Chọn người đề xuất</b><div className="crit-sub">Mở chức danh ở khung trái → bấm tên để đưa sang khung phải · {chosen.length}/{people.length} người</div></div>
            {people.length > 8 && <input className="input !w-56 !py-1 text-sm" placeholder={multi ? "Tìm tên, chức danh, cụm…" : "Tìm tên, chức danh…"} value={q} onChange={(e) => setQ(e.target.value)} />}
          </div>
          {/* Giới hạn chọn (BKS đặt) — dải ngang trên 2 khung, kèm hướng dẫn đọc */}
          <RangeQuota l={lim} picks={picks} awards={awards} unit={!multi} unitName={multi ? undefined : units[0].name} other={hasOther ? holders : null} />
          <div className="nb-dual">
            <div className="nb-pane">
              <div className="nb-pane-h"><span className="nb-pane-ic" aria-hidden>☰</span><span className="nb-pane-t">Danh sách đề xuất</span><span className="nb-pane-s">Theo cấp bậc · chức danh — bấm tên để chọn</span><span className="nb-count">{people.length - chosen.length}</span></div>
              <div className="nb-pane-b">
                {groups.map((g) => {
                  const rest = g.rows.filter((r) => !isOn(r.m));
                  const open = !!q.trim() || openG.has(g.key);
                  return (
                    <div key={g.key} className={`nb-grp ${open ? "nb-grp--open" : ""}`}>
                      <button type="button" className="nb-grp-h" onClick={() => setOpenG((x) => { const n = new Set(x); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })} aria-expanded={open}>
                        <span className="nb-caret" aria-hidden>{open ? "▼" : "▶"}</span>
                        <span className="nb-grp-name">{g.position}</span>
                        {g.grade && <span className="nb-grade">{g.grade}</span>}
                        <span className="nb-grp-n">{rest.length}/{g.rows.length}</span>
                      </button>
                      {open && (
                        <ul className="nb-list">
                          {rest.map((r) => {
                            const rf = fullFor(r.u.limit, r.m.grade, picks);
                            const full = !!rf;
                            // Lý do không chọn được — hiện ngay cạnh tên (không chỉ khi rê chuột)
                            const why = !r.u.open ? "Đợt đã đóng" : !editable(r.u) ? "Cụm đã gửi BKS" : !r.m.selectable ? "Chưa gắn chức danh KPI" : full ? "Đủ giới hạn BKS đặt" : noSlot(r.m) ? "Đã dùng suất giải khác" : null;
                            const dis = busy || !!why;
                            return (
                              <li key={r.m.userId}>
                                <button type="button" disabled={dis} onClick={() => toggle(r, true)}
                                  title={!editable(r.u) ? "Danh sách của đơn vị này đã gửi BKS — BKS trả lại mới thêm được người" : !r.m.selectable ? "Chức vụ chưa gắn chức danh KPI — liên hệ quản trị" : rf ? `Đã đủ giới hạn BKS đặt: ${ruleText(rf.r, awards)} — tối đa ${rf.r.max} người` : noSlot(r.m) ? `Chưa đủ 6 tháng chỉ được giải khác — suất này đã dành cho ${takenBy(r.m.userId)!.name}` : "Thêm vào danh sách đề xuất"}>
                                  <span className="nb-name">{r.m.name}</span>{multi && <span className="nb-unit-tag">{r.u.name}</span>}{why ? <span className="nb-why">{site ? why : why.replace("Cụm", "Đơn vị")}</span> : <span className="nb-add" aria-hidden>＋</span>}
                                </button>
                              </li>
                            );
                          })}
                          {!rest.length && <li className="nb-empty">Đã chọn hết</li>}
                        </ul>
                      )}
                    </div>
                  );
                })}
                {!groups.length && <div className="nb-empty">{people.length ? "Không có người phù hợp." : "Chưa có CBNV nào được phân công cho bạn."}</div>}
              </div>
            </div>
            <div className="nb-pane nb-pane--sel">
              <div className="nb-pane-h"><span className="nb-pane-t">Đã chọn đề xuất</span><span className="nb-pane-s">{syncing ? "Đang lưu…" : "Bấm × để bỏ"}</span><span className="nb-count">{chosen.length}</span></div>
              <div className="nb-pane-b">
                <div className="nb-sel-main">
                {chosen.length ? (
                  <div className="nb-sel-groups">
                    {selGroups.map((g) => (
                      <div key={g.code || "_none"} className={`nb-sg ${g.code ? "" : "nb-sg--none"}`} style={{ "--ac": g.color } as React.CSSProperties}>
                        <div className="nb-sg-h"><span className="nb-sg-dot" aria-hidden /><span className="nb-sg-t">{g.name}</span><span className="nb-sg-n">{g.rows.length}</span>{!g.code && <span className="nb-sg-hint">chọn giải ở ô bên phải tên</span>}</div>
                        <ol className="nb-list nb-list--sel">
                          {g.rows.map(({ r, no, award }) => {
                            const wait = r.m.userId in opt && opt[r.m.userId] !== !!r.m.item;
                            const it = r.m.item;
                            return (
                              <li key={r.m.userId} className={wait ? "nb-wait" : ""}>
                                <span className="nb-idx">{no}</span>
                                <span className="min-w-0 flex-1"><span className="nb-name">{r.m.name}</span><span className="nb-sub">{r.m.position}{r.m.grade ? ` · ${r.m.grade}` : ""}{multi ? ` · ${r.u.name}` : ""}{r.m.short && <> · <span className="nb-new">Chưa đủ 6 tháng</span></>}</span></span>
                                {it && !wait && editable(r.u) ? (
                                  <select title={award ? awards.find((a) => a.code === award)?.name : "Chưa chọn giải"} className={`nb-aw ${award ? "" : "nb-aw--none"}`} style={{ "--ac": colorOf(award) } as React.CSSProperties} value={award} disabled={busy} onChange={(e) => save(it.id, { award: e.target.value })} aria-label={`Giải của ${r.m.name}`}>
                                    {!award && <option value="" disabled>Chọn giải…</option>}
                                    {awardChoices(awards, award).map((a) => {
                                      const full = a.code !== award && !!fullAward(r.u.limit, r.m.grade, a.code, picks, r.m.userId);
                                      const no6 = !tenureOk(a, !!r.m.short);
                                      const tk = a.code !== award && isOther(a.code) ? takenBy(r.m.userId) : null;
                                      return <option key={a.code} value={a.code} disabled={full || !a.active || no6 || !!tk}>{shortAward(a)}{no6 && a.tenure && a.tenure !== "ALL" ? ` (${TENURE_HINT[a.tenure]})` : tk ? ` (đã chọn ${tk.name})` : full ? " (hết suất)" : ""}</option>;
                                    })}
                                  </select>
                                ) : award ? <span className="nb-aw nb-aw--ro" style={{ "--ac": colorOf(award) } as React.CSSProperties}>{(() => { const a = awards.find((x) => x.code === award); return a ? shortAward(a) : award; })()}</span> : null}
                                {editable(r.u) && (r.m.item?.byOther
                                  ? <button type="button" className="nb-del" disabled title="Kiêm nhiệm — chỉ người đề xuất gỡ được khỏi BTH" aria-label={`Không gỡ được ${r.m.name}`}>🔒</button>
                                  : <button type="button" className="nb-del" disabled={busy} title="Bỏ khỏi danh sách đề xuất" aria-label={`Bỏ ${r.m.name}`} onClick={() => toggle(r, false)}>×</button>)}
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    ))}
                  </div>
                ) : <div className="nb-empty">Chưa chọn ai — bấm tên ở khung bên trái.</div>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {cur === 2 && !picked.length && <div className="nb-empty">Chưa có người được đề xuất — quay lại Bước 1 để chọn.</div>}
      {cur === 2 && picked.length > 0 && (
        <div className="nb-block">
          <div className="nb-block-h">
            {edit && <span className="nb-no">2</span>}
            <div className="min-w-0 flex-1"><b>Danh sách đề xuất</b><div className="crit-sub">{edit ? (site ? "Xếp hạng 1, 2, 3… chung mọi cụm (hạng 1 = xứng đáng nhất), chọn nội dung khen thưởng, ưu tiên; điền phiếu đề xuất và chấm KPI cho từng người" : "Xếp hạng 1, 2, 3… (hạng 1 = xứng đáng nhất), chọn nội dung khen thưởng, ưu tiên; điền phiếu đề xuất cho từng người") : "Chỉ xem"}</div></div>
          </div>
          <div className="tbl-wrap"><table className="tbl nb-tbl text-sm" style={{ minWidth: site ? "70rem" : "58rem" }}>
            <thead>
              <tr>
                <th className="w-24 text-center" title="Cấp 1 xếp thứ tự trong BTH — khi điều chỉnh số lượng sẽ lấy theo hạng, xét thêm ưu tiên">Xếp hạng</th><th>Cá nhân</th><th className="w-64">Nội dung khen thưởng</th><th className="w-28 text-center">Ưu tiên</th>
                {site && <th className="w-20 text-right">Điểm KPI</th>}
                <th className="w-36">Phiếu đề xuất</th>{site && <th className="w-36">Phiếu KPI</th>}<th className="w-40">Ý kiến BKS / LĐ</th>
              </tr>
            </thead>
            <tbody>
              {byRank.map(({ u, m }) => {
                const it = { ...m.item!, ...edits[m.item!.id] };
                const ed = editable(u);
                const sb = it.sheetStatus ? EVAL_STATUS[it.sheetStatus as keyof typeof EVAL_STATUS] : null;
                const kpiTodo = it.sheetStatus === "DRAFT" || it.sheetStatus === "RETURNED";
                return (
                  <tr key={m.userId}>
                    <td className="text-center">
                      {ed ? (
                        <span className="rk-wrap"><select className={`rk rk-${it.rank}`} value={it.rank} disabled={busy} onChange={(e) => save(it.id, { rank: Number(e.target.value) })} aria-label="Xếp hạng" title="Đổi hạng — người khác tự dồn theo">
                          {Array.from({ length: unitN(u) }, (_, k) => <option key={k} value={k + 1} disabled={heldRank.has(k + 1)}>{k + 1}</option>)}
                        </select></span>
                      ) : <span className={`rk rk-${it.rank}`}>{it.rank}</span>}
                    </td>
                    <td><div className="font-semibold">{m.name}</div><div className="text-xs text-[var(--shell-muted)]">{m.position}{m.grade ? ` · ${m.grade}` : ""}{multi ? ` · ${u.name}` : ""}</div>{m.short && <span className="nb-new">Chưa đủ 6 tháng</span>}</td>
                    <td>
                      {ed ? (
                        <div className="space-y-1">
                          <select className={`input !py-1 text-sm ${it.award ? "" : "nb-need"}`} value={it.award} disabled={busy} onChange={(e) => save(it.id, { award: e.target.value })} aria-label="Nội dung khen thưởng">
                            {!it.award && <option value="" disabled>— Chọn danh hiệu —</option>}
                            {awardChoices(awards, it.award).map((a) => {
                              const full = a.code !== it.award && !!fullAward(u.limit, m.grade, a.code, picks, m.userId);
                              const no = !tenureOk(a, !!m.short); // điều kiện đủ / chưa đủ 6 tháng
                              const tk = a.code !== it.award && isOther(a.code) ? takenBy(m.userId) : null;
                              return <option key={a.code} value={a.code} disabled={full || !a.active || no || !!tk}>{a.name}{no && a.tenure && a.tenure !== "ALL" ? ` (${TENURE_HINT[a.tenure]})` : tk ? ` (đã chọn ${tk.name})` : full ? " (hết suất)" : !a.active ? " (đã ẩn)" : ""}</option>;
                            })}
                          </select>
                          {awardNeedsText(awards, it.award) && <input className="input !py-1 text-sm" defaultValue={it.awardOther ?? ""} placeholder="Ghi rõ nội dung…" onBlur={(e) => e.target.value !== (it.awardOther ?? "") && save(it.id, { awardOther: e.target.value })} />}
                        </div>
                      ) : <>{awardLabel(awards, it.award, it.awardOther)}</>}
                    </td>
                    <td className="text-center">
                      {ed ? (
                        <span className="nb-seg" role="group" aria-label="Thứ tự ưu tiên">
                          {[1, 2].map((p) => <button key={p} type="button" disabled={busy} aria-pressed={it.priority === p} className={it.priority === p ? "on" : ""} onClick={() => save(it.id, { priority: it.priority === p ? null : p })}>{p}</button>)}
                        </span>
                      ) : it.priority ? <b>Ưu tiên {it.priority}</b> : <span className="text-[var(--shell-muted)]">—</span>}
                    </td>
                    {site && <td className="text-right font-semibold tabular-nums">{fmt(it.kpi)}</td>}
                    <td>
                      <Link href={`/de-xuat/${it.id}`} className={`btn btn-sm no-underline ${ed && !it.formDone ? "btn-primary" : ""}`}>{ed ? (it.formDone ? "Sửa" : "Điền phiếu") : "Xem"}</Link>
                      <div className={`nb-state ${it.formDone ? "ok" : "todo"}`}>{it.formDone ? "✓ Đã điền" : "Chưa điền"}</div>
                    </td>
                    {site && <td>
                      {kpiHref(m) ? <>
                        <Link href={kpiHref(m)!} className={`btn btn-sm no-underline ${kpiTodo && ed ? "btn-primary" : ""}`}>{kpiTodo ? "Chấm KPI" : "Xem"}</Link>
                        {sb && <div className={`nb-state ${SENT(it.sheetStatus) ? "ok" : "todo"}`}>{SENT(it.sheetStatus) ? "✓ " : ""}{sb.label}</div>}
                      </> : <span className="text-[var(--shell-muted)]">{m.short ? "Không cần (chưa đủ 6 tháng)" : "—"}</span>}
                    </td>}
                    <td className="text-xs">
                      {([["BKS", it.review], ["Lãnh đạo", it.final]] as const).filter(([, o]) => o?.note || o?.priority).map(([who, o]) => (
                        <div key={who} className="mb-1">
                          <span className="text-[var(--shell-muted)]">{who}: </span><b className={o!.note === "Đồng ý" ? "text-emerald-700" : o!.note === "Không đồng ý" ? "text-red-700" : "text-amber-700"}>{o!.note ?? "—"}</b>
                          {o!.priority && <div>Điều chỉnh: Ưu tiên {o!.priority}</div>}
                          {o!.reason && <div className="text-[var(--shell-muted)]">{o!.reason}</div>}
                        </div>
                      ))}
                      {!it.review.note && !it.review.priority && !it.final?.note && <span className="text-[var(--shell-muted)]">—</span>}
                    </td>
                  </tr>
                );
              })}
              {!picked.length && <tr><td colSpan={site ? 8 : 6} className="py-3 text-center text-[var(--shell-muted)]">Chưa có người được đề xuất.</td></tr>}
            </tbody>
          </table></div>
        </div>
      )}

      {cur === 3 && pdf0 && picked.length > 0 && (
        <div className="nb-block space-y-2">
          <div><b>Tài liệu đính kèm (PDF){pdf0.required && !sentAll && <span className="text-red-600"> *</span>}</b><div className="crit-sub">{sentAll ? "Biên bản họp Hội đồng xét thi đua khen thưởng của cụm công trình · đã gửi kèm Ban Kiểm soát" : "Biên bản họp Hội đồng xét thi đua khen thưởng của cụm công trình · bắt buộc trước khi gửi BKS · 1 tệp chung cho mọi cụm của bạn"}</div></div>
          <PdfAttach kind="BTH_SITE" refId={pdf0.refId} file={pdf} canEdit={!sentAll && edit} stale={!upPdf && pdf0.stale} onDone={(f) => { setUpPdf(f); router.refresh(); }} />
        </div>
      )}

      {cur === 3 && (
        sentAll ? (
          <div className="nb-done-box">
            <div className="nb-done-ic" aria-hidden>✓</div>
            <div><b>Đã chuyển thông tin thành công đến Ban Kiểm soát</b><div className="text-sm">{picked.length} người được đề xuất · Ban Kiểm soát đang xem xét. Khi BKS / Lãnh đạo có ý kiến, xem cột “Ý kiến BKS / LĐ” ở Bước 2.</div></div>
          </div>
        ) : (
          <div className="nb-block nb-send">
            <span className="nb-no">3</span>
            <div className="min-w-0 flex-1 space-y-1">
              <b>Chuyển thông tin đến Ban Kiểm soát</b>
              <div className="nb-sum"><span><b>{picked.length}</b> người</span>{awards.filter((a) => a.active || cnt(a.code) > 0).map((a) => <span key={a.code}>{a.short} <b>{cnt(a.code)}</b></span>)}<span>Hoàn thành <b>{doneN}/{picked.length}</b></span></div>
              {!picked.length ? <div className="text-sm text-amber-700">Chưa có người được đề xuất.</div>
                : todo.length ? <div className="text-sm text-amber-700">Còn {todo.length} người chưa xong ({todo.slice(0, 5).map((x) => x.r.m.name).join(", ")}{todo.length > 5 ? "…" : ""}) — cần: {[...new Set(todo.flatMap((x) => x.miss))].join(", ")}. <button type="button" className="underline" onClick={() => go(2)}>Về Bước 2</button></div>
                : needPdf ? <div className="text-sm text-amber-700">Đã đủ {picked.length}/{picked.length} người — còn thiếu <b>tài liệu đính kèm (PDF)</b> ở khung trên.</div>
                : <div className="text-sm text-emerald-700">✓ Đủ {picked.length}/{picked.length} người — sẵn sàng gửi.</div>}
            </div>
            <button type="button" className="btn btn-primary" disabled={busy || syncing || !toSend.length || todo.length > 0 || needPdf} title={needPdf ? "Cần tài liệu đính kèm (PDF) trước khi gửi" : undefined} onClick={submit}>{busy ? "Đang gửi…" : "Gửi BKS →"}</button>
          </div>
        )
      )}

      <div className="nb-nav">
        {cur > 1 ? <button type="button" className="btn" onClick={() => go((cur - 1) as 1 | 2)}>← Quay lại</button> : <span />}
        {cur < 3 && <button type="button" className="btn btn-primary" disabled={cur === 1 && !picked.length && !chosen.length} onClick={() => go((cur + 1) as 2 | 3)}>Tiếp theo: Bước {cur + 1} →</button>}
      </div>
    </section>
  );
}
