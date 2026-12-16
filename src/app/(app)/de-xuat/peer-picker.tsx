"use client";
/** Chọn CBNV khác ngay trong màn hình đánh giá (không phải quay về danh sách): mở phiếu có sẵn hoặc tạo phiếu mới */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/client";
import { EVAL_STATUS } from "@/lib/labels";
import type { Peer } from "./board";

export function PeerPicker({ peers, currentSheetId, kind, periodId, dirty = false }: { peers: Peer[]; currentSheetId: string; kind: "bch" | "essay"; periodId: string; dirty?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (peers.length < 2) return null;
  const i = peers.findIndex((p) => p.sheetId === currentSheetId);
  const go = async (p: Peer | undefined) => {
    if (!p || busy || p.sheetId === currentSheetId) return;
    if (dirty && !window.confirm("Phiếu đang có thay đổi chưa lưu. Chuyển sang người khác và bỏ thay đổi?")) return;
    const base = kind === "bch" ? "/kpi-bch" : "/phieu-tu-luan";
    if (p.sheetId) { router.push(`${base}/${p.sheetId}`); return; }
    if (!p.canCreate) return;
    setBusy(true);
    try {
      const r = kind === "bch"
        ? await api<{ id: string }>("/api/de-xuat", { body: { periodId, userId: p.userId } })
        : await api<{ id: string }>("/api/de-xuat/tu-luan", { body: { periodId, subjectType: "USER", subjectId: p.userId } });
      router.push(`${base}/${r.id}`);
    } catch (e) { window.alert((e as Error).message); setBusy(false); }
  };
  const label = (p: Peer) => `${p.name} — ${p.position} · ${p.status ? EVAL_STATUS[p.status as keyof typeof EVAL_STATUS]?.label ?? p.status : p.canCreate ? "Chưa đánh giá" : "Chưa có phiếu"}`;
  const groups = [...new Set(peers.map((p) => p.group))];
  return (
    <div className="peer-picker">
      <span className="peer-label">CBNV đánh giá</span>
      <button type="button" className="btn btn-sm" disabled={busy || i <= 0} onClick={() => go(peers[i - 1])} aria-label="Người trước">←</button>
      <select className="input peer-select" value={peers[i]?.userId ?? ""} disabled={busy} onChange={(e) => go(peers.find((p) => p.userId === e.target.value))} aria-label="Chọn CBNV đánh giá">
        {i < 0 && <option value="">— Chọn CBNV —</option>}
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {peers.filter((p) => p.group === g).map((p) => <option key={p.userId} value={p.userId} disabled={!p.sheetId && !p.canCreate}>{label(p)}</option>)}
          </optgroup>
        ))}
      </select>
      <button type="button" className="btn btn-sm" disabled={busy || i < 0 || i >= peers.length - 1} onClick={() => go(peers[i + 1])} aria-label="Người sau">→</button>
      <span className="peer-count">{i >= 0 ? `${i + 1}/${peers.length}` : `${peers.length} người`}{busy ? " · đang tạo phiếu…" : ""}</span>
    </div>
  );
}
