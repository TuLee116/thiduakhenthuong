"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Nút trên đầu trang (Hero) mở hộp thoại chứa 1 khối nội dung — hộp thoại gắn vào body (không ăn kiểu chữ trắng của Hero) */
export function HeroDialog({ label, title, eyebrow, children, btnClass = "btn btn-sm" }: { label: ReactNode; title?: string; eyebrow?: string; children: ReactNode; btnClass?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  return (
    <>
      <button type="button" className={btnClass} onClick={() => ref.current?.showModal()}>{label}</button>
      {host && createPortal(
        <dialog ref={ref} className={`smp-dlg hd-dlg ${title || eyebrow ? "" : "hd-dlg--bare"}`} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
          <div className="smp-head">
            <div>{eyebrow && <div className="smp-eyebrow">{eyebrow}</div>}{title && <h3>{title}</h3>}</div>
            <button type="button" className="smp-x" onClick={() => ref.current?.close()} aria-label="Đóng">✕</button>
          </div>
          <div className="hd-body">{children}</div>
        </dialog>, host)}
    </>
  );
}
