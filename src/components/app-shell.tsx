"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { LogoutButton } from "@/components/client";
import { useLive } from "@/components/live";
import { ThemeSwitch } from "@/components/theme-switch";
import { NOTICE } from "@/config/notice";

// Icon nét mảnh theo bộ lucide (ISC) — vẽ trực tiếp, không thêm thư viện
const ICON = {
  help: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
  home: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  chart: "M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3",
  office: "M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18zM6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4",
  site: "M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1zM10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5M4 15v-3a6 6 0 0 1 6-6M14 6a6 6 0 0 1 6 6v3",
  self: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  userPlus: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6",
  briefcase: "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16M20 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2z",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  dept: "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83zM22 17.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65M22 12.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65",
  check: "M9 2h6v4H9zM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 14l2 2 4-4",
  report: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8",
  admin: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
  award: "M12 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 12.9 7 22l5-3 5 3-1.2-9.1",
  refresh: "M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6",
  bell: "M10.27 21a2 2 0 0 0 3.46 0M3.26 15.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.41 5.96-2.74 7.33",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41",
  moon: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M18 6 6 18M6 6l12 12",
  key: "M2.59 18.41A2 2 0 0 0 2 19.83V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.17a2 2 0 0 0 1.42-.59l.81-.81a6.5 6.5 0 1 0-4.24-4.24zM16.5 8a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z",
  arrow: "M5 12h14M12 5l7 7-7 7",
} as const;
export type IconName = keyof typeof ICON;
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={ICON[name]} />
    </svg>
  );
}

/** Chữ viết tắt avatar: chữ đầu của từ đầu + từ cuối (bỏ phần trong ngoặc) — "Ban Kiểm soát" → BS */
function initials(name: string) {
  const w = name.replace(/\([^)]*\)/g, "").trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "?") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
}

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; exact?: boolean; children?: { href: string; label: string }[] };
export type NavGroup = { title: string; items: NavItem[] };
type Task = { key: string; href: string; title: string; sub: string; tone: "info" | "warn" };

function useOutside<T extends HTMLElement = HTMLDivElement>(open: boolean, close: () => void, ignore?: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      const t = e.target as Element;
      if (ignore && t.closest?.(ignore)) return;
      if (ref.current && !ref.current.contains(t)) close();
    };
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [open, close, ignore]);
  return ref;
}

