"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";

export function ProposeButton({ periodId, userId }: { periodId: string; userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn btn-sm btn-primary" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const r = await api<{ id: string }>("/api/de-xuat", { body: { periodId, userId } }); router.push(`/kpi-bch/${r.id}`); }
      catch (e) { window.alert((e as Error).message); setBusy(false); }
    }}>{busy ? "Đang tạo…" : "+ Đề xuất & chấm"}</button>
  );
}

export function WithdrawButton({ sheetId, name, parts = 1 }: { sheetId: string; name: string; parts?: number }) {
  const router = useRouter();
  return (
    <button className="btn btn-sm ml-1 text-red-700" onClick={async () => {
      if (!window.confirm(`Bỏ đề xuất ${name}? (phiếu chưa nhập gì sẽ bị xoá${parts > 1 ? ` — kể cả ${parts - 1} phiếu của người chấm kiêm nhiệm khác` : ""})`)) return;
      try { await api("/api/de-xuat", { method: "DELETE", body: { sheetId } }); router.refresh(); } catch (e) { window.alert((e as Error).message); }
    }}>Bỏ đề xuất</button>
  );
}

export function EssayButton({ periodId, subjectType, subjectId, label }: { periodId: string; subjectType: "USER" | "BLOCK"; subjectId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn btn-sm btn-primary" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const r = await api<{ id: string }>("/api/de-xuat/tu-luan", { body: { periodId, subjectType, subjectId } }); router.push(`/phieu-tu-luan/${r.id}`); }
      catch (e) { window.alert((e as Error).message); setBusy(false); }
    }}>{busy ? "Đang tạo…" : label}</button>
  );
}

export function EssayWithdraw({ sheetId, name, parts = 1 }: { sheetId: string; name: string; parts?: number }) {
  const router = useRouter();
  return (
    <button className="btn btn-sm ml-1 text-red-700" onClick={async () => {
      if (!window.confirm(`Bỏ đề xuất ${name}? (phiếu chưa điền sẽ bị xoá${parts > 1 ? ` — kể cả ${parts - 1} phiếu của người chấm kiêm nhiệm khác` : ""})`)) return;
      try { await api("/api/de-xuat/tu-luan", { method: "DELETE", body: { sheetId } }); router.refresh(); } catch (e) { window.alert((e as Error).message); }
    }}>Bỏ đề xuất</button>
  );
}
