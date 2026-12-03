"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

/** Nền 3D + thị sai theo chuột cho màn hình chờ. Ghi --mx/--my (-1..1) lên phần tử gốc. */
export function SplashFx() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-splash]");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let tx = 0, ty = 0, x = 0, y = 0;
    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const tick = () => {
      // làm mượt (lerp) để chuyển động êm
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      root.style.setProperty("--mx", x.toFixed(4));
      root.style.setProperty("--my", y.toFixed(4));
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => { window.removeEventListener("pointermove", onMove); cancelAnimationFrame(raf); };
  }, []);

  const shapes = [
    { l: "8%", t: "18%", s: 90, c: "var(--color-tmn-red)", d: 0.9, dur: 18 },
    { l: "84%", t: "14%", s: 64, c: "var(--color-sky-light)", d: 0.6, dur: 22 },
    { l: "78%", t: "70%", s: 120, c: "var(--color-teal-brand)", d: 1.2, dur: 26 },
    { l: "14%", t: "76%", s: 56, c: "var(--color-sky-light)", d: 0.5, dur: 20 },
    { l: "50%", t: "8%", s: 40, c: "var(--color-tmn-red)", d: 0.4, dur: 16 },
  ];
  return (
    <div className="fx3d pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* Mặt lưới phối cảnh trôi về phía người xem */}
      <div className="fx-floor-wrap"><div className="fx-floor" /></div>
      {/* Vòng quỹ đạo quay quanh nội dung */}
      <div className="fx-orbit-wrap"><div className="fx-orbit"><span /><span /><span /></div></div>
      {/* Khối kim cương khung dây (gợi logo TMN) xoay 3D ở nhiều độ sâu */}
      {shapes.map((s, i) => (
        <div key={i} className="fx-layer" style={{ left: s.l, top: s.t, ["--d" as string]: s.d }}>
          <div className="fx-diamond" style={{ width: s.s, height: s.s, borderColor: s.c, animationDuration: `${s.dur}s`, boxShadow: `0 0 24px ${s.c}` }} />
        </div>
      ))}
    </div>
  );
}

/** Ô chọn nghiêng 3D theo vị trí chuột, có vệt sáng */
export function TiltCard({ href, className, style, children }: { href: string; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - py) * 14}deg`);
    el.style.setProperty("--ry", `${(px - 0.5) * 18}deg`);
    el.style.setProperty("--gx", `${px * 100}%`);
    el.style.setProperty("--gy", `${py * 100}%`);
  };
  const leave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };
  return (
    <Link ref={ref} href={href} onPointerMove={move} onPointerLeave={leave} className={`tilt-card ${className}`} style={style}>
      <span className="tilt-glare" aria-hidden />
      {children}
    </Link>
  );
}
