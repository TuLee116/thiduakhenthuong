"use client";
/**
 * TMN · The Signature V5 — hiệu ứng mở đầu trước màn hình đăng nhập (chuyển từ file TMN_The_Signature_V5.html):
 * vẽ khung kim cương đỏ → monogram hiện ra → chữ TÂN MINH NHÂN mở theo vệt đỏ / xanh → lấp lánh →
 * logo thu nhỏ bay về đúng vị trí logo trên khung đăng nhập, lớp mở đầu mờ dần.
 * Chạy mỗi lần mở / tải lại trang đăng nhập (nhanh hơn file gốc); bấm / Esc / "Bỏ qua" để vào ngay; tắt khi người dùng chọn giảm chuyển động.
 */
import { useEffect, useRef, useState } from "react";

/** Tốc độ: 1,6 = nhanh hơn file gốc 1,6 lần (~2,5 giây) */
const SPEED = 1.6;
/** Giữ logo đầy đủ ~1 giây trước khi bay về khung đăng nhập */
const HOLD = 1000;
const FLY = 3320;
const DURATION = 3980;
const MARK_RATIO = 586 / 2048;
const WORD_START = 598 / 2048;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOut = (t: number) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

export function SignatureIntro({ target = ".auth-logo" }: { target?: string }) {
  const [show, setShow] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const markImg = useRef<HTMLImageElement>(null);
  const glow = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLImageElement>(null);
  const red = useRef<HTMLSpanElement>(null);
  const blue = useRef<HTMLSpanElement>(null);
  const glint = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const prog = useRef<HTMLElement>(null);

  useEffect(() => {
    // Mỗi lần mở / tải lại (F5) trang đăng nhập đều chạy; máy đặt "giảm chuyển động" thì bỏ qua
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { (document.querySelector("#code") as HTMLInputElement | null)?.focus(); return; }
    setShow(true);
  }, []);

  useEffect(() => {
    if (!show) return;
    let raf = 0, start: number | undefined, done = false;
    const finish = () => { if (done) return; done = true; cancelAnimationFrame(raf); setShow(false); (document.querySelector("#code") as HTMLInputElement | null)?.focus(); };
    const render = (t: number) => {
      const st = stage.current!, w = st.offsetWidth;
      const markW = w * MARK_RATIO, xStart = (w - markW) / 2, xRight = w - markW, wordX = w * WORD_START, wordW = w * (1 - WORD_START);
      let x = xStart, scale = 0.94, open = wordW, alpha = 0;
      const draw = smooth((t - 160) / 920);
      path.current!.style.strokeDashoffset = String(1650 * (1 - draw));
      const fill = smooth((t - 740) / 680);
      markImg.current!.style.opacity = String(fill);
      markImg.current!.style.clipPath = `inset(${(1 - fill) * 100}% 0 0 0)`;
      (path.current!.parentNode as SVGElement).style.opacity = String(1 - smooth((t - 1100) / 480));
      glow.current!.style.opacity = String(0.6 * Math.sin(Math.PI * clamp((t - 730) / 960)));
      if (t < 1250) scale = 0.94 + 0.06 * easeOut(t / 420);
      else if (t < 1690) { const p = easeInOut((t - 1250) / 440); x = xStart + (xRight - xStart) * p; scale = 1 + 0.08 * Math.sin(Math.PI * p); }
      else if (t < 2930) { const p = easeInOut((t - 1690) / 1240); x = xRight * (1 - p); scale = 1 + 0.055 * Math.sin(Math.PI * p); open = clamp(x + markW + 5 - wordX, 0, wordW); alpha = Math.pow(Math.sin(Math.PI * p), 0.6) * 0.84; }
      else { x = 0; scale = 1; open = 0; }
      mark.current!.style.transform = `translate3d(${x}px,0,0) scale(${scale})`;
      word.current!.style.clipPath = `inset(0 0 0 ${open}px)`;
      const trailX = x + markW * 0.91;
      red.current!.style.transform = `translate3d(${trailX}px,0,0)`;
      blue.current!.style.transform = `translate3d(${trailX + Math.min(10, w * 0.01)}px,0,0)`;
      red.current!.style.opacity = String(alpha);
      blue.current!.style.opacity = String(alpha * 0.94);
      caption.current!.style.opacity = String(0.68 * smooth((t - 2700) / 490));
      glint.current!.style.opacity = String(t >= 2840 && t <= 3320 ? 0.27 * Math.sin((Math.PI * (t - 2840)) / 480) : 0);
      glint.current!.style.transform = `translateX(${-110 + 220 * clamp((t - 2840) / 480)}%)`;
      // Logo bay về vị trí logo trên khung đăng nhập, lớp mở đầu mờ dần
      if (t >= 3320) {
        const p = smooth((t - 3320) / 610);
        const b = (document.querySelector(target) as HTMLElement | null)?.getBoundingClientRect();
        if (b && b.width > 0) {
          const dx = b.left + b.width / 2 - innerWidth / 2, dy = b.top + b.height / 2 - innerHeight / 2 + 9;
          const s = b.width / w;
          st.style.transform = `translate(-50%,-50%) translate3d(${dx * p}px,${-9 + dy * p}px,0) scale(${1 + (s - 1) * p})`;
        } else st.style.opacity = String(1 - p);
        root.current!.style.opacity = String(1 - smooth((t - 3520) / 410));
        caption.current!.style.opacity = String((1 - p) * 0.68);
      } else st.style.transform = "translate(-50%,-50%) translate3d(0,-9px,0) scale(1)";
      prog.current!.style.width = `${clamp(t / DURATION) * 100}%`;
    };
    const tick = (now: number) => {
      if (start === undefined) start = now;
      // Logo hiện đủ (mốc 3320) → giữ nguyên HOLD ms rồi mới bay về khung đăng nhập
      const raw = (now - start) * SPEED, hold = HOLD * SPEED;
      const t = Math.min(DURATION, raw <= FLY ? raw : raw < FLY + hold ? FLY : raw - hold);
      render(t);
      if (t >= DURATION) { finish(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter") finish(); };
    window.addEventListener("keydown", onKey);
    const el = root.current!;
    el.addEventListener("click", finish);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); el.removeEventListener("click", finish); };
  }, [show, target]);

  if (!show) return null;
  return (
    <div ref={root} className="sg-intro" role="presentation" aria-label="Tân Minh Nhân">
      <div className="sg-grid" /><div className="sg-halo" />
      <div ref={stage} className="sg-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={word} className="sg-word" src="/brand/tmn-word.png" alt="Tân Minh Nhân Corporation" />
        <span ref={red} className="sg-trail sg-red" aria-hidden />
        <span ref={blue} className="sg-trail sg-blue" aria-hidden />
        <div ref={mark} className="sg-mark">
          <span ref={glow} className="sg-glow" />
          <svg className="sg-trace" viewBox="0 0 586 586" aria-hidden><path ref={path} d="M293 12 L574 293 L293 574 L12 293 Z" /></svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={markImg} className="sg-mark-img" src="/brand/tmn-mark.png" alt="" />
        </div>
        <div ref={glint} className="sg-glint" />
      </div>
      <div ref={caption} className="sg-caption" />
      <button type="button" className="sg-skip" onClick={(e) => { e.stopPropagation(); root.current?.click(); }}>Bỏ qua ›</button>
      <div className="sg-track" aria-hidden><b ref={prog} /></div>
    </div>
  );
}
