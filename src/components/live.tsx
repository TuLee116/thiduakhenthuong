"use client";
/**
 * TỐC ĐỘ & REALTIME của khung ứng dụng:
 *  1) Tải sẵn trang (đủ số liệu) khi mở menu / rê chuột vào liên kết → bấm là hiện, không phải nhìn khung chờ.
 *  2) Hỏi nhịp dữ liệu 5 giây/lần (rất nhẹ); người khác vừa lưu → tự cập nhật số liệu đang xem.
 *     Đang gõ, đang mở hộp thoại hoặc vừa thao tác → chờ xong mới cập nhật, không làm mất nội dung đang nhập.
 */
import { useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { canPrefetch, isLive, pulseDiff } from "./live-paths";

const POLL_MS = 5_000;
const FULL = { kind: "full" as PrefetchKind };

const busyTyping = () => {
  const el = document.activeElement;
  return !!el?.closest("input, textarea, select, [contenteditable=true]") || !!document.querySelector("dialog[open], .ui-dlg-back");
};

export function useLive(onChange: () => void, menuHrefs: string[]) {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  const known = useRef<string | null>(null);
  const others = useRef(false); // người khác vừa đổi số liệu, chưa cập nhật lên màn hình
  const mine = useRef(false);   // mình vừa lưu: trang tải sẵn trước đó có thể đã cũ
  const wroteAt = useRef(0);
  const change = useRef(onChange);
  useEffect(() => { change.current = onChange; });

  // Sang trang khác sau khi có thay đổi → lấy lại số liệu mới (trang tải sẵn hiện trước, số mới thay vào sau)
  useEffect(() => {
    if (pathRef.current === path) return;
    pathRef.current = path;
    if ((others.current || mine.current) && canPrefetch(path)) { others.current = mine.current = false; router.refresh(); }
  }, [path, router]);

  useEffect(() => {
    let asking = false;
    let lastRefresh = 0;
    let ownT: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (asking || document.visibilityState !== "visible") return;
      asking = true;
      try {
        const r = await fetch("/api/me/pulse", { cache: "no-store", credentials: "same-origin" });
        if (r.ok) {
          const { v } = (await r.json()) as { v: string };
          if (known.current !== null && known.current !== v) { others.current = true; change.current(); }
          known.current = v;
        }
      } catch { /* mạng chập chờn: thử lại lần sau */ } finally { asking = false; }
      if (others.current && isLive(pathRef.current) && !busyTyping() && Date.now() - wroteAt.current > 4_000 && Date.now() - lastRefresh > 9_000) {
        others.current = false; lastRefresh = Date.now(); // nhiều người lưu liên tục: tối đa ~10 giây 1 lần
        router.refresh();
      }
    };
    const wrote = (e: Event) => {
      const v = (e as CustomEvent<string>).detail;
      if (pulseDiff(known.current, v) === "other") others.current = true;
      known.current = v; mine.current = true; wroteAt.current = Date.now();
      clearTimeout(ownT); ownT = setTimeout(() => change.current(), 1_500); // tự lưu dồn dập: gộp lại 1 lần
    };
    void tick();
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("tdkt-wrote", wrote);
    return () => { clearInterval(t); clearTimeout(ownT); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); window.removeEventListener("tdkt-wrote", wrote); };
  }, [router]);

  // Rê chuột / chạm / Tab vào liên kết bất kỳ (menu, thẻ giải, bảng) → tải sẵn trang đích
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!a || a.target || a.origin !== location.origin || !canPrefetch(a.pathname) || a.pathname === location.pathname) return;
      const href = a.pathname + a.search;
      clearTimeout(timer);
      if (e.type === "pointerover") timer = setTimeout(() => router.prefetch(href, FULL), 50); // lướt ngang qua thì bỏ
      else router.prefetch(href, FULL);
    };
    const evs = ["pointerover", "pointerdown", "focusin"] as const;
    evs.forEach((n) => document.addEventListener(n, go, { passive: true }));
    return () => { clearTimeout(timer); evs.forEach((n) => document.removeEventListener(n, go)); };
  }, [router]);

  // Tải sẵn các mục menu, giãn cách từng trang để không dồn máy chủ (trang còn mới thì trình duyệt tự bỏ qua)
  const hrefs = useRef(menuHrefs);
  useEffect(() => { hrefs.current = menuHrefs; });
  const running = useRef(false);
  const warm = useCallback(() => {
    if (running.current || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const list = hrefs.current.filter((h) => canPrefetch(h) && h !== pathRef.current).slice(0, 12);
    running.current = true;
    const next = () => {
      const h = list.shift();
      if (!h) { running.current = false; return; }
      router.prefetch(h, FULL);
      setTimeout(next, 150);
    };
    next();
  }, [router]);
  useEffect(() => { const t = setTimeout(warm, 1_500); return () => clearTimeout(t); }, [warm]);
  return warm;
}
