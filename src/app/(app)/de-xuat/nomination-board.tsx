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

export function NominationBoard({ units }: { units: BoardUnit[] }) {
  const key = (u: BoardUnit) => `${u.periodId}-${u.type}-${u.id}`;
  const multiPeriod = new Set(units.map((u) => u.periodId)).size > 1;
  const first = units.find((u) => u.list?.status === "RETURNED") ?? units.find((u) => u.members.some((m) => m.item)) ?? units[0];
  const [cur, setCur] = useState(key(first));
  const u = units.find((x) => key(x) === cur) ?? first;
  const word = u.type === "SITE" ? "cụm công trình" : "Khối / phòng ban";
  return (
    <section className="crit-card nb space-y-4">
      <header className="crit-head !mb-0">
        <div className="min-w-0">
          <h2 className="crit-title">Đề xuất khen thưởng cá nhân</h2>
          <span className="crit-sub">Bạn phụ trách {units.length} {word}. Chọn đơn vị → làm theo 3 bước.</span>
        </div>
      </header>
      {units.length > 1 && (
        <div className="nb-tabs" role="tablist">
          {units.map((x) => {
            const n = x.members.filter((m) => m.item).length;
            const st = x.list?.status ?? "DRAFT";
            return (
              <button key={key(x)} type="button" role="tab" aria-selected={key(x) === key(u)} className={`nb-tab ${key(x) === key(u) ? "nb-tab--on" : ""} ${n ? "" : "nb-tab--empty"}`} onClick={() => setCur(key(x))}>
                <span className="nb-tab-name">{x.name}{multiPeriod ? <small> · {x.periodName}</small> : null}</span>
                <span className={`nb-tab-n nb-st-${st}`} title={LIST_ST[st][0]}>{n}</span>
              </button>
            );
          })}
        </div>
      )}
      <Unit key={key(u)} u={u} />
    </section>
  );
}

