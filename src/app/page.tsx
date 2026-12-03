import Link from "next/link";
import { getActor } from "@/lib/auth";
import { env } from "@/lib/env";
import { LogoutButton } from "@/components/client";
import { SplashFx, TiltCard } from "@/components/splash-fx";
import { themeImage } from "@/lib/theme";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

/** Màn hình chờ: chọn Văn phòng hoặc Công trình (không có thanh tab) */
export default async function Splash() {
  const a = await getActor();
  const bg = themeImage("nen");
  const logos = [
    { src: themeImage("logo"), alt: "Logo Tân Minh Nhân" },
    { src: themeImage("logo-15nam"), alt: "Tân Minh Nhân 15 năm (2011–2026)" },
  ].filter((l): l is { src: string; alt: string } => !!l.src);
  const choices = [
    { href: "/danhgia/vp", no: "01", eyebrow: "Khối văn phòng", title: "Văn phòng", sub: "Ban Kiểm soát và các Khối chức năng", img: themeImage("van-phong"), accent: "var(--color-sky-light)" },
    { href: "/danhgia/ct", no: "02", eyebrow: "Khối công trình", title: "Công trình", sub: "Các Khu vực và Cụm công trình", img: themeImage("cong-trinh"), accent: "var(--color-teal-brand)" },
  ];
  return (
    <main
      data-splash
      className="splash-bg on-dark relative flex min-h-screen flex-col overflow-hidden bg-cover bg-center text-white"
      style={bg ? { backgroundImage: `linear-gradient(rgba(4,13,30,.86), rgba(4,13,30,.92)), url(${bg})` } : undefined}
    >
      <div className="digital-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-brand-600/15 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-teal-brand/10 blur-3xl" aria-hidden />
      <SplashFx />
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA</div>
      )}
      <div className="splash-in relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 pt-5 sm:px-6 sm:pt-7">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          {logos.map((l, i) => (
            <span key={l.src} className="flex shrink-0 items-center gap-3 sm:gap-5">
              {i > 0 && <span className="h-9 w-px bg-white/20 sm:h-12" aria-hidden />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.src} alt={l.alt} className="logo-stroke h-10 w-auto sm:h-14" />
            </span>
          ))}
          <span className="hidden h-9 w-px bg-white/20 sm:block sm:h-12" aria-hidden />
          <p className="font-brand max-w-[16rem] text-[11px] uppercase leading-snug tracking-[0.14em] text-white/85 sm:max-w-none sm:text-sm">{BRAND.company}</p>
        </div>
        <div className="flex items-center gap-3 text-sm text-white/75">
          {a ? (
            <>
              <span className="hidden sm:inline">Xin chào, <b className="text-white">{a.fullName}</b></span>
              <Link href="/tong-quan" className="btn btn-sm">Tổng quan</Link>
              <LogoutButton />
            </>
          ) : (
            <Link href="/dang-nhap" className="btn btn-sm">Đăng nhập</Link>
          )}
        </div>
      </div>
      <div className="splash-stage relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-10 px-4 py-10 sm:gap-14 sm:py-14">
        <header className="splash-in text-center">
          <h1 className="text-[2.6rem] font-black uppercase leading-[1.05] tracking-tight text-white sm:text-7xl lg:text-8xl">
            <span className="block">Thi đua</span>
            <span className="text-brand-gradient block">Khen thưởng</span>
          </h1>
          <div className="tmn-rule mx-auto mt-5 w-48 rounded-full sm:mt-6 sm:w-64" />
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.25em] text-white/60 sm:text-sm">Chọn khối làm việc để bắt đầu đánh giá</p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
          {choices.map((c, i) => (
            <TiltCard
              key={c.href}
              href={c.href}
              className="splash-in choice-card group relative flex min-h-44 flex-col overflow-hidden rounded-2xl p-6 text-white no-underline sm:min-h-64 sm:p-7"
              style={{ animationDelay: `${150 + i * 120}ms`, ["--accent" as string]: c.accent, ...(c.img ? { backgroundImage: `linear-gradient(to top, rgba(6,20,43,.92), rgba(6,20,43,.35)), url(${c.img})`, backgroundSize: "cover", backgroundPosition: "center" } : {}) }}
            >
              <span className="choice-accent" aria-hidden />
              <span className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.18em] text-white/55">
                <span>{c.eyebrow}</span>
                <span className="font-mono text-white/35">{c.no}</span>
              </span>
              <span className="mt-auto pt-8 text-3xl font-extrabold uppercase tracking-tight sm:text-[2.6rem] sm:leading-tight">{c.title}</span>
              <span className="mt-1.5 text-sm font-medium text-white/65 sm:text-base">{c.sub}</span>
              <span className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
                <span className="text-sm font-semibold text-white/85 transition group-hover:text-white">Vào đánh giá</span>
                <span className="choice-arrow" aria-hidden>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </span>
              </span>
            </TiltCard>
          ))}
        </div>
      </div>

      <footer className="relative px-4 pb-6 text-center">
        <p className="mx-auto max-w-2xl text-[11px] uppercase tracking-[0.14em] text-white/45">{BRAND.credit}</p>
      </footer>
    </main>
  );
}
