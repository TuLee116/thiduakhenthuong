"use client";
import { useState } from "react";
import Link from "next/link";
import type { UiSettings } from "@/server/services/ui-settings";
import { WELCOME_THEMES, resolveWelcomeTheme, type WelcomeThemeId } from "@/config/welcome-themes";
import { WelcomeView, type WelcomeLogo } from "@/components/welcome-view";
import { ThemeSwitch } from "@/components/theme-switch";

export function DemoGallery({
  ui,
  logos,
  photo,
  site,
  initialTheme,
}: {
  ui: UiSettings;
  logos: WelcomeLogo[];
  photo: { light: string | null; dark: string | null; position: string };
  site: { url: string; label: string; embed?: boolean } | null;
  initialTheme?: string;
}) {
  const [activeId, setActiveId] = useState<WelcomeThemeId>(() => resolveWelcomeTheme(initialTheme).id);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [fullscreen, setFullscreen] = useState(false);

  const active = resolveWelcomeTheme(activeId);

  function selectTheme(id: WelcomeThemeId) {
    setActiveId(id);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("mau", id);
      window.history.replaceState({}, "", url.toString());
    }
  }

  if (fullscreen) {
    return (
      <div className="relative">
        <WelcomeView ui={ui} logos={logos} photo={photo} site={site} themeId={active.id} useThemeLayout />
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-slate-300/80 bg-white/95 p-1.5 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
          <span className="px-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
            Mẫu {active.code}: {active.name}
          </span>
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            className="btn btn-sm btn-primary whitespace-nowrap"
          >
            Thoát toàn màn hình
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="demo-studio">
      <header className="demo-topbar">
        <div className="demo-topbar-in">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <Link href="/" className="auth-back whitespace-nowrap shrink-0">
              <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M19 12H5m6-6-6 6 6 6" />
              </svg>
              <span>Trang chủ</span>
            </Link>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight truncate">
                10 mẫu giao diện đề xuất — Tân Minh Nhân
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Mẫu {active.code}: {active.name} · {active.category}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/70 p-0.5 dark:border-slate-700 dark:bg-slate-800/70" role="group" aria-label="Khung màn hình">
              <button
                type="button"
                aria-pressed={viewport === "desktop"}
                onClick={() => setViewport("desktop")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap ${viewport === "desktop" ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-300"}`}
              >
                Máy tính
              </button>
              <button
                type="button"
                aria-pressed={viewport === "mobile"}
                onClick={() => setViewport("mobile")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap ${viewport === "mobile" ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-300"}`}
              >
                Điện thoại
              </button>
            </div>

            <ThemeSwitch size="sm" />

            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="btn btn-sm whitespace-nowrap"
            >
              Toàn màn hình
            </button>

            <Link
              href={`/?mau=${active.id}`}
              className="btn btn-sm btn-primary whitespace-nowrap"
            >
              Mở trang chính
            </Link>
          </div>
        </div>

        <nav className="demo-strip" aria-label="Chọn nhanh 10 mẫu giao diện">
          {WELCOME_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="demo-tab"
              aria-pressed={t.id === active.id}
              onClick={() => selectTheme(t.id)}
            >
              <span className="demo-swatches" aria-hidden>
                {t.swatches.map((hex, i) => (
                  <i key={i} style={{ background: hex }} />
                ))}
              </span>
              <span className="tabular-nums opacity-70">{t.code}</span>
              <span>{t.name}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="demo-stage">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-sm font-bold">
              Mẫu {active.code} — {active.name}
            </strong>
            <span aria-hidden>·</span>
            <span className="opacity-75">{active.tagline}</span>
          </div>
          {active.darkPreferred && (
            <span className="opacity-75">Màu tối chủ đạo tích hợp sẵn</span>
          )}
        </div>

        <div className={`demo-frame${viewport === "mobile" ? " demo-frame--mobile" : ""}`}>
          <WelcomeView ui={ui} logos={logos} photo={photo} site={site} themeId={active.id} useThemeLayout />
        </div>

        <section className="mt-10" aria-labelledby="demo-list-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="demo-list-heading" className="text-lg font-bold tracking-tight">
              Tổng hợp 10 phương án giao diện
            </h2>
            <p className="text-xs opacity-75">
              Bấm vào từng phương án để xem thử trực tiếp phía trên
            </p>
          </div>

          <div className="demo-grid">
            {WELCOME_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="demo-card"
                aria-current={t.id === active.id ? "true" : undefined}
                onClick={() => {
                  selectTheme(t.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-bold tabular-nums opacity-70">
                    Mẫu {t.code} · {t.category}
                  </span>
                  <span className="demo-swatches" aria-hidden>
                    {t.swatches.map((hex, i) => (
                      <i key={i} style={{ background: hex }} />
                    ))}
                  </span>
                </div>
                <strong className="text-base font-bold leading-snug">{t.name}</strong>
                <p className="text-xs leading-relaxed opacity-80">{t.tagline}</p>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
