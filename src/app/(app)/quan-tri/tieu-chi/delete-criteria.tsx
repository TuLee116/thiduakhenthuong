"use client";
import { uiPrompt, uiAlert } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/components/client";

/** Xoá sạch bộ tiêu chí / phiên bản. Đang dùng trong đợt → hỏi gõ mã bộ (xoá kèm các đợt đó). */
export default function DeleteCriteria({ url, label, name }: { url: string; label: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run() {
    const reason = await uiPrompt(`Xoá sạch “${name}”?\nChỉ giữ Nhật ký + bản sao trong kho GitHub riêng.\n\nLý do xoá:`);
    if (!reason?.trim()) return;
    setBusy(true);
    try {
      await api(url, { method: "DELETE", body: { reason } });
      router.refresh();
    } catch (e) {
      const d = (e as ApiError).details as { needConfirm?: string } | undefined;
      if (d?.needConfirm) {
        const typed = await uiPrompt(`${(e as Error).message}\n\nGõ mã bộ để xác nhận:`);
        if (typed?.trim()) {
          try { await api(url, { method: "DELETE", body: { reason, confirmCode: typed.trim() } }); router.refresh(); }
          catch (e2) { await uiAlert((e2 as Error).message); }
        }
      } else await uiAlert((e as Error).message);
    } finally { setBusy(false); }
  }
  return <button type="button" className="btn btn-sm border-red-200 text-red-700 hover:bg-red-50" disabled={busy} onClick={run}>{busy ? "Đang xoá…" : label}</button>;
}
