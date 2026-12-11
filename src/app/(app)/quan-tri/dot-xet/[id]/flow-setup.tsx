"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";

export type FlowProps = {
  level2: { id: string; name: string; login: string }[]; level3: { id: string; name: string; login: string }[];
  essay: { individualId: string | null; unitId: string | null; templates: { id: string; label: string; kind: string }[] };
};

/** Quy trình 3 cấp của đợt: người duyệt mặc định + mẫu phiếu tự luận văn phòng */
export default function FlowSetup({ periodId, draft, data }: { periodId: string; draft: boolean; open?: boolean; data: FlowProps }) {
  const router = useRouter();
  const [ind, setInd] = useState(data.essay.individualId ?? "");
  const [unit, setUnit] = useState(data.essay.unitId ?? "");
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); setErr(null); setMsg(null); try { await fn(); setMsg(ok); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); } };
  const essayDirty = ind !== (data.essay.individualId ?? "") || unit !== (data.essay.unitId ?? "");
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border border-[var(--shell-line)] p-3">
        <h3 className="!mb-0">Quy trình 3 cấp của đợt</h3>
        <p className="text-xs text-slate-500"><b>Cấp 1</b> – Đại diện cụm / phòng ban (khai ở Tổ chức hoặc vai trò “Cấp 1”) đề xuất & chấm → <b>Cấp 2</b> – BKS giữ nguyên / điều chỉnh → <b>Cấp 3</b> – Lãnh đạo xác nhận (kết quả = cấp 2). Cấp 2, Cấp 3 xác định <b>theo vai trò</b> của tài khoản (không chọn theo đợt). Áp dụng cho KPI cá nhân theo chức danh, KPI cụm (tự phân công theo đại diện cụm) và phiếu tự luận văn phòng.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["Cấp 2 – Ban Kiểm soát", data.level2], ["Cấp 3 – Ban Lãnh đạo", data.level3]] as const).map(([t, list]) => (
            <div key={t}>
              <span className="label">{t} <span className="font-normal text-slate-500">(theo vai trò — ai giữ vai trò đều xử lý được)</span></span>
              {list.length ? <div className="flex flex-wrap gap-1">{list.map((u) => <span key={u.id} className="badge bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100">{u.name} · {u.login}</span>)}</div>
                : <div className="warn !py-1 text-xs">Chưa có ai — gán ở <Link href="/quan-tri/tai-khoan">Tài khoản → Vai trò</Link></div>}
            </div>
          ))}
        </div>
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
