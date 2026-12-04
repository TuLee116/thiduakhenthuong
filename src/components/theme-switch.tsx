"use client";
import { useEffect, useState } from "react";

/** Chế độ giao diện: Sáng / Tối / Theo hệ thống. Lưu ở trình duyệt; script đầu trang (app/layout.tsx) áp dụng trước khi vẽ để tránh nháy sai theme. */
export type ThemeMode = "light" | "dark" | "system";
export const THEME_KEY = "tdkt-theme";

const media = () => window.matchMedia("(prefers-color-scheme: dark)");
function readMode(): ThemeMode {
  try { const m = localStorage.getItem(THEME_KEY); if (m === "light" || m === "dark" || m === "system") return m; } catch { /* bỏ qua */ }
  return "system";
}
function apply(mode: ThemeMode) {
  const dark = mode === "dark" || (mode === "system" && media().matches);
  if (dark) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
}

const ICON: Record<ThemeMode, React.ReactNode> = {
  light: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
  dark: <path d="M20.9 13.3A9 9 0 0 1 10.7 3.1 9 9 0 1 0 20.9 13.3Z" />,
  system: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M12 17v4m-4 0h8" /></>,
};
const MODES = ["light", "dark", "system"] as const;
const LABEL: Record<ThemeMode, string> = { light: "Giao diện sáng", dark: "Giao diện tối", system: "Theo hệ thống" };

export function ThemeSwitch({ size = "md", inert = false, compact = false }: { size?: "sm" | "md"; inert?: boolean; compact?: boolean }) {
  const [mode, setMode] = useState<ThemeMode>("system");
  useEffect(() => {
    setMode(readMode());
    // Đang theo hệ thống: đổi theme máy → đổi theo ngay
    const m = media();
    const onChange = () => { if (readMode() === "system") apply("system"); };
    m.addEventListener("change", onChange);
    return () => m.removeEventListener("change", onChange);
  }, []);
  const choose = (m: ThemeMode) => {
    try { localStorage.setItem(THEME_KEY, m); } catch { /* bỏ qua */ }
    apply(m);
    setMode(m);
  };
  if (compact) {
    return (
      <div className="theme-picker" title={LABEL[mode]}>
        <svg viewBox="0 0 24 24" width={17} height={17} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICON[mode]}</svg>
        <select aria-label="Chế độ giao diện" value={mode} disabled={inert} onChange={(event) => choose(event.target.value as ThemeMode)}>
          {MODES.map((option) => <option key={option} value={option}>{LABEL[option]}</option>)}
        </select>
      </div>
    );
  }
  return (
    <div className={`theme-switch${size === "sm" ? " theme-switch--sm" : ""}`} role="group" aria-label="Chế độ giao diện">
      {MODES.map((m) => (
        <button key={m} type="button" aria-pressed={mode === m} aria-label={LABEL[m]} title={LABEL[m]} tabIndex={inert ? -1 : undefined} onClick={() => choose(m)}>
          <svg viewBox="0 0 24 24" width={size === "sm" ? 16 : 18} height={size === "sm" ? 16 : 18} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICON[m]}</svg>
        </button>
      ))}
    </div>
  );
}
