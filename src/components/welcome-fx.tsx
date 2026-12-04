"use client";
import { useEffect } from "react";

/**
 * Hiệu ứng Welcome ở chế độ tối khi rê chuột:
 *  - Quầng sáng teal đi theo con trỏ trên nền (fill như mặt nước được chiếu sáng)
 *  - Gợn sóng lan toả tại vị trí con trỏ (lướt nước)
 *  - Thẻ giữa nghiêng 3D nhẹ theo con trỏ
 * Chỉ bật với chuột (pointer: fine), tắt khi người dùng chọn giảm chuyển động. Không ảnh hưởng thao tác/bàn phím.
 */
export function WelcomeFx() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".tw");
    const card = root?.querySelector<HTMLElement>(".tw-copy");
    if (!root || !card) return;
    if (!matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dark = () => document.documentElement.dataset.theme === "dark";
    const layer = document.createElement("div");
    layer.className = "tw-fx";
    layer.setAttribute("aria-hidden", "true");
    root.prepend(layer);

    let raf = 0, lastRipple = 0, x = 0, y = 0;
    const frame = () => {
      raf = 0;
      root.style.setProperty("--mx", `${x}px`);
      root.style.setProperty("--my", `${y}px`);
      const r = card.getBoundingClientRect();
      // Nghiêng tối đa ~7°, giảm dần khi con trỏ ở xa thẻ
      const dx = (x - (r.left + r.width / 2)) / (r.width / 2), dy = (y - (r.top + r.height / 2)) / (r.height / 2);
      const k = Math.max(0, 1 - Math.hypot(dx, dy) / 3.2);
      card.style.setProperty("--rx", `${(-dy * 7 * k).toFixed(2)}deg`);
      card.style.setProperty("--ry", `${(dx * 7 * k).toFixed(2)}deg`);
      card.style.setProperty("--gx", `${((x - r.left) / r.width) * 100}%`);
      card.style.setProperty("--gy", `${((y - r.top) / r.height) * 100}%`);
    };
    const onMove = (e: PointerEvent) => {
      if (!dark()) return;
      x = e.clientX; y = e.clientY;
      root.classList.add("tw--fx-on");
      if (!raf) raf = requestAnimationFrame(frame);
      const now = performance.now();
      if (now - lastRipple > 110 && layer.childElementCount < 14) {
        lastRipple = now;
        const ring = document.createElement("span");
        ring.className = "tw-ripple";
        ring.style.left = `${x}px`; ring.style.top = `${y}px`;
        ring.addEventListener("animationend", () => ring.remove());
        layer.appendChild(ring);
      }
    };
    const onLeave = () => {
      root.classList.remove("tw--fx-on");
      card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg");
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    return () => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
      layer.remove();
    };
  }, []);
  return null;
}
