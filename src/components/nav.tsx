"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Menu trên thanh tiêu đề — tô sáng mục đang mở */
export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <>
      {items.map((n) => {
        const on = path === n.href || path.startsWith(n.href + "/");
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={`relative whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm no-underline transition ${on ? "bg-white/15 font-semibold text-white" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
          >
            {n.label}
            {on && <span className="absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-sky-light to-teal-brand" />}
          </Link>
        );
      })}
    </>
  );
}
