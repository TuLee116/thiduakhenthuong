"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";

/**
 * Nút xoá đợt. Đợt đang cấu hình chưa có hồ sơ: xoá ngay.
 * Đợt đã có dữ liệu (đã mở / đóng / công bố): xoá VĨNH VIỄN — phải gõ lại mã đợt + lý do.
 */
export default function DeletePeriod({ id, name, code, simple }: { id: string; name: string; code: string; simple: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-sm border-red-200 text-red-700 hover:bg-red-50" disabled={busy} title={`Xoá đợt “${name}”`}
      onClick={async () => {
        let body: { confirmCode: string; reason: string } | undefined;
        if (simple) {
          if (!confirm(`Xoá đợt “${name}”?\n\nCấu hình tuyến duyệt, phân công phòng ban và bình chọn (nếu có) của đợt này sẽ bị xoá. Không thể hoàn tác.`)) return;
        } else {
          const typed = prompt(`XOÁ VĨNH VIỄN đợt “${name}”?\n\nToàn bộ hồ sơ, điểm, bước duyệt, minh chứng (cả file), KPI cụm, KPI chức danh, tuyến duyệt, bình chọn của đợt sẽ bị xoá và KHÔNG khôi phục được.\n\nGõ lại mã đợt để xác nhận: ${code}`);
          if (typed === null) return;
          if (typed.trim().toUpperCase() !== code.toUpperCase()) { alert("Mã đợt không khớp — chưa xoá."); return; }
          const reason = prompt("Lý do xoá (ghi nhật ký):");
          if (!reason?.trim()) return;
          body = { confirmCode: typed.trim(), reason: reason.trim() };
        }
        setBusy(true);
        try {
          const r = await api<{ evaluations?: number; files?: number }>(`/api/admin/periods/${id}`, { method: "DELETE", body });
          if (!simple) alert(`Đã xoá đợt “${name}”: ${r?.evaluations ?? 0} hồ sơ/phiếu, ${r?.files ?? 0} file minh chứng.`);
          router.refresh();
        } catch (e) { alert((e as Error).message); }
        finally { setBusy(false); }
      }}>
      {busy ? "Đang xoá…" : "Xoá"}
    </button>
  );
}
