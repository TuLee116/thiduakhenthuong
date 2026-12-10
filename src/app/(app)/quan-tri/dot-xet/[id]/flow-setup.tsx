"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox, UserPicker } from "@/components/client";

export type FlowProps = {
  reviewerId: string | null; approverId: string | null; labels: Record<string, string>;
  essay: { individualId: string | null; unitId: string | null; templates: { id: string; label: string; kind: string }[] };
};

/** Quy trình 3 cấp của đợt: người duyệt mặc định + mẫu phiếu tự luận văn phòng */
export default function FlowSetup({ periodId, draft, open, data }: { periodId: string; draft: boolean; open: boolean; data: FlowProps }) {
  const router = useRouter();
  const [rev, setRev] = useState(data.reviewerId ?? "");
  const [apv, setApv] = useState(data.approverId ?? "");
  const [ind, setInd] = useState(data.essay.individualId ?? "");
  const [unit, setUnit] = useState(data.essay.unitId ?? "");
  const [labels, setLabels] = useState(data.labels);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); setErr(null); setMsg(null); try { await fn(); setMsg(ok); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); } };
  const approversDirty = rev !== (data.reviewerId ?? "") || apv !== (data.approverId ?? "");
  const essayDirty = ind !== (data.essay.individualId ?? "") || unit !== (data.essay.unitId ?? "");
  const canEditApprovers = draft || open;
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border border-[var(--shell-line)] p-3">
        <h3 className="!mb-0">Quy trình 3 cấp của đợt</h3>
        <p className="text-xs text-slate-500"><b>Cấp 1</b> – Đại diện cụm / phòng ban (khai ở Tổ chức hoặc vai trò “Cấp 1”) đề xuất & chấm → <b>Cấp 2</b> – BKS giữ nguyên / điều chỉnh → <b>Cấp 3</b> – Lãnh đạo xác nhận (kết quả = cấp 2). Áp dụng cho KPI cá nhân theo chức danh, KPI cụm (tự phân công theo đại diện cụm) và phiếu tự luận văn phòng.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><span className="label">Cấp 2 – Ban Kiểm soát *</span><UserPicker value={rev || null} label={labels[rev] ?? null} onChange={(id, l) => { if (id && l) setLabels({ ...labels, [id]: l }); setRev(id ?? ""); }} /></div>
          <div><span className="label">Cấp 3 – Ban Lãnh đạo (bỏ trống = BKS duyệt là chốt)</span><UserPicker value={apv || null} label={labels[apv] ?? null} onChange={(id, l) => { if (id && l) setLabels({ ...labels, [id]: l }); setApv(id ?? ""); }} /></div>
        </div>
        {canEditApprovers && <button className="btn btn-sm btn-primary" disabled={busy || !approversDirty} onClick={() => run(() => api(`/api/admin/periods/${periodId}/approvers`, { method: "PUT", body: { reviewerId: rev || null, approverId: apv || null } }), "Đã lưu người duyệt 3 cấp (áp dụng cho phiếu tạo từ nay)")}>Lưu người duyệt</button>}
      </div>
      <div className="space-y-2 rounded-xl border border-[var(--shell-line)] p-3">
        <h3 className="!mb-0">Văn phòng – phiếu tự luận</h3>
        <p className="text-xs text-slate-500">Đại diện Khối/Ban lập <b>phiếu tập thể phòng ban</b> và <b>đề xuất & điền phiếu cá nhân</b> cho người trong Khối/Ban. Tạo / sửa mẫu ở <Link href="/quan-tri/tieu-chi">Hệ quy chiếu</Link>.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Phiếu cá nhân văn phòng</span>
            <select className="input" disabled={!draft} value={ind} onChange={(e) => setInd(e.target.value)}><option value="">— Không dùng —</option>{data.essay.templates.filter((t) => t.kind === "INDIVIDUAL").map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
          <label><span className="label">Phiếu tập thể phòng ban</span>
            <select className="input" disabled={!draft} value={unit} onChange={(e) => setUnit(e.target.value)}><option value="">— Không dùng —</option>{data.essay.templates.filter((t) => t.kind === "UNIT").map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        </div>
        {draft && <button className="btn btn-sm btn-primary" disabled={busy || !essayDirty} onClick={() => run(() => api(`/api/admin/periods/${periodId}/essay`, { method: "PUT", body: { individualId: ind || null, unitId: unit || null } }), "Đã lưu mẫu phiếu tự luận")}>Lưu mẫu tự luận</button>}
      </div>
      <ErrorBox error={err} />
      {msg && !err && <div className="ok">{msg}</div>}
    </div>
  );
}