function Unit({ u }: { u: BoardUnit }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [q, setQ] = useState("");
  const site = u.type === "SITE";
  const st = u.list?.status ?? "DRAFT";
  const edit = u.open && (st === "DRAFT" || st === "RETURNED");
  const picked = u.members.filter((m) => m.item);
  const room = hasRoom(u.limit, "people") && (["XS", "TOT", "KHAC"] as const).some((k) => hasRoom(u.limit, k));
  const shown = useMemo(() => { const k = q.trim().toLowerCase(); return k ? u.members.filter((m) => `${m.name} ${m.position} ${m.grade ?? ""}`.toLowerCase().includes(k)) : u.members; }, [q, u.members]);
  const todo = picked.map((m) => ({ m, miss: missing(m) })).filter((x) => x.miss.length);
  const run = async (k: string, fn: () => Promise<unknown>) => {
    setBusy(k); setErr(null);
    try { await fn(); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(null); }
  };
  /** Phản hồi tức thì: đổi trên màn hình ngay, gửi máy chủ theo hàng đợi (tuần tự), xong hết mới tải lại số liệu; lỗi thì hoàn lại */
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
  // Số liệu máy chủ đã khớp → bỏ trạng thái tạm
  useEffect(() => {
    setOpt((o) => { const n = { ...o }; for (const m of u.members) if (m.userId in n && n[m.userId] === !!m.item) delete n[m.userId]; return n; });
    setEdits({});
  }, [u.members]);
  const isOn = (m: Member) => opt[m.userId] ?? !!m.item;
  const toggle = (m: Member, on: boolean) => {
    setOpt((o) => ({ ...o, [m.userId]: on }));
    enqueue(() => api("/api/khen-thuong/chon", { body: { periodId: u.periodId, unitType: u.type, unitId: u.id, userId: m.userId, on } }),
      () => setOpt((o) => { const n = { ...o }; delete n[m.userId]; return n; }));
  };
  const save = (id: string, body: { award?: string; priority?: number | null; awardOther?: string }) => {
    const { awardOther, ...shown } = body; void awardOther;
    if (Object.keys(shown).length) setEdits((e) => ({ ...e, [id]: { ...e[id], ...shown } }));
    enqueue(() => api(`/api/khen-thuong/${id}`, { method: "PUT", body }), () => setEdits((e) => { const n = { ...e }; delete n[id]; return n; }));
  };
  const kpiHref = (m: Member) => (m.item?.sheetId ? `${m.item.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${m.item.sheetId}` : null);
  const step = !picked.length ? 1 : todo.length ? 2 : 3;
  const STEPS = ["Chọn người", "Hoàn thiện phiếu", "Gửi BKS"];

  return (
    <div className="space-y-4">
      <div className="nb-unit">
        <div className="min-w-0">
          <div className="nb-unit-name">{u.name}</div>
          <div className="crit-sub">{u.periodName} · {picked.length} người được đề xuất</div>
        </div>
        <span className={`badge ${LIST_ST[st][1]}`}>{LIST_ST[st][0]}</span>
        {edit && (
          <ol className="nb-steps" aria-label="Các bước">
            {STEPS.map((t, i) => <li key={t} className={i + 1 < step ? "nb-done" : i + 1 === step ? "nb-now" : ""}><b>{i + 1 < step ? "✓" : i + 1}</b>{t}</li>)}
          </ol>
        )}
      </div>
      <LimitBar l={u.limit} unitName={u.name} />
      {st === "RETURNED" && u.list?.returnReason && <div className="warn text-sm">BKS / Lãnh đạo trả lại: {u.list.returnReason}</div>}
      <ErrorBox error={err} />

      {edit && (
        <div className="nb-block">
          <div className="nb-block-h">
            <span className="nb-no">1</span>
            <div className="min-w-0 flex-1"><b>Chọn người đề xuất</b><div className="crit-sub">Bấm tên để chọn / bỏ chọn · {u.members.filter(isOn).length}/{u.members.length} người{!room ? " · đã đủ trần BKS đặt" : ""}{syncing ? <span className="nb-sync"> · đang lưu…</span> : ""}</div></div>
            {u.members.length > 12 && <input className="input !w-56 !py-1 text-sm" placeholder="Tìm tên, chức danh…" value={q} onChange={(e) => setQ(e.target.value)} />}
          </div>
          <div className="nb-people">
            {shown.map((m) => {
              const on = isOn(m);
              const wait = m.userId in opt && opt[m.userId] !== !!m.item;
              const dis = busy === "submit" || (!on && !m.item && (!m.selectable || !room));
              return (
                <button key={m.userId} type="button" className={`nb-person ${on ? "nb-person--on" : ""} ${wait ? "nb-person--wait" : ""}`} disabled={dis} aria-pressed={on}
                  title={!m.selectable ? "Chức vụ chưa gắn chức danh KPI — liên hệ quản trị" : on ? "Bấm để bỏ chọn" : "Bấm để chọn"} onClick={() => toggle(m, !on)}>
                  <span className="nb-tick" aria-hidden>{on ? "✓" : "+"}</span>
                  <span className="min-w-0"><span className="nb-person-name">{m.name}</span><span className="nb-person-sub">{m.position}{m.grade ? ` · ${m.grade}` : ""}</span></span>
                </button>
              );
            })}
            {!shown.length && <span className="text-sm text-[var(--shell-muted)]" style={{ gridColumn: "1 / -1" }}>{u.members.length ? "Không có người phù hợp." : "Chưa có CBNV nào được phân công cho đơn vị này."}</span>}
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
              {picked.map((m, i) => {
                const it = { ...m.item!, ...edits[m.item!.id] };
                const sb = it.sheetStatus ? EVAL_STATUS[it.sheetStatus as keyof typeof EVAL_STATUS] : null;
                const kpiTodo = it.sheetStatus === "DRAFT" || it.sheetStatus === "RETURNED";
                return (
                  <tr key={m.userId}>
                    <td className="text-[var(--shell-muted)]">{i + 1}</td>
                    <td><div className="font-semibold">{m.name}</div><div className="text-xs text-[var(--shell-muted)]">{m.position}{m.grade ? ` · ${m.grade}` : ""}</div></td>
                    <td>
                      {edit ? (
                        <div className="space-y-1">
                          <select className="input !py-1 text-sm" value={it.award} disabled={busy === "submit"} onChange={(e) => save(it.id, { award: e.target.value })} aria-label="Nội dung khen thưởng">
                            {Object.entries(AWARD).map(([k, v]) => { const full = k !== it.award && !hasRoom(u.limit, k as "XS"); return <option key={k} value={k} disabled={full}>{v}{full ? " (hết suất)" : ""}</option>; })}
                          </select>
                          {it.award === "KHAC" && <input className="input !py-1 text-sm" defaultValue={it.awardOther ?? ""} placeholder="Ghi rõ nội dung…" onBlur={(e) => e.target.value !== (it.awardOther ?? "") && save(it.id, { awardOther: e.target.value })} />}
                        </div>
                      ) : <>{AWARD[it.award as keyof typeof AWARD]}{it.award === "KHAC" && it.awardOther ? `: ${it.awardOther}` : ""}</>}
                    </td>
                    <td className="text-center">
                      {edit ? (
                        <span className="nb-seg" role="group" aria-label="Thứ tự ưu tiên">
                          {[1, 2].map((p) => <button key={p} type="button" disabled={busy === "submit"} aria-pressed={it.priority === p} className={it.priority === p ? "on" : ""} onClick={() => save(it.id, { priority: it.priority === p ? null : p })}>{p}</button>)}
                        </span>
                      ) : it.priority ? <b>Ưu tiên {it.priority}</b> : <span className="text-[var(--shell-muted)]">—</span>}
                    </td>
                    {site && <td className="text-right font-semibold tabular-nums">{fmt(it.kpi)}</td>}
                    <td>
                      <Link href={`/de-xuat/${it.id}`} className={`btn btn-sm no-underline ${edit && !it.formDone ? "btn-primary" : ""}`}>{edit ? (it.formDone ? "Sửa" : "Điền phiếu") : "Xem"}</Link>
                      <div className={`nb-state ${it.formDone ? "ok" : "todo"}`}>{it.formDone ? "✓ Đã điền" : "Chưa điền"}</div>
                    </td>
                    <td>
                      {kpiHref(m) ? <>
                        <Link href={kpiHref(m)!} className={`btn btn-sm no-underline ${kpiTodo && edit ? "btn-primary" : ""}`}>{kpiTodo ? "Chấm KPI" : "Xem"}</Link>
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

      {u.list && edit && picked.length > 0 && (
        <div className="nb-block nb-send">
          <span className="nb-no">3</span>
          <div className="min-w-0 flex-1">
            <b>Gửi Ban Kiểm soát</b>
            {todo.length ? <div className="text-sm text-amber-700">Còn {todo.length}/{picked.length} người chưa xong ({todo.slice(0, 5).map((x) => x.m.name).join(", ")}{todo.length > 5 ? "…" : ""}) — cần: {[...new Set(todo.flatMap((x) => x.miss))].join(", ")}. Xem ô chữ cam trong danh sách.</div>
              : <div className="text-sm text-emerald-700">✓ Đủ {picked.length}/{picked.length} người — sẵn sàng gửi.</div>}
          </div>
          <button type="button" className="btn btn-primary" disabled={!!busy || syncing || todo.length > 0} onClick={async () => (await uiConfirm(`Gửi danh sách ${u.name} (${picked.length} người) cho Ban Kiểm soát?`)) && run("submit", () => api(`/api/khen-thuong/bth/${u.list!.id}`, { body: { action: "submit" } }))}>Gửi BKS →</button>
        </div>
      )}
    </div>
  );
}
