import Link from "next/link";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { getActor } from "@/lib/auth";
import { canOpen, POLICY_KEYS } from "@/server/services/access";
import { placeAccess } from "@/server/services/evaluations";
import { env } from "@/lib/env";
import { loginId } from "@/lib/email";
import { ROLE_LABEL } from "@/lib/labels";
import { LogoutButton } from "@/components/client";
import { NavLinks } from "@/components/nav";
import { themeImage } from "@/lib/theme";
import { Credit } from "@/components/credit";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const a = await getActor();
  if (!a) redirect("/dang-nhap");
  if (a.mustChangePassword) redirect("/doi-mat-khau");
  const has = (r: Role) => a.roles.has(r);
  const logo = themeImage("logo-trang") ?? themeImage("logo");
  // Menu chỉ hiện khối được phép vào (cùng quy tắc với màn hình khối)
  const [bks, vp, ct] = await Promise.all([canOpen(a, POLICY_KEYS.BKS), placeAccess(a, "OFFICE"), placeAccess(a, "CLUSTER")]);
  const nav: { href: string; label: string }[] = [
    { href: "/tong-quan", label: "Tổng quan" },
    ...(bks ? [{ href: "/bks", label: "Màn hình tổng" }] : []),
    ...(vp.allowed ? [{ href: "/danhgia/vp", label: "Đánh giá Văn phòng" }] : []),
    ...(ct.allowed ? [{ href: "/danhgia/ct", label: "Đánh giá Công trình" }] : []),
    { href: "/tu-danh-gia", label: "Tự đánh giá" },
    ...(has(Role.MANAGER) ? [{ href: "/danh-gia-nhan-su", label: "Đánh giá nhân sự" }] : []),
    ...(has(Role.FUNCTIONAL_BOARD) ? [{ href: "/danh-gia-phong-ban", label: "Đánh giá phòng ban" }] : []),
    ...(has(Role.FINALIZER) ? [{ href: "/cho-chot", label: "Hồ sơ chờ chốt" }] : []),
    { href: "/bao-cao", label: "Báo cáo" },
    ...(has(Role.ADMIN) ? [{ href: "/quan-tri", label: "Quản trị" }] : []),
  ];
  const roles = [...a.roles].filter((r) => r !== Role.EMPLOYEE).map((r) => ROLE_LABEL[r]);
  return (
    <div className="min-h-screen">
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">
          MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA, KHÔNG DÙNG CHO QUYẾT ĐỊNH KHEN THƯỞNG
        </div>
      )}
      <header className="on-dark bg-navy-solid sticky top-0 z-20 text-white shadow-md">
        <div className="digital-grid">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
          <Link href="/" className="flex items-center gap-2 text-white no-underline">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="Tân Minh Nhân" className="h-9 w-auto rounded-md bg-white p-0.5" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">🏆</span>
            )}
            <span className="text-base font-extrabold tracking-tight">Thi đua – <span className="text-brand-gradient">Khen thưởng</span></span>
          </Link>
          <nav className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto pb-1 md:order-none md:w-auto md:pb-0">
            <NavLinks items={nav} />
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden text-right leading-tight sm:block">
              <span className="block font-semibold">{a.fullName}</span>
              <span className="block text-xs text-white/70">{a.email ? loginId(a.email) : a.code}{roles.length ? ` · ${roles.join(", ")}` : ""}</span>
            </span>
            <Link href="/doi-mat-khau" className="btn btn-sm">Mật khẩu</Link>
            <LogoutButton />
          </div>
        </div>
        </div>
        <div className="tmn-rule" />
      </header>
      <main className="mx-auto max-w-7xl space-y-4 p-3 md:p-5">{children}</main>
      <footer className="mx-auto max-w-7xl px-3 pb-6 pt-2 text-center text-xs text-slate-400 md:px-5"><Credit /></footer>
    </div>
  );
}
