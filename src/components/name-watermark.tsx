"use client";
/**
 * Watermark họ tên · thời gian xem (không ghi email / ID), lặp nghiêng phủ kín — chỉ CẤP 1 (không áp BKS / Lãnh đạo), trên trang KẾT QUẢ và PHIẾU CHI TIẾT (và bản in/PDF).
 * Mờ, không cản thao tác, không che số liệu; ảnh chụp màn hình / chụp bằng điện thoại vẫn đọc được người xem.
 * Kèm chân trang khi in: hệ thống · Ban Kiểm soát · ngày giờ in · thông tin nội bộ.
 */
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { NOTICE } from "@/config/notice";

/** Trang kết quả (Tổng quan, Kết quả đánh giá, bảng tổng hợp) và phiếu chi tiết */
const WATCHED = /^\/(tong-quan|bao-cao)(\/|$)|^\/(kpi-cum|kpi-bch|kpi-khoi|phieu-tu-luan|de-xuat)\/(?!huong-dan(\/|$))[^/]+/;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const tile = (l1: string, l2: string, fill: string) =>
  `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="240"><g transform="rotate(-24 220 120)" font-family="Montserrat, Arial, sans-serif" text-anchor="middle" fill="${fill}"><text x="220" y="112" font-size="17" font-weight="700">${esc(l1)}</text><text x="220" y="134" font-size="12" font-weight="600">${esc(l2)}</text></g></svg>`,
  )}")`;
const stamp = (d: Date) => d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });

export function NameWatermark({ name, show = true }: { name: string; show?: boolean }) {
  const path = usePathname();
  const [at, setAt] = useState("");
  const [printAt, setPrintAt] = useState("");
  // Thời gian xem: lấy lúc mở trang (phía trình duyệt); in: lấy lúc bấm in
  useEffect(() => { setAt(stamp(new Date())); }, [path]);
  useEffect(() => {
    const f = () => setPrintAt(stamp(new Date()));
    f(); window.addEventListener("beforeprint", f);
    return () => window.removeEventListener("beforeprint", f);
  }, []);
  const on = show && WATCHED.test(path ?? "");
  const l1 = name, l2 = at ? `Xem lúc ${at}` : ""; // không ghi email / ID đăng nhập
  return (
    <>
      {on && <div aria-hidden className="name-wm" style={{ "--wm-l": tile(l1, l2, "rgba(15,23,42,0.10)"), "--wm-d": tile(l1, l2, "rgba(255,255,255,0.08)") } as React.CSSProperties} />}
      <div className="print-foot" aria-hidden>
        <div>{NOTICE.print} · {printAt}{on ? ` · Người in: ${name}` : ""}</div>
        <div>{NOTICE.internal}</div>
      </div>
    </>
  );
}
