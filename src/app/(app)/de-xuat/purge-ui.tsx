"use client";
/** Xoá đề xuất cá nhân (BKS / quản trị đợt) — 1 hộp xác nhận duy nhất kèm lý do, dùng chung mọi trang */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";
import { uiAlert, uiPrompt } from "@/components/dialog";

export type PurgeTarget = { /** dòng đề xuất */ ids: string[]; /** chỉ còn phiếu KPI, không còn dòng đề xuất */ sheet?: { periodId: string; userId: string } | null; name: string; hasKpi: boolean };

/** Hỏi 1 lần: tên người + lý do. null = huỷ */
export async function askPurge(names: string[], hasKpi: boolean) {
  const uniq = [...new Set(names)], show = uniq.slice(0, 12).join(", ") + (uniq.length > 12 ? ` và ${uniq.length - 12} người nữa` : "");
  const r = await uiPrompt(`Xoá đề xuất của ${uniq.length} người: ${show}?\n\nMất phiếu đề xuất, xếp hạng, ý kiến BKS / Lãnh đạo${hasKpi ? " và PHIẾU KPI đã chấm (cả phần kiêm nhiệm)" : ""}. Không khôi phục được. Cấp 1 chọn lại từ đầu.\n\nLý do:`, "Chọn nhầm – đề xuất lại", { danger: true, ok: `Xoá ${uniq.length} người` });
  return r?.trim() || null;
}

export function usePurge(onDone?: (names: string[]) => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async (ts: PurgeTarget[]) => {
    if (!ts.length || busy) return;
    const reason = await askPurge(ts.map((t) => t.name), ts.some((t) => t.hasKpi));
    if (!reason) return;
    setBusy(true);
    try {
      const ids = [...new Set(ts.flatMap((t) => t.ids))];
      if (ids.length) await api("/api/khen-thuong/xoa", { body: { ids, reason } });
      const by = new Map<string, string[]>();
      for (const t of ts) if (!t.ids.length && t.sheet) by.set(t.sheet.periodId, [...(by.get(t.sheet.periodId) ?? []), t.sheet.userId]);
      for (const [periodId, userIds] of by) await api("/api/de-xuat/xoa", { body: { periodId, userIds, reason } });
      onDone?.([...new Set(ts.map((t) => t.name))]);
    } catch (e) { await uiAlert(`Chưa xoá được: ${(e as Error).message}`); }
    finally { setBusy(false); router.refresh(); }
  };
  return { busy, run };
}

export function PurgeButton({ target }: { target: PurgeTarget }) {
  const { busy, run } = usePurge();
  return <button type="button" className="btn btn-sm btn-danger" disabled={busy} aria-label={`Xoá đề xuất của ${target.name}`} onClick={(e) => { e.stopPropagation(); void run([target]); }}>{busy ? "Đang xoá…" : "Xoá"}</button>;
}
