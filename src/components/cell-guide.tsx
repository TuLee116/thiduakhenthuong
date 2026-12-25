"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Xuống dòng trước các mục của hướng dẫn (giống ghi chú trong file Excel gốc) */
export function formatGuide(text: string | null | undefined) {
  // Như ghi chú Excel: mỗi phần (Cách nhập · Tính điểm · Ví dụ …) một dòng
  return (text ?? "").replace(/(?<!\d)\.\s+(?=(Cách nhập|Tính điểm|Điểm|Ví dụ|N\/A khi|Để trống|Nhiều dự án|Mục tiêu|Lưu ý)[\s:=])/g, ".\n").trim();
}

/**
 * Ô chấm có hướng dẫn: rê chuột hoặc bấm / focus vào ô → hiện khung ghi chú như trong file Excel.
 * Khung dùng vị trí cố định theo màn hình nên không bị khung bảng (cuộn ngang) che.
 */
export function CellGuide({ guide, title, children, className = "" }: { guide: string | null | undefined; title?: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const text = formatGuide(guide);
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [pos]);
  if (!text) return <>{children}</>;
  const open = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(360, window.innerWidth - 16);
    const up = r.bottom + 220 > window.innerHeight && r.top > 240;
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: up ? r.top - 6 : r.bottom + 6, up });
  };
  return (
    <div ref={ref} className={`kpi-guide ${className}`} onMouseEnter={open} onMouseLeave={() => setPos(null)} onFocus={open} onBlur={() => setPos(null)}>
      {children}
      {pos && (
        <div role="tooltip" className="kpi-guide-pop" style={{ left: pos.left, top: pos.top, transform: pos.up ? "translateY(-100%)" : undefined }}>
          {title && <div className="mb-1 font-semibold">{title}</div>}
          {text}
        </div>
      )}
    </div>
  );
}
