"use client";
/**
 * BTH ĐỀ XUẤT KHEN THƯỞNG (Cấp 1): chọn CBNV → nội dung khen thưởng, Ưu tiên 1 / 2, phiếu đề xuất, phiếu KPI → Gửi BKS.
 * Cột Ghi chú do BKS / Lãnh đạo chọn (Cấp 1 chỉ xem). Không có điểm KPI của BKS.
 */
import { useState } from "react";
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

export function NominationBoard({ units }: { units: BoardUnit[] }) {
  return <>{units.map((u) => <Unit key={`${u.periodId}-${u.type}-${u.id}`} u={u} />)}</>;
}

function Unit({ u }: { u: BoardUnit }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const site = u.type === "SITE";
  const st = u.list?.status ?? "DRAFT";
  const edit = u.open && (st === "DRAFT" || st === "RETURNED");
  const picked = u.members.filter((m) => m.item);
  const rest = u.members.filter((m) => !m.item);
  const room = hasRoom(u.limit, "people") && (["XS", "TOT", "KHAC"] as const).some((k) => hasRoom(u.limit, k));
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setErr(null);
    try { await fn(); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(null); }
  };
  const toggle = (userId: string, on: boolean) => run(`t-${userId}`, () => api("/api/khen-thuong/chon", { body: { periodId: u.periodId, unitType: u.type, unitId: u.id, userId, on } }));
  const save = (id: string, body: object) => run(`s-${id}`, () => api(`/api/khen-thuong/${id}`, { method: "PUT", body }));
  const kpiHref = (m: BoardUnit["members"][number]) => (m.item?.sheetId ? `${m.item.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${m.item.sheetId}` : null);
  const cols = site ? 12 : 11;
  return (
    <section className="crit-card space-y-3">
      <header className="crit-head !mb-0">
        <div className="min-w-0">
          <h2 className="crit-title">Danh sách cá nhân được đề xuất khen thưởng · {u.name}</h2>
          <span className="crit-sub">{u.periodName} · {picked.length} người được đề xuất</span>
        </div>
        <span className={`badge ml-auto ${LIST_ST[st][1]}`}>{LIST_ST[st][0]}</span>
      </header>
      <LimitBar l={u.limit} unitName={u.name} />
      {st === "RETURNED" && u.list?.returnReason && <div className="warn text-sm">BKS / Lãnh đạo trả lại: {u.list.returnReason}</div>}
      <ErrorBox error={err} />
      <div className="tbl-wrap"><table className="tbl text-sm" style={{ minWidth: site ? "94rem" : "86rem" }}>
        <thead>
          <tr>
            <th rowSpan={2} className="w-10">Chọn</th><th rowSpan={2} className="w-10">STT</th><th rowSpan={2}>Họ và tên</th><th rowSpan={2}>Chức danh</th><th rowSpan={2}>Cấp bậc</th>
            <th rowSpan={2}>Nội dung khen thưởng</th><th colSpan={2} className="text-center">Thứ tự ưu tiên</th>
            {site && <th rowSpan={2} className="text-right">Điểm KPI<span className="th-sub">BCH đánh giá</span></th>}
            <th rowSpan={2}>Phiếu đề xuất</th><th rowSpan={2}>Phiếu KPI</th><th rowSpan={2}>Ghi chú<span className="th-sub">BKS / Lãnh đạo</span></th>
          </tr>
          <tr><th className="text-center">Ưu tiên 1</th><th className="text-center">Ưu tiên 2</th></tr>
        </thead>
        <tbody>
          {picked.map((m, i) => {
            const it = m.item!;
            const sb = it.sheetStatus ? EVAL_STATUS[it.sheetStatus as keyof typeof EVAL_STATUS] : null;
            return (
              <tr key={m.userId}>
                <td><input type="checkbox" checked disabled={!edit || !!busy} onChange={() => window.confirm(`Bỏ đề xuất ${m.name}? Phiếu đề xuất và phiếu KPI (chưa nhập) sẽ bị xoá.`) && toggle(m.userId, false)} aria-label={`Bỏ chọn ${m.name}`} /></td>
                <td>{i + 1}</td>
                <td className="font-semibold">{m.name}</td>
                <td>{m.position}{m.title && <div className="text-xs text-[var(--shell-muted)]">{m.title}</div>}</td>
                <td>{m.grade ?? "—"}</td>
                <td>
                  {edit ? (
                    <div className="space-y-1">
                      <select className="input !py-1 text-sm" value={it.award} disabled={!!busy} onChange={(e) => save(it.id, { award: e.target.value })} aria-label="Nội dung khen thưởng">
                        {Object.entries(AWARD).map(([k, v]) => { const full = k !== it.award && !hasRoom(u.limit, k as "XS"); return <option key={k} value={k} disabled={full}>{v}{full ? " (hết suất)" : ""}</option>; })}
                      </select>
                      {it.award === "KHAC" && <input className="input !py-1 text-sm" defaultValue={it.awardOther ?? ""} placeholder="Ghi rõ nội dung…" onBlur={(e) => e.target.value !== (it.awardOther ?? "") && save(it.id, { awardOther: e.target.value })} />}
                    </div>
                  ) : <>{AWARD[it.award as keyof typeof AWARD]}{it.award === "KHAC" && it.awardOther ? `: ${it.awardOther}` : ""}</>}
                </td>
                {[1, 2].map((p) => (
                  <td key={p} className="text-center">
                    <input type="radio" name={`pr-${it.id}`} checked={it.priority === p} disabled={!edit || !!busy} onChange={() => save(it.id, { priority: p })} onClick={() => it.priority === p && edit && save(it.id, { priority: null })} aria-label={`Ưu tiên ${p}`} />
                  </td>
                ))}
                {site && <td className="text-right font-semibold tabular-nums">{fmt(it.kpi)}</td>}
                <td><Link href={`/de-xuat/${it.id}`} className={`btn btn-sm no-underline ${edit && !it.formDone ? "btn-primary" : ""}`}>{it.formDone ? "✓ " : ""}{edit ? (it.formDone ? "Sửa phiếu" : "Điền phiếu") : "Xem phiếu"}</Link></td>
                <td>{kpiHref(m) ? <span className="inline-flex flex-col items-start gap-1"><Link href={kpiHref(m)!} className={`btn btn-sm no-underline ${it.sheetStatus === "DRAFT" || it.sheetStatus === "RETURNED" ? "btn-primary" : ""}`}>{it.sheetStatus === "DRAFT" || it.sheetStatus === "RETURNED" ? "Chấm KPI" : "Xem KPI"}</Link>{sb && <span className={`badge ${sb.cls}`}>{sb.label}</span>}</span> : "—"}</td>
                <td className="text-xs">
                  {it.review.note ? <b className={it.review.note === "Đồng ý" ? "text-emerald-700" : it.review.note === "Không đồng ý" ? "text-red-700" : "text-amber-700"}>{it.review.note}</b> : <span className="text-[var(--shell-muted)]">—</span>}
                  {it.review.priority && <div>Điều chỉnh: Ưu tiên {it.review.priority}</div>}
                  {it.review.reason && <div className="text-[var(--shell-muted)]">{it.review.reason}</div>}
                </td>
              </tr>
            );
          })}
          {!picked.length && <tr><td colSpan={cols} className="py-3 text-center text-[var(--shell-muted)]">Chưa chọn CBNV nào — tick chọn ở danh sách bên dưới.</td></tr>}
        </tbody>
      </table></div>

      {edit && rest.length > 0 && (
        <details className="nom-pick" open={!picked.length}>
          <summary>CBNV được phân công chưa đề xuất ({rest.length}) — {room ? "tick để chọn" : "đã đủ trần BKS đặt, bỏ bớt người mới chọn thêm được"}</summary>
          <ul>
            {rest.map((m) => (
              <li key={m.userId}>
                <label className={m.selectable ? "" : "opacity-60"} title={m.selectable ? undefined : "Chức vụ chưa gắn chức danh KPI — liên hệ quản trị"}>
                  <input type="checkbox" checked={false} disabled={!m.selectable || !room || !!busy} onChange={() => toggle(m.userId, true)} />
                  <span className="font-semibold">{m.name}</span><span className="text-[var(--shell-muted)]"> · {m.position}{m.grade ? ` · ${m.grade}` : ""}</span>
                  {busy === `t-${m.userId}` && <span className="text-xs"> đang tạo phiếu…</span>}
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {u.list && edit && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-xs text-[var(--shell-muted)]">Gửi được khi mỗi người đã có phiếu đề xuất (mục II) và phiếu KPI đã gửi Cấp 2.</span>
          <button type="button" className="btn btn-primary" disabled={!!busy || !picked.length} onClick={() => window.confirm(`Gửi BTH ${u.name} (${picked.length} người) cho Ban Kiểm soát?`) && run("submit", () => api(`/api/khen-thuong/bth/${u.list!.id}`, { body: { action: "submit" } }))}>Gửi BKS</button>
        </div>
      )}
    </section>
  );
}
