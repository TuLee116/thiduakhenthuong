"use client";
import { NominationSample } from "./sample";
import { uiConfirm } from "@/components/dialog";
/** PHIẾU ĐỀ XUẤT KHEN THƯỞNG CÁ NHÂN (mẫu "Phiếu đề xuất khen thưởng") — điền trên hệ thống, chuyển người ngay trong phiếu */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { Hero, accentOf } from "../../bao-cao/visual";
import { awardChoices, awardNeedsText, tenureOk, TENURE_HINT, isOther, type AwardOpt } from "../awards";

type Form = { seniority: string; reason: string; achievements: { content: string; result: string; evidence: string; note: string }[]; strengths: string; weaknesses: string; conditions: boolean[]; headComment: string };
type View = {
  id: string; listStatus: string; returnReason: string | null; period: { id: string; name: string }; unitType: "SITE" | "BLOCK"; unit: string;
  person: { name: string; position: string; grade: string; /** chưa đủ 6 tháng */ short?: boolean }; award: string; /** người khác đang giữ suất giải khác của mình */ otherBy?: string | null; awardOther: string | null; priority: number | null; form: Form;
  sheetId: string | null; sheetType: string; kpi: number | null; review: { note: string | null; priority: number | null; reason: string | null }; canEdit: boolean;
  peers: { id: string; name: string; position: string }[];
};
const CONDITIONS = ["Đã ký HĐLĐ chính thức, có thâm niên từ 1 năm trở lên", "Không bị kỷ luật, biên bản xử phạt trong năm", "Không gây thiệt hại tài chính, pháp lý cho Công ty", "Không vi phạm trung thực, đạo đức", "CBQL: đạt “Chuẩn Thủ lĩnh – Vững Quy trình”"];
const emptyRow = () => ({ content: "", result: "", evidence: "", note: "" });

