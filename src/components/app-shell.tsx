"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { LogoutButton } from "@/components/client";

type IconName = "home" | "chart" | "office" | "site" | "self" | "people" | "dept" | "check" | "report" | "admin" | "bell" | "search" | "sun" | "moon" | "menu" | "key";
const ICON: Record<IconName, string> = {
  home: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  office: "M4 21V5l8-2v18M12 21h8V9l-8-2M8 8v.01M8 12v.01M8 16v.01M16 12v.01M16 16v.01",
  site: "M3 21h18M6 21V10l6-5 6 5v11M9 21v-5h6v5M12 5V2",
  self: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  people: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 11a3 3 0 100-6M22 21c0-2.8-1.8-4.6-4.5-5.2",
  dept: "M4 4h16v6H4zM4 14h7v6H4zM13 14h7v6h-7z",
  check: "M9 11l3 3 8-8M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9",
  report: "M6 3h9l5 5v13H6zM14 3v6h6M9 13h6M9 17h6",
  admin: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
  bell: "M18 16v-5a6 6 0 10-12 0v5l-2 2h16zM10 21h4",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4",
  sun: "M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
  menu: "M3 6h18M3 12h18M3 18h18",
  key: "M15 7a4 4 0 11-3.9 4.9L3 20v-3h3v-3h3l1.1-1.1A4 4 0 0115 7z",
};
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={ICON[name]} />
    </svg>
  );
}

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; children?: { href: string; label: string }[] };
export type NavGroup = { title: string; items: NavItem[] };
type Task = { key: string; href: string; title: string; sub: string; tone: "info" | "warn" };

function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light"), []);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("tdkt-theme", next); } catch { /* bỏ qua */ }
    setTheme(next);
  };
  return { theme, toggle };
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [open, close]);
  return ref;
}

