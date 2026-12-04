"use client";
import { useEffect } from "react";

/**
 * Hiệu ứng Welcome khi rê chuột:
 *  - Chế độ tối: mặt nền gợn như mặt nước tại vị trí con trỏ ("lướt nước": méo sóng nhẹ, mạnh khi lướt nhanh, lặng dần khi dừng)
 *    + quầng sáng teal mờ; thẻ giữa nghiêng 3D nhẹ theo con trỏ
 *  - Hover (cả sáng/tối): lựa chọn khối và nút được "đổ đầy" màu loang từ đúng điểm con trỏ đi vào
 * Chỉ bật với chuột (pointer: fine), tắt khi người dùng chọn giảm chuyển động. Không ảnh hưởng thao tác/bàn phím.
 */
const NS = "http://www.w3.org/2000/svg";

export function WelcomeFx() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".tw");
    const card = root?.querySelector<HTMLElement>(".tw-copy");
    if (!root || !card) return;
    if (!matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dark = () => document.documentElement.dataset.theme === "dark";

    // Bộ lọc SVG mặt nước: nhiễu (turbulence) → làm méo (displacement) ảnh nền
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    svg.innerHTML = '<filter id="tw-water" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.022" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>';
    const turb = svg.querySelector("feTurbulence")!, disp = svg.querySelector("feDisplacementMap")!;
    const layer = document.createElement("div");
    layer.className = "tw-fx"; layer.setAttribute("aria-hidden", "true");
    const water = document.createElement("div");
    water.className = "tw-water";
    layer.appendChild(water);
    root.prepend(layer); root.prepend(svg);

    let raf = 0, x = 0, y = 0, px = 0, py = 0, energy = 0, t = 0;
    const tick = () => {
      raf = 0;
      t += 0.016;
      root.style.setProperty("--mx", `${x}px`);
      root.style.setProperty("--my", `${y}px`);
      water.style.transform = `translate(${x}px, ${y}px)`;
      // Gợn theo tốc độ lướt, lặng dần khi dừng
      energy *= 0.94;
      disp.setAttribute("scale", (6 + energy * 42).toFixed(1));
      turb.setAttribute("baseFrequency", `${(0.012 + Math.sin(t * 1.3) * 0.002).toFixed(4)} ${(0.022 + Math.cos(t) * 0.003).toFixed(4)}`);
      const r = card.getBoundingClientRect();
      const dx = (x - (r.left + r.width / 2)) / (r.width / 2), dy = (y - (r.top + r.height / 2)) / (r.height / 2);
      const k = Math.max(0, 1 - Math.hypot(dx, dy) / 3.2);
      card.style.setProperty("--rx", `${(-dy * 7 * k).toFixed(2)}deg`);
      card.style.setProperty("--ry", `${(dx * 7 * k).toFixed(2)}deg`);
      card.style.setProperty("--gx", `${((x - r.left) / r.width) * 100}%`);
      card.style.setProperty("--gy", `${((y - r.top) / r.height) * 100}%`);
      if (energy > 0.02 && root.classList.contains("tw--fx-on")) raf = requestAnimationFrame(tick);
    };

    // Vị trí con trỏ trong phần tử đang hover → tâm vệt loang (--hx, --hy)
    const HOVER = ".tw-choice, .tw-login, .theme-picker, .tw-session .btn";
    const onOver = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>(HOVER);
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--hx", `${e.clientX - r.left}px`);
      el.style.setProperty("--hy", `${e.clientY - r.top}px`);
    };
    const onMove = (e: PointerEvent) => {
      onOver(e);
      if (!dark()) return;
      x = e.clientX; y = e.clientY;
      energy = Math.min(1, energy + Math.hypot(x - px, y - py) / 140);
      px = x; py = y;
      root.classList.add("tw--fx-on");
      if (!raf) raf = requestAnimationFrame(tick);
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
      layer.remove(); svg.remove();
    };
  }, []);
  return null;
}
