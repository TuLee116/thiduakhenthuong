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
    { href: "/danhgia/vp", title: "Văn phòng", sub: "Ban Kiểm soát và các Khối văn phòng", icon: "🏢", img: themeImage("van-phong"), tone: "from-navy-700 via-brand-700 to-brand-600" },
    { href: "/danhgia/ct", title: "Công trình", sub: "Các Khu vực và Cụm công trình", icon: "🏗️", img: themeImage("cong-trinh"), tone: "from-teal-700 via-teal-600 to-sky-500" },
  ];
  return (
    <main
      data-splash
      className={`on-dark relative flex min-h-screen flex-col overflow-hidden bg-cover bg-center text-white ${bg ? "" : "bg-brand-gradient animate-brand"}`}
      style={bg ? { backgroundImage: `linear-gradient(120deg, rgba(7,26,54,.88), rgba(18,53,107,.7) 55%, rgba(20,184,166,.55)), url(${bg})` } : undefined}
    >
      <div className="digital-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-sky-light/25 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-teal-brand/30 blur-3xl" aria-hidden />
      <SplashFx />
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA</div>
      )}
      <div className="splash-stage relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 px-4 py-8 sm:gap-8 sm:py-10">
        <header className="splash-in text-center">
          {logos.length ? (
            /* Logo TMN + Logo 15 năm, trên nền trắng để giữ đúng màu nhận diện */
            <div className="mx-auto mb-4 inline-flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-2.5 shadow-lg ring-1 ring-white/40 sm:gap-5 sm:px-6 sm:py-3">
              {logos.map((l, i) => (
                <span key={l.src} className="flex items-center gap-3 sm:gap-5">
                  {i > 0 && <span className="h-10 w-px bg-slate-300 sm:h-14" aria-hidden />}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l.src} alt={l.alt} className="h-12 w-auto sm:h-16" />
                </span>
              ))}
            </div>
          ) : (
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-2xl sm:mb-4 sm:h-16 sm:w-16 sm:text-3xl ring-1 ring-white/20">🏆</div>
          )}
          <p className="font-brand text-xs uppercase tracking-[0.12em] text-white/85 sm:text-sm sm:tracking-[0.18em]">{BRAND.company}</p>
          <h1 className="mt-2 text-4xl font-black tracking-tight text-white sm:text-6xl">Thi đua – <span className="text-brand-gradient">Khen thưởng</span></h1>
          <div className="tmn-rule mx-auto mt-4 w-40 rounded-full" />
          <p className="mt-3 text-white/70">Chọn khối làm việc để bắt đầu đánh giá</p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
          {choices.map((c, i) => (
            <TiltCard
              key={c.href}
              href={c.href}
              className={`splash-in group relative flex min-h-36 flex-col justify-end overflow-hidden rounded-2xl bg-gradient-to-br ${c.tone} p-5 sm:p-6 text-white no-underline shadow-xl ring-1 ring-white/20 transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_20px_50px_-12px_rgba(92,200,255,.55)] hover:ring-sky-light/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 sm:min-h-72`}
              style={{ animationDelay: `${150 + i * 120}ms`, ...(c.img ? { backgroundImage: `linear-gradient(to top, rgba(15,23,42,.85), rgba(15,23,42,.15)), url(${c.img})`, backgroundSize: "cover", backgroundPosition: "center" } : {}) }}
            >
              <span className="absolute right-5 top-5 text-4xl opacity-90 transition group-hover:scale-110 sm:text-6xl" aria-hidden>{c.icon}</span>
              <span className="text-2xl font-extrabold tracking-tight sm:text-4xl">{c.title}</span>
              <span className="mt-1 font-medium text-white/85">{c.sub}</span>
              <span className="mt-3 inline-flex w-fit sm:mt-4 items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold ring-1 ring-white/25 group-hover:bg-white/25">Vào đánh giá →</span>
            </TiltCard>
          ))}
        </div>
      </div>

      <footer className="relative flex flex-col items-center gap-2 px-4 pb-6 text-sm text-white/70">
        <div className="flex flex-wrap items-center justify-center gap-3">
        {a ? (
          <>
            <span>Xin chào, <b className="text-white">{a.fullName}</b></span>
            <Link href="/tong-quan" className="text-white/80 underline-offset-4 hover:underline">Tổng quan</Link>
            <LogoutButton />
          </>
        ) : (
          <Link href="/dang-nhap" className="text-white/80 underline-offset-4 hover:underline">Đăng nhập</Link>
        )}
        </div>
        <p className="max-w-xl text-center text-xs text-white/55">{BRAND.credit}</p>
      </footer>
    </main>
  );
}
