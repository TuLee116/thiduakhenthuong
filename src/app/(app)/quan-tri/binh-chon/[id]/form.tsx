"use client";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { fmtDateTime } from "@/lib/labels";
import { CheckList } from "../check-list";

type Opt = { id: string; label: string; n: number };
type Campaign = {
  id: string; name: string; status: "DRAFT" | "OPEN" | "CLOSED"; version: number; period: { name: string };
  rules: string | null; mode: "SCORE" | "GRADE"; scoreMin: string; scoreMax: string; decimals: number; targetTypes: ("DEPARTMENT" | "BLOCK")[];
  departmentIds: string[]; blockIds: string[]; requireAll: boolean; minTargets: number; excludeOwnUnit: boolean;
  voterGradeIds: string[]; voterPositionIds: string[]; voterUserIds: string[]; openedAt: string | null; closedAt: string | null;
};
type Part = { eligible: number; voted: number; extraVoters: number; rows: { id: string; code: string | null; fullName: string; department: string; grade: string; position: string; submittedAt: string | null }[] };

const STATUS = { DRAFT: "Đang cấu hình", OPEN: "Đang bình chọn", CLOSED: "Đã đóng" };

export default function VoteConfigForm(props: { campaign: Campaign; depts: Opt[]; blocks: Opt[]; accounts: Opt[]; office: Opt[]; participation: Part; targetCount: number }) {
  const router = useRouter();
  const c = props.campaign;
  const draft = c.status === "DRAFT";
  const [f, setF] = useState({
    name: c.name, rules: c.rules ?? "", mode: c.mode, scoreMin: c.scoreMin, scoreMax: c.scoreMax, decimals: c.decimals,
    targetTypes: c.targetTypes, departmentIds: c.departmentIds, blockIds: c.blockIds,
    requireAll: c.requireAll, minTargets: c.minTargets, excludeOwnUnit: c.excludeOwnUnit,
    voterUserIds: (c.voterUserIds ?? []).filter((id) => props.accounts.some((a) => a.id === id)),
  });
  const set = (p: Partial<typeof f>) => setF((s) => ({ ...s, ...p }));
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showVoters, setShowVoters] = useState<"all" | "pending">("pending");

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const save = () => run(() => api(`/api/admin/votes/${c.id}`, {
    method: "PUT",
    body: { version: c.version, data: { ...f, voterGradeIds: [], voterPositionIds: [], rules: f.rules || null, scoreMin: Number(f.scoreMin), scoreMax: Number(f.scoreMax), decimals: Number(f.decimals), minTargets: Number(f.minTargets) } },
  }), "Đã lưu cấu hình");
  const [extra, setExtra] = useState("");
  const addExtra = async () => {
    const o = props.office.find((x) => x.id === extra);
    if (!o || !await uiConfirm(`Thêm ngoại lệ được bình chọn?\n\n${o.label}\n\nChỉ mở quyền bình chọn cho người này; diện đánh giá và người chấm giữ nguyên.`)) return;
    await run(async () => { await api(`/api/admin/votes/${c.id}`, { method: "PATCH", body: { addVoterId: extra } }); setF((s) => ({ ...s, voterUserIds: [...new Set([...s.voterUserIds, extra])] })); setExtra(""); }, "Đã thêm người bình chọn ngoại lệ");
  };
  const act = async (action: string, q: string, askReason = false) => {
    let reason: string | undefined;
    if (askReason) { const r = await uiPrompt(q); if (!r?.trim()) return; reason = r; }
    else if (!await uiConfirm(q)) return;
    return run(() => api(`/api/admin/votes/${c.id}/action`, { body: { action, reason } }), "Đã thực hiện");
  };
  const del = async () => {
    const r = await uiPrompt(`Xóa cuộc bình chọn này${p.voted ? ` cùng ${p.voted} phiếu đã gửi` : ""}? Không khôi phục được. Lý do:`);
    if (!r?.trim()) return;
    setBusy(true); setErr(null);
    try { await api(`/api/admin/votes/${c.id}`, { method: "DELETE", body: { reason: r } }); router.push("/quan-tri/binh-chon"); router.refresh(); } catch (e) { setErr(e as ApiError); setBusy(false); }
  };
  const toggleType = (t: "DEPARTMENT" | "BLOCK", on: boolean) => set({ targetTypes: on ? [...new Set([...f.targetTypes, t])] : f.targetTypes.filter((x) => x !== t) });
  const p = props.participation;
  const voters = showVoters === "pending" ? p.rows.filter((r) => !r.submittedAt) : p.rows;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1>{c.name}</h1>
          <p className="muted">{c.period.name} · <b>{STATUS[c.status]}</b>{c.openedAt && ` · mở ${fmtDateTime(c.openedAt)}`}{c.closedAt && ` · đóng ${fmtDateTime(c.closedAt)}`}</p>
        </div>
        <Link href="/quan-tri/binh-chon" className="btn btn-sm">← Danh sách</Link>
      </div>

      {c.status === "DRAFT" && <div className="warn text-sm"><b>Cuộc bình chọn chưa mở.</b> {p.eligible} người bình chọn đã có trong danh sách nhưng <b>chưa thấy phiếu</b> (trang Bình chọn của họ ghi “Chưa mở”). Lưu cấu hình xong, bấm <b>Mở bình chọn</b> để họ bắt đầu bình chọn.</div>}
      <section className="card flex flex-wrap items-center gap-2">
        {c.status === "DRAFT" && <button className="btn btn-primary" disabled={busy} onClick={() => act("open", "Mở bình chọn? Sau khi mở, cấu hình bị khóa.")}>Mở bình chọn</button>}
        {c.status === "OPEN" && <button className="btn btn-primary" disabled={busy} onClick={() => act("close", "Đóng bình chọn? Kết quả xếp hạng sẽ công bố trên màn hình tổng /bks.")}>Đóng bình chọn</button>}
        {c.status !== "DRAFT" && <button className="btn" disabled={busy} onClick={() => p.voted ? act("draft", `Đưa về cấu hình để điều chỉnh — ${p.voted} phiếu đã gửi sẽ bị HỦY, cần bình chọn lại. Lý do:`, true) : act("draft", "Đưa bình chọn về cấu hình để điều chỉnh? (chưa có phiếu nào)")}>Điều chỉnh cấu hình</button>}
        {c.status === "CLOSED" && <button className="btn" disabled={busy} onClick={() => act("reopen", "Lý do mở lại bình chọn:", true)}>Mở lại</button>}
        <button className="btn btn-danger" disabled={busy} onClick={del}>Xóa bình chọn</button>
        <span className="text-sm text-slate-600">Đã nhận <b>{p.voted}</b>/{p.eligible} phiếu{p.extraVoters > 0 && ` (gồm ${p.extraVoters} người nay không còn trong đối tượng)`} · {props.targetCount} đơn vị được bình chọn</span>
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
        <div className="w-full"><ErrorBox error={err} /></div>
      </section>

      <section className="card space-y-3">
        <h2>Cấu hình {!draft && <span className="text-sm font-normal text-slate-500">(đã khóa khi mở bình chọn)</span>}</h2>
        <fieldset disabled={!draft} className="space-y-3">
          <label className="block"><span className="label">Tên cuộc bình chọn</span><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className="block"><span className="label">Thể lệ (hiển thị cho người bình chọn)</span><textarea className="input min-h-28" value={f.rules} onChange={(e) => set({ rules: e.target.value })} placeholder="Tiêu chí chấm, ý nghĩa thang điểm, thời hạn…" /></label>
          <label className="block"><span className="label">Cách chấm</span>
            <select className="input" value={f.mode} onChange={(e) => set({ mode: e.target.value as "SCORE" | "GRADE" })}>
              <option value="SCORE">Đánh giá theo thang điểm</option>
              <option value="GRADE">Xếp loại: mỗi người chọn 1 Xuất sắc + 1 Tốt</option>
            </select>
          </label>
          {f.mode === "GRADE" && <p className="text-xs text-slate-500">Mỗi người bình chọn chọn đúng <b>1 đơn vị Xuất sắc</b> và <b>1 đơn vị Tốt</b> (khác nhau); đơn vị còn lại không đánh giá. Bảng tổng hợp thống kê số phiếu Xuất sắc / Tốt từng đơn vị (Kết quả → Giải Tập thể Khối Phòng/Ban), không quy đổi điểm — Ban Lãnh đạo chốt.</p>}
          <div className={`grid gap-3 sm:grid-cols-3 ${f.mode === "GRADE" ? "hidden" : ""}`}>
            <label><span className="label">Điểm tối thiểu</span><input className="input" type="number" value={f.scoreMin} onChange={(e) => set({ scoreMin: e.target.value })} /></label>
            <label><span className="label">Điểm tối đa</span><input className="input" type="number" value={f.scoreMax} onChange={(e) => set({ scoreMax: e.target.value })} /></label>
            <label><span className="label">Số chữ số thập phân</span>
              <select className="input" value={f.decimals} onChange={(e) => set({ decimals: Number(e.target.value) })}><option value={0}>0 (số nguyên)</option><option value={1}>1</option><option value={2}>2</option></select>
            </label>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="label w-full">Đơn vị được bình chọn</span>
            <label className="flex items-center gap-1"><input type="checkbox" checked={f.targetTypes.includes("BLOCK")} onChange={(e) => toggleType("BLOCK", e.target.checked)} />Khối</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={f.targetTypes.includes("DEPARTMENT")} onChange={(e) => toggleType("DEPARTMENT", e.target.checked)} />Phòng/ban</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={f.excludeOwnUnit} onChange={(e) => set({ excludeOwnUnit: e.target.checked })} />Không chấm đơn vị của chính mình</label>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {f.targetTypes.includes("BLOCK") && <CheckList title="Giới hạn khối (bỏ trống = tất cả)" opts={props.blocks} value={f.blockIds} onChange={(v) => set({ blockIds: v })} disabled={!draft} />}
            {f.targetTypes.includes("DEPARTMENT") && <CheckList title="Giới hạn phòng/ban (bỏ trống = tất cả)" opts={props.depts} value={f.departmentIds} onChange={(v) => set({ departmentIds: v })} disabled={!draft} />}
          </div>
          <div className={`flex flex-wrap items-end gap-4 text-sm ${f.mode === "GRADE" ? "hidden" : ""}`}>
            <label className="flex items-center gap-1"><input type="radio" checked={f.requireAll} onChange={() => set({ requireAll: true })} />Bắt buộc chấm đủ mọi đơn vị</label>
            <label className="flex items-center gap-1"><input type="radio" checked={!f.requireAll} onChange={() => set({ requireAll: false })} />Chấm tối thiểu</label>
            {!f.requireAll && <input className="input w-24" type="number" min={1} value={f.minTargets} onChange={(e) => set({ minTargets: Number(e.target.value) })} />}
            {!f.requireAll && <span>đơn vị</span>}
          </div>
          <div className="space-y-1.5">
            <CheckList title="Người bình chọn — Ban điều hành thuộc công trình (chọn đích danh)" opts={props.accounts} value={f.voterUserIds} onChange={(v) => set({ voterUserIds: v })} disabled={!draft} unit="" />
            {draft && <div className="flex gap-2 text-xs"><button type="button" className="btn btn-sm" onClick={() => set({ voterUserIds: props.accounts.map((a) => a.id) })}>Chọn tất cả</button><button type="button" className="btn btn-sm" onClick={() => set({ voterUserIds: [] })}>Bỏ chọn</button></div>}
            {draft && (c.voterGradeIds.length > 0 || c.voterPositionIds.length > 0) && <p className="text-xs text-amber-700">Cấu hình cũ đang chọn theo cấp bậc/chức vụ ({c.voterGradeIds.length + c.voterPositionIds.length} mục) — sẽ bỏ khi bấm Lưu cấu hình, chỉ còn danh sách chọn đích danh.</p>}
          </div>
          {draft && <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Đang lưu…" : "Lưu cấu hình"}</button>}
        </fieldset>
        {c.status !== "CLOSED" && props.office.length > 0 && (
          <div className="space-y-1.5 border-t border-[var(--shell-line)] pt-3">
            <span className="label">Ngoại lệ — Ban điều hành thuộc văn phòng được bình chọn</span>
            <div className="flex flex-wrap gap-2">
              <select className="input max-w-xl flex-1" value={extra} onChange={(e) => setExtra(e.target.value)} aria-label="Người bình chọn ngoại lệ">
                <option value="">— Chọn 1 người —</option>
                {props.office.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              <button type="button" className="btn" disabled={busy || !extra} onClick={addExtra}>Thêm người này</button>
            </div>
            <p className="text-xs text-slate-500">Thêm được cả khi đang bình chọn, không huỷ phiếu đã gửi. Diện đánh giá và người chấm của người đó không đổi.</p>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Tiến độ tham gia ({p.voted}/{p.eligible})</h2>
          <div className="flex gap-1">
            <button className={`btn btn-sm ${showVoters === "pending" ? "btn-primary" : ""}`} onClick={() => setShowVoters("pending")}>Chưa bình chọn</button>
            <button className={`btn btn-sm ${showVoters === "all" ? "btn-primary" : ""}`} onClick={() => setShowVoters("all")}>Tất cả</button>
          </div>
        </div>
        <p className="muted">Danh sách theo cấu hình đã lưu. Không hiển thị điểm từng phiếu.</p>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>ID đăng nhập</th><th>Họ tên</th><th className="hidden md:table-cell">Phòng ban</th><th>Bậc</th><th className="hidden md:table-cell">Chức vụ</th><th>Đã gửi</th></tr></thead>
            <tbody>
              {voters.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs">{r.code ?? <span className="font-sans text-amber-700" title="Chưa có email nên chưa đăng nhập được để bình chọn">Chưa có email</span>}</td><td>{r.fullName}</td><td className="hidden md:table-cell">{r.department}</td><td>{r.grade}</td><td className="hidden md:table-cell">{r.position}</td>
                  <td className="text-xs">{r.submittedAt ? fmtDateTime(r.submittedAt) : <span className="text-amber-700">Chưa</span>}</td>
                </tr>
              ))}
              {!voters.length && <tr><td colSpan={6} className="text-center text-slate-500">{p.eligible ? "Mọi người đã bình chọn." : "Chưa chọn đối tượng bình chọn."}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
