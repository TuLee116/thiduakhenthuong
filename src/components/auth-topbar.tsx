"use client";
import Link from "next/link";
import { ThemeSwitch } from "@/components/theme-switch";

export function AuthTopbar({ homeHref = "/", homeLabel = "Trang chủ" }: { homeHref?: string | null; homeLabel?: string }) {
  return (
    <div className="auth-topbar">
      {homeHref === null ? <span /> : <Link href={homeHref} className="auth-back">
        <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M19 12H5m6-6-6 6 6 6" />
        </svg>
        <span>{homeLabel}</span>
      </Link>}
      <ThemeSwitch compact />
    </div>
  );
}
