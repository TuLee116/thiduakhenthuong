"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoutButton } from "@/components/client";

export type NavItem = { href: string; label: string; icon: IconName; children?: { href: string; label: string }[] };
type IconName = "home" | "chart" | "office" | "site" | "self" | "people" | "dept" | "check" | "report" | "admin";

const ICON: Record<IconName, string> = {
  home: "M3 11l9-7 9 7M5 10v10h14V10",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  office: "M4 21V5l8-2v18M12 21h8V9l-8-2M8 8v.01M8 12v.01M8 16v.01M16 12v.01M16 16v.01",
  site: "M3 21h18M6 21V10l6-5 6 5v11M9 21v-5h6v5M12 5V2",
  self: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  people: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 11a3 3 0 100-6M22 21c0-2.8-1.8-4.6-4.5-5.2",
  dept: "M4 4h16v6H4zM4 14h7v6H4zM13 14h7v6h-7z",
  check: "M4 12l5 5L20 6",
  report: "M6 3h9l5 5v13H6zM14 3v6h6M9 13h6M9 17h6",
  admin: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
};
function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={ICON[name]} />
    </svg>
  );
}

/** Menu chức năng dạng dọc (máy tính) / ngăn kéo (điện thoại) */
export function AppSidebar({ items, user, logo }: { items: NavItem[]; user: { name: string; id: string; roles: string }; logo: string | null }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]); // đổi trang → đóng ngăn kéo
  const on = (href: string, exact = false) => path === href || (!exact && path.startsWith(href + "/"));

  const brand = (
    <Link href="/" className="flex items-center gap-2.5 text-white no-underline">
      {logo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={logo} alt="Tân Minh Nhân" className="h-10 w-auto rounded-md bg-white p-0.5" />
        : <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">🏆</span>}
      <span className="text-[15px] font-extrabold leading-tight tracking-tight">Thi đua –<br /><span className="text-brand-gradient">Khen thưởng</span></span>
    </Link>
  );

  const nav = (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Chức năng">
      {items.map((it) => {
        const active = it.children ? on(it.href) : on(it.href);
        return (
          <div key={it.href}>
            <Link href={it.children ? it.children[0].href : it.href} aria-current={active && !it.children ? "page" : undefined}
              className={`side-link ${active ? "side-link--on" : ""}`}>
              <Icon name={it.icon} /><span className="truncate">{it.label}</span>
              {it.children && <span className="ml-auto text-xs opacity-60" aria-hidden>{active ? "▾" : "▸"}</span>}
            </Link>
            {it.children && active && (
              <div className="mb-1 ml-[1.15rem] mt-0.5 space-y-0.5 border-l border-white/10 pl-3">
                {it.children.map((c) => {
                  const a = on(c.href, c.href === it.href);
                  return (
                    <Link key={c.href} href={c.href} aria-current={a ? "page" : undefined} className={`side-sub ${a ? "side-sub--on" : ""}`}>{c.label}</Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  const account = (
    <div className="border-t border-white/10 p-3">
      <div className="px-1 text-sm leading-tight">
        <div className="truncate font-semibold text-white">{user.name}</div>
        <div className="truncate text-xs text-white/60">{user.id}{user.roles ? ` · ${user.roles}` : ""}</div>
      </div>
      <div className="mt-2 flex gap-2">
        <Link href="/doi-mat-khau" className="btn btn-sm flex-1">Mật khẩu</Link>
        <LogoutButton />
      </div>
    </div>
  );

  return (
    <>
      {/* Thanh trên — màn hình hẹp */}
      <div className="on-dark bg-navy-solid sticky top-0 z-30 flex items-center justify-between gap-3 px-3 py-2 text-white shadow-md lg:hidden">
        {brand}
        <button type="button" className="btn btn-sm" aria-expanded={open} aria-controls="app-sidebar" onClick={() => setOpen((v) => !v)}>
          {open ? "✕ Đóng" : "☰ Menu"}
        </button>
      </div>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      {/* Khung dọc */}
      <aside id="app-sidebar"
        className={`on-dark bg-navy-solid fixed inset-y-0 h-dvh left-0 z-40 flex w-64 flex-col text-white shadow-xl transition-transform lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:translate-x-0 lg:shadow-none ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="tmn-rule" />
        <div className="px-4 pb-1 pt-4">{brand}</div>
        {nav}
        {account}
      </aside>
    </>
  );
}
