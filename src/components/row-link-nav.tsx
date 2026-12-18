"use client";
/**
 * Bấm vào bất kỳ chỗ nào trên dòng bảng có liên kết chi tiết (a.row-link) → mở chi tiết.
 * Bỏ qua khi bấm vào nút / ô nhập / liên kết khác, hoặc đang bôi đen chữ. Ctrl/⌘ + bấm → mở tab mới.
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function RowLinkNav() {
  const router = useRouter();
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (e.button !== 0 || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (!t || t.closest("a, button, input, select, textarea, label, summary, details[open] .acc-menu")) return;
      const tr = t.closest("tr");
      const a = tr?.querySelector<HTMLAnchorElement>("a.row-link");
      if (!a || (window.getSelection()?.toString() ?? "").length > 0) return;
      if (e.ctrlKey || e.metaKey) window.open(a.href, "_blank");
      else router.push(a.getAttribute("href") ?? a.href);
    };
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, [router]);
  return null;
}
