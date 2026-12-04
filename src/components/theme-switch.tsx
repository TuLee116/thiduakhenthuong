"use client";
import { useEffect, useState } from "react";

/**
 * Giao diện Sáng / Tối. Lần đầu (chưa chọn) tự theo giao diện của máy: máy tối → mở ra tối, và đổi theo khi máy đổi.
 * Người dùng bấm Sáng hoặc Tối → ghi nhớ lựa chọn đó. Script đầu trang (app/layout.tsx) áp dụng trước khi vẽ để không nháy sai theme.
 */
export type Theme = "light" | "dark";
export const THEME_KEY = "tdkt-theme";

const media = () => window.matchMedia("(prefers-color-scheme: dark)");
function saved(): Theme | null {
  try { const m = localStorage.getItem(THEME_KEY); if (m === "light" || m === "dark") return m; } catch { /* bỏ qua */ }
  return null; // chưa chọn → theo máy
}
const resolve = (): Theme => saved() ?? (media().matches ? "dark" : "light");
function apply(t: Theme) {
  if (t === "dark") document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
}

const ICON: Record<Theme, React.ReactNode> = {
  light: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
  dark: <path d="M20.9 13.3A9 9 0 0 1 10.7 3.1 9 9 0 1 0 20.9 13.3Z" />,
};
const LABEL: Record<Theme, string> = { light: "Giao diện sáng", dark: "Giao diện tối" };

export function ThemeSwitch({ size = "md", inert = false, compact = false }: { size?: "sm" | "md"; inert?: boolean; compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    setTheme(resolve());
    // Chưa chọn: máy đổi sáng/tối → đổi theo ngay
    const m = media();
    const onChange = () => { if (!saved()) { const t = resolve(); apply(t); setTheme(t); } };
    m.addEventListener("change", onChange);
    return () => m.removeEventListener("change", onChange);
  }, []);
  const choose = (t: Theme) => {
    try { localStorage.setItem(THEME_KEY, t); } catch { /* bỏ qua */ }
    apply(t);
    setTheme(t);
  };
  if (compact) {
    // Một nút: bấm để đổi Sáng ⇄ Tối (biểu tượng là giao diện đang dùng)
    const next: Theme = theme === "dark" ? "light" : "dark";
    return (
      <button type="button" className="theme-picker" onClick={() => choose(next)} tabIndex={inert ? -1 : undefined}
        aria-label={`Đang dùng ${LABEL[theme].toLowerCase()} – bấm để chuyển sang ${LABEL[next].toLowerCase()}`} title={`Chuyển sang ${LABEL[next].toLowerCase()}`}>
        <svg viewBox="0 0 24 24" width={17} height={17} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICON[theme]}</svg>
      </button>
    );
  }
  return (
    <div className={`theme-switch${size === "sm" ? " theme-switch--sm" : ""}`} role="group" aria-label="Chế độ giao diện">
      {(["light", "dark"] as const).map((t) => (
        <button key={t} type="button" aria-pressed={theme === t} aria-label={LABEL[t]} title={LABEL[t]} tabIndex={inert ? -1 : undefined} onClick={() => choose(t)}>
          <svg viewBox="0 0 24 24" width={size === "sm" ? 16 : 18} height={size === "sm" ? 16 : 18} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICON[t]}</svg>
        </button>
      ))}
    </div>
  );
}
