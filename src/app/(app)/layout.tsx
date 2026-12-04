import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { canAdmin, getActor } from "@/lib/auth";
import { canOpen, POLICY_KEYS } from "@/server/services/access";
import { placeAccess } from "@/server/services/evaluations";
import { env } from "@/lib/env";
import { loginId } from "@/lib/email";
import { ROLE_LABEL } from "@/lib/labels";
import { AppSidebar, type NavItem } from "@/components/sidebar";
import { ADMIN_MODULES, OWNER_ONLY } from "@/config/admin-modules";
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
  // Mục Quản trị: chủ hệ thống thấy tất cả + Phân quyền; người khác chỉ mục được cấp
  const adminNav = [
    ...ADMIN_MODULES.filter((m) => canAdmin(a, m.key)).map((m) => ({ href: m.href, label: m.label })),
    ...(a.isOwner ? [{ href: OWNER_ONLY.href, label: OWNER_ONLY.label }] : []),
  ];
  const nav: NavItem[] = [
    { href: "/tong-quan", label: "Tổng quan", icon: "home" },
    ...(bks ? [{ href: "/bks", label: "Màn hình tổng", icon: "chart" as const }] : []),
    ...(vp.allowed ? [{ href: "/danhgia/vp", label: "Đánh giá Văn phòng", icon: "office" as const }] : []),
    ...(ct.allowed ? [{ href: "/danhgia/ct", label: "Đánh giá Công trình", icon: "site" as const }] : []),
    { href: "/tu-danh-gia", label: "Tự đánh giá", icon: "self" },
    ...(has(Role.MANAGER) ? [{ href: "/danh-gia-nhan-su", label: "Đánh giá nhân sự", icon: "people" as const }] : []),
    ...(has(Role.FUNCTIONAL_BOARD) ? [{ href: "/danh-gia-phong-ban", label: "Đánh giá phòng ban", icon: "dept" as const }] : []),
    ...(has(Role.FINALIZER) ? [{ href: "/cho-chot", label: "Hồ sơ chờ chốt", icon: "check" as const }] : []),
    { href: "/bao-cao", label: "Báo cáo", icon: "report" },
    ...(adminNav.length ? [{ href: "/quan-tri", label: "Quản trị", icon: "admin" as const, children: adminNav }] : []),
  ];
  const roles = [...a.roles].filter((r) => r !== Role.EMPLOYEE).map((r) => ROLE_LABEL[r]);
  return (
    <div className="min-h-screen lg:flex">
      <AppSidebar items={nav} logo={logo} user={{ name: a.fullName, id: a.email ? loginId(a.email) : a.code, roles: roles.join(", ") }} />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {env.appEnv !== "production" && (
          <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">
            MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA, KHÔNG DÙNG CHO QUYẾT ĐỊNH KHEN THƯỞNG
          </div>
        )}
        <main className="w-full max-w-[1680px] flex-1 space-y-5 px-3 py-4 md:px-6 lg:px-8 lg:py-6">{children}</main>
        <footer className="w-full max-w-[1680px] px-3 pb-5 pt-3 text-center text-xs text-slate-400 md:px-6 lg:px-8"><Credit /></footer>
      </div>
    </div>
  );
}