export default function NominationForm({ view, awards }: { view: View; awards: AwardOpt[] }) {
  const router = useRouter();
  const ro = !view.canEdit;
  const [f, setF] = useState<Form>({ ...view.form, achievements: view.form.achievements.length ? view.form.achievements : [emptyRow(), emptyRow(), emptyRow()] });
  const [award, setAward] = useState(view.award);
  const [awardOther, setAwardOther] = useState(view.awardOther ?? "");
  const [priority, setPriority] = useState<number | null>(view.priority);
  const [saved, setSaved] = useState(JSON.stringify({ f, award, awardOther, priority }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const dirty = JSON.stringify({ f, award, awardOther, priority }) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      await api(`/api/khen-thuong/${view.id}`, { method: "PUT", body: { award: award || undefined, awardOther: awardOther || null, priority, form: { ...f, achievements: f.achievements.filter((r) => r.content || r.result || r.evidence || r.note) } } });
      setSaved(JSON.stringify({ f, award, awardOther, priority })); setMsg("Đã lưu"); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const i = view.peers.findIndex((p) => p.id === view.id);
  const go = async (id: string | undefined) => { if (!id || id === view.id) return; if (dirty && !await uiConfirm("Phiếu có thay đổi chưa lưu. Chuyển người và bỏ thay đổi?")) return; router.push(`/de-xuat/${id}`); };
  const back = view.unitType === "SITE" ? "/kpi-bch" : "/phieu-tu-luan";
  const kpiHref = view.sheetId ? `${view.sheetType === "BCH" ? "/kpi-bch" : "/phieu-tu-luan"}/${view.sheetId}` : null;
  const ta = (k: "reason" | "strengths" | "weaknesses" | "headComment", rows = 3, ph = "") => <textarea className="input" rows={rows} value={f[k]} readOnly={ro} placeholder={ph} onChange={(e) => set(k, e.target.value)} />;

  return (
    <div className="sheet space-y-4 pb-24" style={{ "--aw": accentOf(view.unitType === "SITE" ? 3 : 4) } as React.CSSProperties}>
      <Hero eyebrow={`Phiếu đề xuất khen thưởng cá nhân · ${view.unitType === "SITE" ? "Cụm công trình" : "Khối/Phòng/Ban"}: ${view.unit}`} title={view.person.name}
        meta={<span><b>{view.person.position}</b> · {view.person.grade} · {view.period.name}</span>}
        actions={<><Link href={back} className="btn btn-sm no-underline">← BTH đề xuất</Link>{kpiHref && <Link href={kpiHref} className="btn btn-sm no-underline">Phiếu KPI →</Link>}</>}
        kpis={view.unitType === "SITE" ? [{ v: view.kpi === null ? "—" : view.kpi.toLocaleString("vi-VN", { maximumFractionDigits: 2 }), l: "Điểm KPI BCH đánh giá" }] : undefined} />

      {view.peers.length > 1 && (
        <div className="peer-picker">
          <span className="peer-label">Người được đề xuất</span>
          <button type="button" className="btn btn-sm" disabled={i <= 0} onClick={() => go(view.peers[i - 1]?.id)} aria-label="Người trước">←</button>
          <select className="input peer-select" value={view.id} onChange={(e) => go(e.target.value)} aria-label="Chọn người được đề xuất">
            {view.peers.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.position}</option>)}
          </select>
          <button type="button" className="btn btn-sm" disabled={i >= view.peers.length - 1} onClick={() => go(view.peers[i + 1]?.id)} aria-label="Người sau">→</button>
          <span className="peer-count">{i + 1}/{view.peers.length}</span>
        </div>
      )}
      {view.listStatus === "RETURNED" && view.returnReason && <div className="warn text-sm">BTH bị trả lại: {view.returnReason}</div>}
      {(view.review.note || view.review.priority) && (
        <div className="sum-note"><b>BKS / Lãnh đạo:</b> {view.review.note ?? "—"}{view.review.priority ? ` · điều chỉnh Ưu tiên ${view.review.priority}` : ""}{view.review.reason ? ` — ${view.review.reason}` : ""}</div>
      )}
      {ro && <p className="text-sm text-[var(--shell-muted)]">{["SUBMITTED", "PENDING_FINAL", "FINALIZED"].includes(view.listStatus) ? "BTH đã gửi BKS — phiếu chỉ xem." : "Phiếu chỉ xem."}</p>}

      <section className="card space-y-3">
        <h2 className="smp-h">I. Người được đề xuất<NominationSample /></h2>
        <div className="nom-grid">
          <span>Họ và tên</span><b>{view.person.name}</b>
          <span>Chức danh</span><b>{view.person.position}</b>
          <span>Cấp bậc</span><b>{view.person.grade}</b>
          <span>Thâm niên</span><input className="input" value={f.seniority} readOnly={ro} placeholder="Ví dụ: 3 năm 6 tháng" onChange={(e) => set("seniority", e.target.value)} />
          <span>Nội dung khen thưởng đề xuất</span>
          <div className="flex flex-wrap items-center gap-3">
            {awardChoices(awards, view.award).map((a) => { const no = !tenureOk(a, !!view.person.short); const tk = !!view.otherBy && isOther(a.code) && a.code !== view.award; return <label key={a.code} className={`flex items-center gap-1.5 text-sm ${no || tk ? "opacity-50" : ""}`}><input type="radio" name="award" checked={award === a.code} disabled={ro || (!a.active && award !== a.code) || ((no || tk) && award !== a.code)} onChange={() => setAward(a.code)} />{a.name}{no && a.tenure && a.tenure !== "ALL" ? ` (${TENURE_HINT[a.tenure]})` : tk ? ` (đã chọn ${view.otherBy})` : !a.active ? " (đã ẩn)" : ""}</label>; })}
            {awardNeedsText(awards, award) && <input className="input max-w-80" value={awardOther} readOnly={ro} placeholder="Ghi rõ…" onChange={(e) => setAwardOther(e.target.value)} />}
          </div>
        </div>
      </section>

      <section className="card space-y-2">
        <h2>II. Vì sao người này xứng đáng được khen thưởng</h2>
        <p className="text-xs text-[var(--shell-muted)]">Tóm tắt 2–3 câu để Ban Lãnh đạo đọc nhanh.</p>
        {ta("reason", 3)}
      </section>

      <section className="card space-y-2">
        <h2>III. Mô tả nội dung công việc và thành tích nổi bật</h2>
        <div className="tbl-wrap"><table className="tbl text-sm">
          <thead><tr><th className="w-10">STT</th><th>Nội dung</th><th>Kết quả</th><th>Minh chứng</th><th>Ghi chú</th>{!ro && <th className="w-10" />}</tr></thead>
          <tbody>
            {f.achievements.map((r, k) => (
              <tr key={k}>
                <td>{k + 1}</td>
                {(["content", "result", "evidence", "note"] as const).map((c) => <td key={c}><textarea className="input !min-h-0 text-sm" rows={2} value={r[c]} readOnly={ro} onChange={(e) => set("achievements", f.achievements.map((x, j) => (j === k ? { ...x, [c]: e.target.value } : x)))} /></td>)}
                {!ro && <td><button type="button" className="btn btn-sm" onClick={() => set("achievements", f.achievements.filter((_, j) => j !== k))} aria-label="Xoá dòng">✕</button></td>}
              </tr>
            ))}
          </tbody>
        </table></div>
        {!ro && f.achievements.length < 10 && <button type="button" className="btn btn-sm" onClick={() => set("achievements", [...f.achievements, emptyRow()])}>+ Thêm dòng</button>}
      </section>

      <section className="card space-y-2">
        <h2>IV. Ưu nhược điểm</h2>
        <div className="nom-grid"><span>Ưu điểm</span>{ta("strengths", 3)}<span>Nhược điểm</span>{ta("weaknesses", 3)}</div>
      </section>

      <section className="card space-y-2">
        <h2>V. Điều kiện đề cử</h2>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {CONDITIONS.map((c, k) => <label key={k} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={!!f.conditions[k]} disabled={ro} onChange={(e) => set("conditions", CONDITIONS.map((_, j) => (j === k ? e.target.checked : !!f.conditions[j])))} />{c}</label>)}
        </div>
      </section>

      <section className="card space-y-2">
        <h2>VI. Ý kiến của người đứng đầu</h2>
        <div className="nom-grid">
          <span>Nhận xét</span>{ta("headComment", 3)}
          <span>Thứ tự ưu tiên</span>
          <div className="flex items-center gap-4">{[1, 2].map((p) => <label key={p} className="flex items-center gap-1.5 text-sm"><input type="radio" name="priority" checked={priority === p} disabled={ro} onChange={() => setPriority(p)} />Ưu tiên {p}</label>)}{!ro && priority !== null && <button type="button" className="btn btn-sm" onClick={() => setPriority(null)}>Bỏ chọn</button>}</div>
        </div>
      </section>

      <ErrorBox error={err} />
      {!ro && (
        <div className="shell-actionbar sticky bottom-3 z-20 flex flex-wrap items-center gap-2">
          <span className={`text-sm ${dirty ? "font-semibold text-amber-700" : "text-[var(--shell-muted)]"}`}>{dirty ? "● Có thay đổi chưa lưu" : msg ?? "Đã lưu"}</span>
          <span className="ml-auto flex gap-2">
            <button type="button" className="btn btn-primary" disabled={busy || !dirty} onClick={save}>Lưu phiếu</button>
          </span>
        </div>
      )}
    </div>
  );
}
