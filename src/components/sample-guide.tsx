"use client";
import { useRef } from "react";

/** Dòng của bảng nhập mẫu: who = người nhập (Cấp 1 / BKS / Tự tính / Tự lấy từ Thông tin cụm) · strong = dòng tổng / nhóm */
export type SampleRow = { code: string; name: string; who?: "Cấp 1" | "BKS" | "Tự tính" | "Tự lấy"; value: string; score?: string; note: string; strong?: boolean };

/** Nút "Mẫu nhập" + hộp thoại bảng nhập mẫu (số liệu giả định, điểm do bộ tính của phiếu tự tính) */
export function SampleGuide({ title, rows, eyebrow = "Bảng nhập mẫu · Cấp 1 – tự đánh giá", warn, label = "Mẫu nhập" }: { title: string; rows: SampleRow[]; eyebrow?: string; warn?: string; label?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const hasWho = rows.some((x) => x.who);
  const hasScore = rows.some((x) => x.score !== undefined);
  return (
    <>
      <button type="button" className="smp-btn" onClick={() => ref.current?.showModal()} title="Xem bảng nhập mẫu">
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z" /><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z" /></svg>
        {label}
      </button>
      <dialog ref={ref} className="smp-dlg" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="smp-head">
          <div><div className="smp-eyebrow">{eyebrow}</div><h3>{title}</h3></div>
          <button type="button" className="smp-x" onClick={() => ref.current?.close()} aria-label="Đóng">✕</button>
        </div>
        <p className="smp-warn">{warn ?? <>Số liệu <b>giả định</b> để tham khảo cách nhập và cách ghi diễn giải — không phải số liệu thật. Điểm do hệ thống tự tính theo mẫu KPI đang áp dụng.</>}</p>
        <div className="tbl-wrap"><table className="tbl smp-tbl">
          <thead><tr><th className="w-14">STT</th><th>Nội dung</th>{hasWho && <th className="w-20">Người nhập</th>}<th className="w-28">Số liệu mẫu</th>{hasScore && <th className="w-16">Điểm</th>}<th>Diễn giải mẫu</th></tr></thead>
          <tbody>{rows.map((x, i) => (
            <tr key={i} className={x.strong ? "smp-sum" : ""}>
              <td className="font-mono text-xs">{x.code}</td><td>{x.name}</td>
              {hasWho && <td className="text-center">{x.who && !x.strong ? <span className={`smp-who smp-who--${x.who === "Cấp 1" ? "l1" : x.who === "BKS" ? "bks" : "auto"}`}>{x.who}</span> : ""}</td>}
              <td className="text-center tabular-nums">{x.value}</td>{hasScore && <td className="text-center tabular-nums font-semibold">{x.score ?? ""}</td>}<td className="smp-note">{x.note}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </dialog>
    </>
  );
}

export const fmtN = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: d }));
export const fmtP = (x: number | null | undefined, d = 1) => (x === null || x === undefined ? "—" : `${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: d })}%`);
export const fmtPts = (x: number | "NA" | null | undefined) => (x === "NA" ? "Không áp dụng" : fmtN(x as number | null | undefined));