/** Khung ứng dụng 3 phần: menu dọc trái · thanh trên · nội dung giữa */
export function AppShell({ groups, user, logo, tasks, credit, children }: {
  groups: NavGroup[]; user: { name: string; id: string; roles: string }; logo: string | null; tasks: Task[]; credit: React.ReactNode; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const [acct, setAcct] = useState(false);
  const [q, setQ] = useState("");
  const [qOpen, setQOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const bellRef = useOutside(bell, () => setBell(false));
  const acctRef = useOutside(acct, () => setAcct(false));
  const qRef = useOutside(qOpen, () => setQOpen(false));
  useEffect(() => { setMenu(false); setBell(false); setAcct(false); setQOpen(false); }, [path]);

  const on = (href: string, exact = false) => path === href || (!exact && path.startsWith(href + "/"));
  const flat = useMemo(() => groups.flatMap((g) => g.items.flatMap((i) => [{ href: i.href, label: i.label, exact: !!i.children }, ...(i.children ?? []).map((c) => ({ href: c.href, label: c.label, exact: c.href === i.href }))])), [groups]);
  const title = [...flat].sort((a, b) => b.href.length - a.href.length).find((x) => on(x.href, x.exact))?.label ?? "Thi đua – Khen thưởng";
  const results = q.trim() ? flat.filter((x) => x.label.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];

  const sidebar = (
    <aside id="app-sidebar" className={`shell-side fixed inset-y-0 left-0 z-40 flex h-dvh w-64 flex-col transition-transform lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 ${menu ? "translate-x-0 shadow-2xl" : "-translate-x-full"}`}>
      <Link href="/" className="flex items-center gap-3 px-5 py-5 no-underline">
        {logo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={logo} alt="Tân Minh Nhân" className="h-10 w-auto" />
          : <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">🏆</span>}
        <span className="shell-brand text-[15px] font-extrabold leading-tight tracking-tight">Thi đua –<br />Khen thưởng</span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Chức năng">
        {groups.map((g) => (
          <div key={g.title} className="mt-3 first:mt-1">
            <div className="shell-group px-3 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-[0.12em]">{g.title}</div>
            {g.items.map((it) => {
              const active = on(it.href);
              return (
                <div key={it.href}>
                  <Link href={it.children ? it.children[0].href : it.href} aria-current={active && !it.children ? "page" : undefined} className={`shell-link ${active ? "shell-link--on" : ""}`}>
                    <Icon name={it.icon} /><span className="truncate">{it.label}</span>
                    {!!it.badge && <span className="shell-badge ml-auto" aria-label={`${it.badge} việc chờ`}>{it.badge}</span>}
                    {it.children && <span className="ml-auto text-xs opacity-60" aria-hidden>{active ? "▾" : "▸"}</span>}
                  </Link>
                  {it.children && active && (
                    <div className="mb-1 ml-[1.35rem] mt-0.5 space-y-0.5 border-l border-[var(--shell-line)] pl-3">
                      {it.children.map((c) => {
                        const a = on(c.href, c.href === it.href);
                        return <Link key={c.href} href={c.href} aria-current={a ? "page" : undefined} className={`shell-sub ${a ? "shell-sub--on" : ""}`}>{c.label}</Link>;
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="mx-3 mb-4 rounded-xl p-3 shell-card-soft">
        <div className="text-xs font-semibold">Cần hỗ trợ?</div>
        <div className="mt-0.5 text-xs opacity-70">Liên hệ Ban Kiểm soát để được cấp quyền hoặc cấp lại mật khẩu.</div>
      </div>
    </aside>
  );

  return (
    <div className="app-shell min-h-screen lg:flex">
      {menu && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMenu(false)} aria-hidden />}
      {sidebar}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="shell-top sticky top-0 z-20 flex items-center gap-3 px-3 py-3 md:px-6 lg:px-8">
          <button type="button" className="shell-icon-btn lg:hidden" aria-label="Mở menu" aria-expanded={menu} aria-controls="app-sidebar" onClick={() => setMenu(true)}><Icon name="menu" /></button>
          <div className="shell-title min-w-0 truncate text-lg font-extrabold md:text-xl">{title}</div>
          <div className="ml-auto flex items-center gap-1.5 md:gap-2">
            <div ref={qRef} className="relative hidden md:block">
              <label className="shell-search flex items-center gap-2 rounded-xl px-3 py-2">
                <Icon name="search" size={16} />
                <input value={q} onChange={(e) => { setQ(e.target.value); setQOpen(true); }} onFocus={() => setQOpen(true)}
                  onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) { router.push(results[0] && results[0].label.toLowerCase() === q.trim().toLowerCase() ? results[0].href : `/bao-cao?q=${encodeURIComponent(q.trim())}`); } }}
                  placeholder="Tìm chức năng, họ tên…" aria-label="Tìm kiếm" className="w-56 bg-transparent text-sm outline-none lg:w-72" />
              </label>
              {qOpen && q.trim() && (
                <div className="shell-pop absolute right-0 mt-2 w-full overflow-hidden rounded-xl py-1">
                  {results.map((r) => <Link key={r.href} href={r.href} className="shell-pop-item">Mở: {r.label}</Link>)}
                  <Link href={`/bao-cao?q=${encodeURIComponent(q.trim())}`} className="shell-pop-item">Tìm hồ sơ “{q.trim()}” trong Báo cáo</Link>
                </div>
              )}
            </div>
            <div ref={bellRef} className="relative">
              <button type="button" className="shell-icon-btn relative" aria-label={`Thông báo: ${tasks.length} việc chờ`} aria-expanded={bell} onClick={() => setBell((v) => !v)}>
                <Icon name="bell" />
                {tasks.length > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-tmn-red px-1 text-[10px] font-bold text-white">{tasks.length}</span>}
              </button>
              {bell && (
                <div className="shell-pop absolute right-0 mt-2 w-80 overflow-hidden rounded-xl">
                  <div className="border-b border-[var(--shell-line)] px-4 py-3 text-sm font-bold">Việc đang chờ bạn</div>
                  {tasks.length === 0 ? <div className="px-4 py-6 text-center text-sm opacity-70">Không có việc nào đang chờ 🎉</div> : (
                    <ul className="max-h-96 overflow-auto py-1">
                      {tasks.map((t) => (
                        <li key={t.key}><Link href={t.href} className="shell-pop-item flex gap-3">
                          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.tone === "warn" ? "bg-amber-500" : "bg-brand-600"}`} aria-hidden />
                          <span><span className="block font-semibold">{t.title}</span><span className="block text-xs opacity-70">{t.sub}</span></span>
                        </Link></li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <button type="button" className="shell-icon-btn" onClick={toggle} aria-label={theme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"} title={theme === "dark" ? "Chế độ sáng" : "Chế độ tối"}>
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>
            <div ref={acctRef} className="relative ml-1 border-l border-[var(--shell-line)] pl-3">
              <button type="button" className="flex items-center gap-2.5 text-left" aria-expanded={acct} onClick={() => setAcct((v) => !v)}>
                <span className="hidden leading-tight sm:block">
                  <span className="shell-title block max-w-44 truncate text-sm font-bold">{user.name}</span>
                  <span className="block max-w-44 truncate text-xs opacity-60">{user.roles || "CBNV"}</span>
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-teal-brand text-sm font-bold text-white" aria-hidden>
                  {(user.name.replace(/\([^)]*\)/g, "").trim().split(/\s+/).pop() ?? "?").charAt(0).toUpperCase()}
                </span>
              </button>
              {acct && (
                <div className="shell-pop absolute right-0 mt-2 w-64 overflow-hidden rounded-xl">
                  <div className="border-b border-[var(--shell-line)] px-4 py-3">
                    <div className="text-sm font-bold">{user.name}</div>
                    <div className="text-xs opacity-60">ID: {user.id}</div>
                  </div>
                  <Link href="/doi-mat-khau" className="shell-pop-item flex items-center gap-2"><Icon name="key" size={16} />Đổi mật khẩu</Link>
                  <div className="border-t border-[var(--shell-line)] p-2"><LogoutButton /></div>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="w-full max-w-[1680px] flex-1 space-y-5 px-3 py-4 md:px-6 lg:px-8 lg:py-6">{children}</main>
        <footer className="shell-credit w-full max-w-[1680px] px-3 pb-5 pt-3 text-center text-xs md:px-6 lg:px-8">{credit}</footer>
      </div>
    </div>
  );
}
