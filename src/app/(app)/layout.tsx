import Link from "next/link";
import { redirect } from "next/navigation";
import { LocationType, Role } from "@prisma/client";
import { getActor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canOpen, POLICY_KEYS } from "@/server/services/access";
import { env } from "@/lib/env";
import { loginId } from "@/lib/email";
import { ROLE_LABEL } from "@/lib/labels";
import { LogoutButton } from "@/components/client";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const a = await getActor();
  if (!a) redirect("/dang-nhap");
  if (a.mustChangePassword) redirect("/doi-mat-khau");
  const has = (r: Role) => a.roles.has(r);
  const [bks, me] = await Promise.all([
    canOpen(a, POLICY_KEYS.BKS),
    prisma.user.findUnique({ where: { id: a.id }, select: { location: { select: { type: true } } } }),
  ]);
  // CBNV thường thấy màn hình đúng nơi làm việc; người duyệt/chốt/BĐH thấy cả hai
  const reviewer = has(Role.MANAGER) || has(Role.FINALIZER) || has(Role.FUNCTIONAL_BOARD);
  const atSite = me?.location.type === LocationType.CLUSTER;
  const nav: { href: string; label: string }[] = [
    { href: "/", label: "Tổng quan" },
    ...(bks ? [{ href: "/bks", label: "Màn hình tổng" }] : []),
    ...(reviewer || !atSite ? [{ href: "/danhgia/vp", label: "Đánh giá VP" }] : []),
    ...(reviewer || atSite ? [{ href: "/danhgia/bch", label: "Đánh giá BCH" }] : []),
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
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
          <Link href="/" className="font-semibold text-brand-800 no-underline">🏆 Thi đua – Khen thưởng</Link>
          <nav className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto pb-1 md:order-none md:w-auto md:pb-0">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap rounded px-2 py-1 text-sm text-slate-700 no-underline hover:bg-slate-100">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden text-right leading-tight sm:block">
              <span className="block font-medium">{a.fullName}</span>
              <span className="block text-xs text-slate-500">{a.email ? loginId(a.email) : a.code}{roles.length ? ` · ${roles.join(", ")}` : ""}</span>
            </span>
            <Link href="/doi-mat-khau" className="btn btn-sm">Mật khẩu</Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-4 p-3 md:p-5">{children}</main>
    </div>
  );
}