/** Khung ứng dụng 3 phần: menu dọc trái · thanh trên · nội dung giữa */
export function AppShell({ groups, user, logo, tasks: tasks0, credit, notices, children, help = true }: {
  help?: boolean;
  groups: NavGroup[]; user: { name: string; id: string; roles: string }; logo: string | null; tasks: Task[]; credit: React.ReactNode; notices?: React.ReactNode; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  // Máy tính: menu tự ẩn thành dải biểu tượng; rê chuột vào thì hiện, bấm vào thì giữ, bấm ra ngoài thì ẩn lại
  const [side, setSide] = useState<"rail" | "peek" | "hold">("rail");
  const peekT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sideRef = useOutside<HTMLElement>(side === "hold", () => setSide("rail"), '[aria-controls="app-sidebar"]');
  const desk = () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
  const [bell, setBell] = useState(false);
  // Chuông thông báo: cập nhật ngay khi có số liệu mới (useLive), khi quay lại tab và dự phòng mỗi 60 giây — không tải lại trang
  const [tasks, setTasks] = useState<Task[]>(tasks0);
  useEffect(() => setTasks(tasks0), [tasks0]);
  const pullTasks = useRef(async () => {
    try { const r = await fetch("/api/me/tasks", { cache: "no-store", credentials: "same-origin" }); if (r.ok) setTasks(await r.json()); } catch { /* mạng chập chờn: thử lại lần sau */ }
  });
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void pullTasks.current(); };
    const t = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); };
  }, []);
  // Tải sẵn trang + tự cập nhật số liệu
  const warm = useLive(() => void pullTasks.current(), groups.flatMap((g) => g.items.map((i) => (i.children ? i.children[0].href : i.href))));
  useEffect(() => { if (menu || side !== "rail") warm(); }, [menu, side, warm]);
  const [refreshing, startRefresh] = useTransition();
  const [acct, setAcct] = useState(false);
  const [q, setQ] = useState("");
  const [qOpen, setQOpen] = useState(false);
  const [subOpen, setSubOpen] = useState<Record<string, boolean>>({});
  const bellRef = useOutside(bell, () => setBell(false));
  const acctRef = useOutside(acct, () => setAcct(false));
  const qRef = useOutside(qOpen, () => setQOpen(false));
  useEffect(() => { setMenu(false); setBell(false); setAcct(false); setQOpen(false); setSubOpen({}); }, [path]);
  // Nút "Quay lại": ghi lối đi trong phiên (giữ cả đợt / bộ lọc ở tham số), quay về trang trước đó trong hệ thống
  const [back, setBack] = useState<{ href: string; label: string } | null>(null);
  useEffect(() => {
    const here = location.pathname + location.search;
    let st: string[] = [];
    try { st = JSON.parse(sessionStorage.getItem("tdkt-nav") ?? "[]"); } catch {}
    // Tổng quan là trang gốc: không có nút quay lại, lối đi bắt đầu lại từ đây
    const home = location.pathname === "/" || location.pathname === "/tong-quan";
    if (home) st = [here];
    else if (st[st.length - 1] !== here) { if (st.length >= 2 && st[st.length - 2] === here) st.pop(); else st.push(here); }
    st = st.slice(-30);
    try { sessionStorage.setItem("tdkt-nav", JSON.stringify(st)); } catch {}
    const prev = st.length >= 2 ? st[st.length - 2] : null;
    const prevPath = prev?.split("?")[0] ?? "";
    const hit = [...flat].sort((a, b) => b.href.length - a.href.length).find((x) => prevPath === x.href || prevPath.startsWith(x.href + "/"));
    const parent = groups.flatMap((g) => g.items).find((i) => i.children?.some((c) => c.href === hit?.href) && i.href !== hit?.href);
    setBack(prev && prevPath !== location.pathname ? { href: prev, label: hit ? (parent ? `${parent.label} · ${hit.label}` : hit.label) : "trang trước" } : null);
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  const on = (href: string, exact = false) => path === href || (!exact && path.startsWith(href + "/"));
  const flat = useMemo(() => groups.flatMap((g) => g.items.flatMap((i) => [{ href: i.href, label: i.label, exact: !!i.children || !!i.exact }, ...(i.children ?? []).map((c) => ({ href: c.href, label: c.label, exact: c.href === i.href }))])), [groups]);
  const title = [...flat].sort((a, b) => b.href.length - a.href.length).find((x) => on(x.href, x.exact))?.label ?? (path.startsWith("/doi-mat-khau") ? "Đổi mật khẩu" : path.startsWith("/de-xuat/") ? "Phiếu đề xuất khen thưởng" : "Thi đua – Khen thưởng");
  // Đường dẫn ngắn phía trên tiêu đề: Nhóm menu › mục cha
  const crumb = useMemo(() => {
    for (const g of groups) for (const i of g.items) {
      const kids = i.children ?? [];
      if (kids.some((c) => on(c.href, c.href === i.href)) || on(i.href, i.exact)) return kids.length ? [g.title, i.label] : g.title === "Chính" ? [] : [g.title];
    }
    return [] as string[];
  }, [groups, path]); // eslint-disable-line react-hooks/exhaustive-deps
  const results = q.trim() ? flat.filter((x) => x.label.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const submitSearch = () => {
    const trimmed = q.trim();
    if (!trimmed) return;
    router.push(results[0] && results[0].label.toLowerCase() === trimmed.toLowerCase() ? results[0].href : `/bao-cao?q=${encodeURIComponent(trimmed)}`);
    setMenu(false);
    setQOpen(false);
  };

  const sidebar = (
    <aside id="app-sidebar" ref={sideRef} data-mode={side}
      onMouseEnter={() => { if (peekT.current) clearTimeout(peekT.current); }}
      onMouseLeave={() => { if (peekT.current) clearTimeout(peekT.current); peekT.current = setTimeout(() => setSide((s) => (s === "peek" ? "rail" : s)), 150); }}
      onMouseDown={() => { if (desk()) setSide("hold"); }}
      onFocus={() => { if (desk()) setSide((s) => (s === "rail" ? "peek" : s)); }}
      onBlur={(e) => { if (desk() && !e.currentTarget.contains(e.relatedTarget as Node)) setSide((s) => (s === "peek" ? "rail" : s)); }}
      className={`shell-side fixed inset-y-0 left-0 z-40 flex h-dvh w-[272px] flex-col transition-[transform,width,box-shadow] duration-200 lg:translate-x-0 ${menu ? "translate-x-0 shadow-2xl" : "-translate-x-full"}`}>
      <div className="shell-brandbar flex h-[88px] shrink-0 items-center justify-between gap-2 px-4">
        <Link href="/" prefetch={false} aria-label="Thi đua – Khen thưởng · Trang chủ" className="shell-logo flex min-w-0 flex-1 items-center justify-center no-underline">
          {logo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={logo} alt="Tân Minh Nhân" referrerPolicy="no-referrer" className="h-14 w-auto max-w-full object-contain" />
            : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white">TMN</span>}
        </Link>
        <button type="button" className="shell-icon-btn lg:hidden" aria-label="Đóng menu" onClick={() => setMenu(false)}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="px-3 pt-3 md:hidden">
        <label className="shell-search flex items-center gap-2 rounded-xl px-3 py-2">
          <Icon name="search" size={16} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") submitSearch(); }}
            placeholder="Tìm chức năng, họ tên…"
            aria-label="Tìm kiếm trên di động"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4 pt-2" aria-label="Chức năng">
        {groups.map((g) => (
          <div key={g.title} className="mt-3 first:mt-1">
            <div className="shell-group px-3 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-[0.12em]">{g.title}</div>
            {g.items.map((it) => {
              const active = on(it.href, it.exact);
              const open = !!it.children && (subOpen[it.href] ?? active);
              const toggle = () => setSubOpen((m) => ({ ...m, [it.href]: !open }));
              const link = (
                <Link prefetch={false} href={it.children ? it.children[0].href : it.href} aria-current={active && !it.children ? "page" : undefined} className={`shell-link ${active ? "shell-link--on" : ""} ${it.children ? "pr-10" : ""}`}
                  onClick={(e) => { if (!it.children) return; if (active) { e.preventDefault(); toggle(); } else setSubOpen((m) => ({ ...m, [it.href]: true })); }}>
                  <Icon name={it.icon} /><span className="shell-label truncate">{it.label}</span>
                  {!!it.badge && <span className="shell-badge ml-auto tabular-nums" aria-label={`${it.badge} việc chờ`}>{it.badge}</span>}
                </Link>
              );
              return (
                <div key={it.href}>
                  {it.children ? (
                    <div className="relative">
                      {link}
                      <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? `Thu gọn ${it.label}` : `Mở rộng ${it.label}`}
                        className="shell-caret absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
                          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}><path d="m6 9 6 6 6-6" /></svg>
                      </button>
                    </div>
                  ) : link}
                  {it.children && open && (
                    <div className="mb-1 ml-[1.35rem] mt-0.5 space-y-0.5 border-l border-[var(--shell-line)] pl-3">
                      {it.children.map((c) => {
                        const a = on(c.href, c.href === it.href);
                        return <Link key={c.href} prefetch={false} href={c.href} aria-current={a ? "page" : undefined} className={`shell-sub ${a ? "shell-sub--on" : ""}`}>{c.label}</Link>;
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="shell-help shrink-0 border-t border-[var(--shell-line)] px-5 py-2.5 text-[11.5px] leading-snug">
        {help && <Link href="/huong-dan" prefetch={false} className="shell-help-link">Hướng dẫn sử dụng</Link>}
        <div className="mt-0.5">{NOTICE.sidebar}</div>
      </div>
    </aside>
  );

  return (
    <div className="app-shell min-h-screen lg:flex" data-side={side}>
      {menu && <div className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px] lg:hidden" onClick={() => setMenu(false)} aria-hidden />}
      {/* Máy tính: rê chuột sát mép trái màn hình → hiện menu tạm (nút Menu chỉ bấm, không mở khi rê để nội dung không giật) */}
      {side === "rail" && <div className="shell-edge" aria-hidden onMouseEnter={() => { if (!desk()) return; if (peekT.current) clearTimeout(peekT.current); peekT.current = setTimeout(() => setSide((s) => (s === "rail" ? "peek" : s)), 120); }} onMouseLeave={() => { if (peekT.current && side === "rail") clearTimeout(peekT.current); }} />}
      {sidebar}
      {/* Cột nội dung: dịch sang phải theo menu khi menu hiện (không bị menu che) */}
      <div className="shell-col flex min-h-screen min-w-0 flex-1 flex-col">
        {notices}
        <header className="shell-top sticky top-0 z-20 h-16">
          <div className="shell-frame flex h-full items-center gap-2.5 sm:gap-3">
            <button type="button" className="shell-icon-btn shell-menu-btn shrink-0" aria-label={side === "hold" ? "Ẩn menu" : "Hiện menu"} aria-expanded={side !== "rail"} aria-controls="app-sidebar"
              onClick={() => { if (!desk()) return setMenu(true); setSide((s) => (s === "hold" ? "rail" : "hold")); }}><Icon name="menu" /><span className="shell-menu-txt">Menu</span></button>
            {back && (
              <Link href={back.href} className="shell-back" title={`Quay lại: ${back.label}`}
                onClick={(e) => { if (window.history.length > 1) { e.preventDefault(); router.back(); } }}>
                <span aria-hidden>←</span><span className="hidden max-w-[16rem] truncate sm:inline">{back.label}</span><span className="sr-only sm:hidden">Quay lại</span>
              </Link>
            )}
            <div className="min-w-0 flex-1 md:max-w-[36%] md:flex-none">
              {crumb.length > 0 && <div className="shell-crumb hidden truncate md:block">{crumb.join("  ›  ")}</div>}
              <div className="shell-title truncate text-[16px] font-bold tracking-[-0.01em] md:text-[17px]">{title}</div>
            </div>
            <div className="hidden min-w-0 flex-1 justify-center px-2 md:flex">
              <div ref={qRef} className="shell-searchbox relative w-full max-w-xl">
                <label className="shell-search flex items-center gap-2 rounded-xl px-3 py-2">
                  <Icon name="search" size={16} />
                  <input value={q} onChange={(e) => { setQ(e.target.value); setQOpen(true); }} onFocus={() => setQOpen(true)}
                    onKeyDown={(e) => { if (e.key === "Enter") submitSearch(); }}
                    placeholder="Tìm chức năng, họ tên…" aria-label="Tìm kiếm" className="w-full bg-transparent text-sm outline-none" />
                  <kbd className="shell-kbd hidden lg:inline">Enter</kbd>
                </label>
                {qOpen && q.trim() && (
                  <div className="shell-pop absolute right-0 mt-2 w-full overflow-hidden rounded-xl py-1">
                    {results.map((r) => <Link key={r.href} href={r.href} className="shell-pop-item">Mở: {r.label}</Link>)}
                    <Link href={`/bao-cao?q=${encodeURIComponent(q.trim())}`} className="shell-pop-item">Tìm hồ sơ “{q.trim()}” trong Báo cáo</Link>
                  </div>
                )}
              </div>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
              <button type="button" className={`shell-icon-btn ${refreshing ? "shell-spin" : ""}`} aria-label="Làm mới dữ liệu" title="Làm mới dữ liệu (số liệu, việc chờ)" disabled={refreshing}
                onClick={() => { void pullTasks.current(); startRefresh(() => router.refresh()); }}>
                <Icon name="refresh" />
              </button>
              <div ref={bellRef} className="relative">
                <button type="button" className="shell-icon-btn relative" aria-label={`Thông báo: ${tasks.length} việc chờ`} aria-expanded={bell} onClick={() => setBell((v) => !v)}>
                  <Icon name="bell" />
                  {tasks.length > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-tmn-red px-1 text-[10px] font-bold tabular-nums text-white">{tasks.length}</span>}
                </button>
                {bell && (
                  <div className="shell-pop absolute right-0 mt-2 w-80 overflow-hidden rounded-xl">
                    <div className="border-b border-[var(--shell-line)] px-4 py-3 text-sm font-bold">Việc đang chờ bạn</div>
                    {tasks.length === 0 ? <div className="px-4 py-6 text-center text-sm opacity-70">Không có việc nào đang chờ.</div> : (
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
              <div className="hidden sm:block">
                <ThemeSwitch compact />
              </div>
              <div ref={acctRef} className="relative ml-0.5 border-l border-[var(--shell-line)] pl-2.5 sm:ml-1 sm:pl-3">
                <button type="button" className="flex items-center gap-2.5 rounded-lg py-0.5 text-left" aria-expanded={acct} onClick={() => setAcct((v) => !v)}>
                  <span className="hidden leading-tight sm:block">
                    <span className="shell-title block max-w-56 truncate text-sm font-bold" title={user.name}>{user.name}</span>
                    <span className="block max-w-56 truncate text-xs opacity-65" title={user.roles}>{user.roles || "CBNV"}</span>
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-teal-brand text-[13px] font-bold tracking-tight text-white shadow-sm" aria-hidden>
                    {initials(user.name)}
                  </span>
                </button>
                {acct && (
                  <div className="shell-pop absolute right-0 mt-2 w-64 overflow-hidden rounded-xl">
                    <div className="border-b border-[var(--shell-line)] px-4 py-3">
                      <div className="text-sm font-bold">{user.name}</div>
                      {user.roles && <div className="text-xs opacity-80">{user.roles}</div>}
                      <div className="text-xs opacity-65">ID: {user.id}</div>
                    </div>
                    <div className="flex items-center justify-between border-b border-[var(--shell-line)] px-4 py-2.5 sm:hidden">
                      <span className="text-xs font-medium opacity-75">Giao diện</span>
                      <ThemeSwitch compact />
                    </div>
                    <Link href="/doi-mat-khau" className="shell-pop-item !flex items-center gap-2"><Icon name="key" size={16} />Đổi mật khẩu</Link>
                    <div className="border-t border-[var(--shell-line)] p-2"><LogoutButton /></div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" aria-hidden referrerPolicy="no-referrer" className="shell-watermark" />
        )}
        <main className="shell-frame flex-1 space-y-5 py-4 lg:py-6">{children}</main>
        <footer className="shell-credit shell-frame pb-5 pt-3 text-center text-xs">{credit}</footer>
      </div>
    </div>
  );
}
