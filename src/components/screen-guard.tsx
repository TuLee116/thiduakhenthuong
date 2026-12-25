"use client";
/**
 * Chống sao chép trên màn hình: chặn bôi đen, sao chép, chuột phải, kéo thả, lưu trang, xem mã nguồn, phím mở công cụ nhà phát triển.
 * Ô nhập liệu vẫn dùng bình thường (chọn, chép, dán, chuột phải).
 * Đây là lớp CẢN TRỞ phía trình duyệt, không phải lớp bảo mật: người biết kỹ thuật vẫn vượt được.
 * Dữ liệu được bảo vệ thật ở máy chủ (phân quyền từng phiếu, chỉ gửi phần được xem) và truy vết bằng watermark họ tên.
 */
import { useEffect, useState } from "react";

const editable = (t: EventTarget | null) => t instanceof Element && !!t.closest("input, textarea, select, [contenteditable='true'], [data-copy]");

/** Phím tắt bị chặn: F12 · Ctrl+U (mã nguồn) · Ctrl+S (lưu trang) · Ctrl+Shift+I/J/C/K, Cmd+Option+I/J/C/U (công cụ nhà phát triển) */
export function blockedKey(e: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">) {
  if (e.key === "F12") return true;
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return false;
  const k = e.code?.startsWith("Key") ? e.code.slice(3) : e.key.toUpperCase();
  if (e.shiftKey || (e.metaKey && e.altKey)) return ["I", "J", "C", "K", "U"].includes(k);
  return !e.altKey && ["U", "S"].includes(k);
}

export function ScreenGuard() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const warn = () => { setShow(true); clearTimeout(timer); timer = setTimeout(() => setShow(false), 2500); };
    const stop = (e: Event) => { if (editable(e.target)) return; e.preventDefault(); if (e.type !== "dragstart") warn(); };
    const key = (e: KeyboardEvent) => { if (!blockedKey(e)) return; e.preventDefault(); e.stopPropagation(); warn(); };
    const evs = ["contextmenu", "copy", "cut", "dragstart"] as const;
    evs.forEach((n) => document.addEventListener(n, stop));
    window.addEventListener("keydown", key, true);
    document.documentElement.classList.add("no-copy");
    return () => {
      evs.forEach((n) => document.removeEventListener(n, stop));
      window.removeEventListener("keydown", key, true);
      document.documentElement.classList.remove("no-copy");
      clearTimeout(timer);
    };
  }, []);
  return show ? <div role="status" className="guard-toast">Thông tin nội bộ — không sao chép</div> : null;
}
