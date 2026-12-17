"use client";
import { uiConfirm } from "@/components/dialog";
/**
 * BTH ĐỀ XUẤT KHEN THƯỞNG (Cấp 1): chọn CBNV → nội dung khen thưởng, Ưu tiên 1 / 2, phiếu đề xuất, phiếu KPI → Gửi BKS.
 * Cột Ghi chú do BKS / Lãnh đạo chọn (Cấp 1 chỉ xem). Không có điểm KPI của BKS.
 */
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { EVAL_STATUS } from "@/lib/labels";
import { LimitBar, hasRoom, type LimitView } from "./limits";

export type BoardUnit = {
  type: "SITE" | "BLOCK"; id: string; name: string; limit: LimitView | null; periodId: string; periodName: string; open: boolean;
  list: { id: string; status: string; returnReason: string | null } | null;
  members: {
    userId: string; name: string; position: string; title: string | null; grade: string | null; selectable: boolean;
    item: { id: string; award: string; awardOther: string | null; priority: number | null; sheetId: string | null; sheetType: string; sheetStatus: string | null; kpi: number | null; formDone: boolean; review: { note: string | null; priority: number | null; reason: string | null } } | null;
  }[];
};
const AWARD = { XS: "Hoàn thành xuất sắc nhiệm vụ", TOT: "Hoàn thành tốt nhiệm vụ", KHAC: "Khác" } as const;
const LIST_ST: Record<string, [string, string]> = { DRAFT: ["Đang lập", "bg-slate-100 text-slate-700"], SUBMITTED: ["Đã gửi BKS", "bg-blue-100 text-blue-800"], RETURNED: ["Bị trả lại", "bg-amber-100 text-amber-800"] };
const fmt = (v: number | null) => (v === null ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

type Member = BoardUnit["members"][number];
const SENT = (st: string | null) => !!st && st !== "DRAFT" && st !== "RETURNED";
/** Đủ điều kiện gửi BKS: đã điền phiếu đề xuất + phiếu KPI (nếu có) đã gửi Cấp 2 */
const missing = (m: Member) => {
  const it = m.item!; const out: string[] = [];
  if (it.award === "KHAC" && !it.awardOther?.trim()) out.push("ghi rõ nội dung khen thưởng");
  if (!it.formDone) out.push("phiếu đề xuất");
  if (!SENT(it.sheetStatus)) out.push("gửi phiếu KPI");
  return out;
};

/** Gộp mọi đơn vị bạn phụ trách thành 1 danh sách chung (mỗi đợt 1 khung); máy chủ vẫn lưu BTH theo từng đơn vị */
export function NominationBoard({ units }: { units: BoardUnit[] }) {
  const periods = [...new Map(units.map((u) => [u.periodId, u.periodName])).entries()];
  return <>{periods.map(([pid, name]) => <Board key={pid} periodName={periods.length > 1 ? name : null} units={units.filter((u) => u.periodId === pid)} />)}</>;
}

type Row = { u: BoardUnit; m: Member };
const editable = (u: BoardUnit) => { const st = u.list?.status ?? "DRAFT"; return u.open && (st === "DRAFT" || st === "RETURNED"); };
const roomOf = (u: BoardUnit) => hasRoom(u.limit, "people") && (["XS", "TOT", "KHAC"] as const).some((k) => hasRoom(u.limit, k));

function Board({ units, periodName }: { units: BoardUnit[]; periodName: string | null }) {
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
  const picked = people.filter((r) => r.m.item);
  const shown = useMemo(() => { const k = q.trim().toLowerCase(); return k ? people.filter(({ u, m }) => `${m.name} ${m.position} ${m.grade ?? ""} ${u.name}`.toLowerCase().includes(k)) : people; }, [q, people]);
  const todo = picked.map((r) => ({ r, miss: missing(r.m) })).filter((x) => x.miss.length && editable(x.r.u));
  const returned = units.filter((u) => u.list?.status === "RETURNED" && u.list.returnReason);
  const toSend = units.filter((u) => editable(u) && u.list && u.members.some((m) => m.item));
  const sentAll = picked.length > 0 && !toSend.length && units.every((u) => !u.members.some((m) => m.item) || u.list?.status === "SUBMITTED");

  /** Phản hồi tức thì: đổi trên màn hình ngay, gửi máy chủ theo hàng đợi, xong hết mới tải lại; lỗi thì hoàn lại */
  const [opt, setOpt] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Record<string, { award?: string; priority?: number | null }>>({});
  const [, startRefresh] = useTransition();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inflight = useRef(0);
  const [syncing, setSyncing] = useState(false);
  const enqueue = (fn: () => Promise<unknown>, undo: () => void) => {
    inflight.current++; setSyncing(true); setErr(null);
    queue.current = queue.current.then(fn).catch((e) => { undo(); setErr(e as ApiError); }).finally(() => {
      if (--inflight.current === 0) { setSyncing(false); startRefresh(() => router.refresh()); }
    });
  };
  useEffect(() => {
    setOpt((o) => { const n = { ...o }; for (const { m } of people) if (m.userId in n && n[m.userId] === !!m.item) delete n[m.userId]; return n; });
    setEdits({});
  }, [people]);
  const isOn = (m: Member) => opt[m.userId] ?? !!m.item;
  const toggle = ({ u, m }: Row, on: boolean) => {
    setOpt((o) => ({ ...o, [m.userId]: on }));
    enqueue(() => api("/api/khen-thuong/chon", { body: { periodId: u.periodId, unitType: u.type, unitId: u.id, userId: m.userId, on } }),
      () => setOpt((o) => { const n = { ...o }; delete n[m.userId]; return n; }));
  };
  const save = (id: string, body: { award?: string; priority?: number | null; awardOther?: string }) => {
    const { awardOther, ...vis } = body; void awardOther;
    if (Object.keys(vis).length) setEdits((e) => ({ ...e, [id]: { ...e[id], ...vis } }));
    enqueue(() => api(`/api/khen-thuong/${id}`, { method: "PUT", body }), () => setEdits((e) => { const n = { ...e }; delete n[id]; return n; }));
  };
  const submit = async () => {
    const n = toSend.reduce((a, u) => a + u.members.filter((m) => m.item).length, 0);
    if (!(await uiConfirm(`Gửi danh sách đề xuất (${n} người) cho Ban Kiểm soát?`))) return;
    setBusy(true); setErr(null);
    try { for (const u of toSend) await api(`/api/khen-thuong/bth/${u.list!.id}`, { body: { action: "submit" } }); router.refresh(); }
    catch (e) { setErr(e as ApiError); router.refresh(); } finally { setBusy(false); }
  };
  const kpiHref = (m: Member) => (m.item?.sheetId ? `${m.item.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${m.item.sheetId}` : null);
  const step = !picked.length ? 1 : todo.length ? 2 : 3;
  const STEPS = ["Chọn người", "Hoàn thiện phiếu", "Gửi BKS"];
  const lim = units.find((u) => u.limit)?.limit ?? null;
  const fullUnits = units.filter((u) => editable(u) && !roomOf(u)).map((u) => u.name);
  const st = sentAll ? "SUBMITTED" : returned.length ? "RETURNED" : "DRAFT";

  return (
    <section className="crit-card nb space-y-4">
      <div className="nb-unit">
        <div className="min-w-0">
          <h2 className="crit-title">Đề xuất khen thưởng cá nhân{periodName ? ` · ${periodName}` : ""}</h2>
          <div className="crit-sub">{picked.length} người được đề xuất</div>
        </div>
        <span className={`badge ${LIST_ST[st][1]}`}>{LIST_ST[st][0]}</span>
        {edit && (
          <ol className="nb-steps" aria-label="Các bước">
            {STEPS.map((t, i) => <li key={t} className={i + 1 < step ? "nb-done" : i + 1 === step ? "nb-now" : ""}><b>{i + 1 < step ? "✓" : i + 1}</b>{t}</li>)}
          </ol>
        )}
      </div>
      {lim && <LimitBar l={{ ...lim, unit: { people: null, XS: null, TOT: null, KHAC: null } }} unitName="" />}
      {fullUnits.length > 0 && <div className="warn text-sm">Đã đủ trần BKS đặt: {fullUnits.join(", ")} — bỏ bớt người mới chọn thêm được.</div>}
      {returned.map((u) => <div key={u.id} className="warn text-sm">BKS / Lãnh đạo trả lại{multi ? ` (${u.name})` : ""}: {u.list!.returnReason}</div>)}
      <ErrorBox error={err} />

      {edit && (
        <div className="nb-block">
          <div className="nb-block-h">
            <span className="nb-no">1</span>
            <div className="min-w-0 flex-1"><b>Chọn người đề xuất</b><div className="crit-sub">Bấm tên để chọn / bỏ chọn · {people.filter((r) => isOn(r.m)).length}/{people.length} người{syncing ? <span className="nb-sync"> · đang lưu…</span> : ""}</div></div>
            {people.length > 12 && <input className="input !w-56 !py-1 text-sm" placeholder={multi ? "Tìm tên, chức danh, cụm…" : "Tìm tên, chức danh…"} value={q} onChange={(e) => setQ(e.target.value)} />}
          </div>
          <div className="nb-people">
            {shown.map((r) => {
              const { u, m } = r;
              const on = isOn(m);
              const wait = m.userId in opt && opt[m.userId] !== !!m.item;
              const dis = busy || !editable(u) || (!on && !m.item && (!m.selectable || !roomOf(u)));
              return (
                <button key={m.userId} type="button" className={`nb-person ${on ? "nb-person--on" : ""} ${wait ? "nb-person--wait" : ""}`} disabled={dis} aria-pressed={on}
                  title={!m.selectable ? "Chức vụ chưa gắn chức danh KPI — liên hệ quản trị" : !editable(u) ? "Đã gửi BKS" : on ? "Bấm để bỏ chọn" : "Bấm để chọn"} onClick={() => toggle(r, !on)}>
                  <span className="nb-tick" aria-hidden>{on ? "✓" : "+"}</span>
                  <span className="min-w-0"><span className="nb-person-name">{m.name}</span><span className="nb-person-sub">{m.position}{m.grade ? ` · ${m.grade}` : ""}{multi ? ` · ${u.name}` : ""}</span></span>
                </button>
              );
            })}
            {!shown.length && <span className="text-sm text-[var(--shell-muted)]" style={{ gridColumn: "1 / -1" }}>{people.length ? "Không có người phù hợp." : "Chưa có CBNV nào được phân công cho bạn."}</span>}
          </div>
        </div>
      )}

      {(picked.length > 0 || !edit) && (
        <div className="nb-block">
          <div className="nb-block-h">
            {edit && <span className="nb-no">2</span>}
            <div className="min-w-0 flex-1"><b>Danh sách đề xuất</b><div className="crit-sub">{edit ? "Chọn nội dung khen thưởng, ưu tiên; điền phiếu đề xuất và chấm KPI cho từng người" : "Chỉ xem"}</div></div>
          </div>
          <div className="tbl-wrap"><table className="tbl nb-tbl text-sm" style={{ minWidth: site ? "64rem" : "58rem" }}>
            <thead>
              <tr>
                <th className="w-10">#</th><th>Cá nhân</th><th className="w-64">Nội dung khen thưởng</th><th className="w-28 text-center">Ưu tiên</th>
                {site && <th className="w-20 text-right">Điểm KPI</th>}
                <th className="w-36">Phiếu đề xuất</th><th className="w-36">Phiếu KPI</th><th className="w-40">Ý kiến BKS / LĐ</th>
              </tr>
            </thead>
            <tbody>
              {picked.map(({ u, m }, i) => {
                const it = { ...m.item!, ...edits[m.item!.id] };
                const ed = editable(u);
                const sb = it.sheetStatus ? EVAL_STATUS[it.sheetStatus as keyof typeof EVAL_STATUS] : null;
                const kpiTodo = it.sheetStatus === "DRAFT" || it.sheetStatus === "RETURNED";
                return (
                  <tr key={m.userId}>
                    <td className="text-[var(--shell-muted)]">{i + 1}</td>
                    <td><div className="font-semibold">{m.name}</div><div className="text-xs text-[var(--shell-muted)]">{m.position}{m.grade ? ` · ${m.grade}` : ""}{multi ? ` · ${u.name}` : ""}</div></td>
                    <td>
                      {ed ? (
                        <div className="space-y-1">
                          <select className="input !py-1 text-sm" value={it.award} disabled={busy} onChange={(e) => save(it.id, { award: e.target.value })} aria-label="Nội dung khen thưởng">
                            {Object.entries(AWARD).map(([k, v]) => { const full = k !== it.award && !hasRoom(u.limit, k as "XS"); return <option key={k} value={k} disabled={full}>{v}{full ? " (hết suất)" : ""}</option>; })}
                          </select>
                          {it.award === "KHAC" && <input className="input !py-1 text-sm" defaultValue={it.awardOther ?? ""} placeholder="Ghi rõ nội dung…" onBlur={(e) => e.target.value !== (it.awardOther ?? "") && save(it.id, { awardOther: e.target.value })} />}
                        </div>
                      ) : <>{AWARD[it.award as keyof typeof AWARD]}{it.award === "KHAC" && it.awardOther ? `: ${it.awardOther}` : ""}</>}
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
                    <td>
                      {kpiHref(m) ? <>
                        <Link href={kpiHref(m)!} className={`btn btn-sm no-underline ${kpiTodo && ed ? "btn-primary" : ""}`}>{kpiTodo ? "Chấm KPI" : "Xem"}</Link>
                        {sb && <div className={`nb-state ${SENT(it.sheetStatus) ? "ok" : "todo"}`}>{SENT(it.sheetStatus) ? "✓ " : ""}{sb.label}</div>}
                      </> : <span className="text-[var(--shell-muted)]">—</span>}
                    </td>
                    <td className="text-xs">
                      {it.review.note ? <b className={it.review.note === "Đồng ý" ? "text-emerald-700" : it.review.note === "Không đồng ý" ? "text-red-700" : "text-amber-700"}>{it.review.note}</b> : <span className="text-[var(--shell-muted)]">—</span>}
                      {it.review.priority && <div>Điều chỉnh: Ưu tiên {it.review.priority}</div>}
                      {it.review.reason && <div className="text-[var(--shell-muted)]">{it.review.reason}</div>}
                    </td>
                  </tr>
                );
              })}
              {!picked.length && <tr><td colSpan={site ? 8 : 7} className="py-3 text-center text-[var(--shell-muted)]">Chưa có người được đề xuất.</td></tr>}
            </tbody>
          </table></div>
        </div>
      )}

      {toSend.length > 0 && (
        <div className="nb-block nb-send">
          <span className="nb-no">3</span>
          <div className="min-w-0 flex-1">
            <b>Gửi Ban Kiểm soát</b>
            {todo.length ? <div className="text-sm text-amber-700">Còn {todo.length}/{picked.length} người chưa xong ({todo.slice(0, 5).map((x) => x.r.m.name).join(", ")}{todo.length > 5 ? "…" : ""}) — cần: {[...new Set(todo.flatMap((x) => x.miss))].join(", ")}. Xem ô chữ cam trong danh sách.</div>
              : <div className="text-sm text-emerald-700">✓ Đủ {picked.length}/{picked.length} người — sẵn sàng gửi.</div>}
          </div>
          <button type="button" className="btn btn-primary" disabled={busy || syncing || todo.length > 0} onClick={submit}>{busy ? "Đang gửi…" : "Gửi BKS →"}</button>
        </div>
      )}
    </section>
  );
}
