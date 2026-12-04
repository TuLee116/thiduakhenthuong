"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";

/** Nút xoá đợt: chỉ bật khi đợt đang cấu hình và chưa có hồ sơ */
export default function DeletePeriod({ id, name, allowed, reason }: { id: string; name: string; allowed: boolean; reason: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-sm text-red-600 hover:border-red-300 hover:bg-red-50" disabled={!allowed || busy} title={allowed ? `Xoá đợt “${name}”` : reason}
      onClick={async () => {
        if (!confirm(`Xoá đợt “${name}”?\n\nCấu hình tuyến duyệt, phân công phòng ban và bình chọn (nếu có) của đợt này sẽ bị xoá. Không thể hoàn tác.`)) return;
        setBusy(true);
        try { await api(`/api/admin/periods/${id}`, { method: "DELETE" }); router.refresh(); }
        catch (e) { alert((e as Error).message); }
        finally { setBusy(false); }
      }}>
      {busy ? "Đang xoá…" : "Xoá"}
    </button>
  );
}
