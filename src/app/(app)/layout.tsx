import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { canAdmin, getActor } from "@/lib/auth";
import { canOpen, canSeeOverview, POLICY_KEYS } from "@/server/services/access";
import { placeAccess } from "@/server/services/evaluations";
import { myTasks } from "@/server/services/dashboard";
import { hasSiteKpiAccess } from "@/server/services/site-kpi-sheets";
import { hasBchAccess } from "@/server/services/bch-kpi-sheets";
import { isRepresentative } from "@/server/services/proposals";
import { hasEssayAccess, myEssayTasks } from "@/server/services/essay";
import { canManageLeaders } from "@/server/services/leaders";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import { periodScope } from "@/lib/demo";
import { loginId } from "@/lib/email";
import { ROLE_LABEL } from "@/lib/labels";
import { AppShell, type NavGroup } from "@/components/app-shell";
import { ADMIN_MODULES, OWNER_ONLY } from "@/config/admin-modules";
import { themeImage } from "@/lib/theme";
import { Credit } from "@/components/credit";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const a = await getActor();
  if (!a) redirect("/dang-nhap");
  if (a.mustChangePassword) redirect("/doi-mat-khau");
  const has = (r: Role) => a.roles.has(r);
  // HĐQT chỉ xem kết quả: ẩn các màn đánh giá (vẫn giữ hàng chờ nếu kiêm vai trò duyệt/chốt)
  const board = has(Role.BOARD);
  const logo = themeImage("logo");
  const [essay, essayTasks] = await Promise.all([hasEssayAccess(a), myEssayTasks(a)]);
  const [bks, vp, ct, tasks, kpiCum, kpiBch, rep, overview, paused] = await Promise.all([canOpen(a, POLICY_KEYS.BKS), placeAccess(a, "OFFICE"), placeAccess(a, "CLUSTER"), myTasks(a), hasSiteKpiAccess(a), hasBchAccess(a), isRepresentative(a), canSeeOverview(a),
    prisma.period.findFirst({ where: { paused: true, status: { in: ["OPEN", "CLOSED"] }, ...periodScope(a) }, select: { name: true } })]);
  const adminNav = [
    ...ADMIN_MODULES.filter((m) => canAdmin(a, m.key)).map((m) => ({ href: m.href, label: m.label })),
    ...(a.isOwner ? [{ href: OWNER_ONLY.href, label: OWNER_ONLY.label }, { href: "/quan-tri/mo-phong", label: "Mô phỏng đợt xét" }] : []),
  ];
  const groups: NavGroup[] = [
    {
      title: "Chính",
      items: [
        // Chỉ BKS, HĐQT (và chủ hệ thống) xem Tổng quan / Báo cáo / Màn hình tổng
        ...(overview ? [{ href: "/tong-quan", label: "Tổng quan", icon: "home" as const }] : []),
        ...(bks ? [{ href: "/bks", label: "Màn hình tổng", icon: "chart" as const, exact: true }, { href: "/bks/don-doc", label: "Đôn đốc", icon: "bell" as const }] : []),
        ...(overview ? [{ href: "/bao-cao", label: "Báo cáo", icon: "report" as const }] : []),
        ...(canManageLeaders(a) ? [{ href: "/ban-lanh-dao", label: "Ban Lãnh đạo", icon: "people" as const }] : []),
        { href: "/huong-dan", label: "Hướng dẫn", icon: "help" },
      ],
    },
    {
      title: "Đánh giá",
      items: [
        ...(rep ? [{ href: "/de-xuat", label: "Đề xuất & đánh giá", icon: "people" as const }] : []),
        ...(overview && vp.allowed && !board ? [{ href: "/danhgia/vp", label: "Đánh giá Văn phòng", icon: "office" as const }] : []),
        ...(overview && ct.allowed && !board ? [{ href: "/danhgia/ct", label: "Đánh giá Công trình", icon: "site" as const }] : []),
        // Quy trình mới: không tự đánh giá — chỉ hiện khi còn hồ sơ tự đánh giá cũ cần xử lý
        ...(overview && !board && tasks.self ? [{ href: "/tu-danh-gia", label: "Tự đánh giá", icon: "self" as const, badge: tasks.self }] : []),
        ...(has(Role.MANAGER) && overview ? [{ href: "/danh-gia-nhan-su", label: "Đánh giá nhân sự", icon: "people" as const, badge: tasks.review }] : []),
        ...(has(Role.FUNCTIONAL_BOARD) && overview ? [{ href: "/danh-gia-phong-ban", label: "Đánh giá phòng ban", icon: "dept" as const, badge: tasks.dept }] : []),
        ...(kpiCum ? [{ href: "/kpi-cum", label: "KPI cụm công trình", icon: "site" as const, badge: tasks.kpi }] : []),
        ...(essay ? [{ href: "/phieu-tu-luan", label: "Phiếu tự luận văn phòng", icon: "office" as const, badge: essayTasks }] : []),
        ...(kpiBch ? [{ href: "/kpi-bch", label: "Phiếu KPI cá nhân", icon: "people" as const, badge: tasks.bch }] : []),
        ...(has(Role.FINALIZER) && overview ? [{ href: "/cho-chot", label: "Hồ sơ chờ chốt", icon: "check" as const, badge: tasks.final }] : []),
      ],
    },
    ...(adminNav.length ? [{ title: "Hệ thống", items: [{ href: "/quan-tri", label: "Quản trị", icon: "admin" as const, children: adminNav }] }] : []),
  ];
  const visibleGroups = groups.filter((g) => g.items.length > 0);
  const roles = [...a.roles].filter((r) => r !== Role.EMPLOYEE).map((r) => ROLE_LABEL[r]);
  return (
    <>
      {paused && (
        <div className="bg-amber-100 px-3 py-1.5 text-center text-sm font-medium text-amber-900">
          ⏸ Đợt “{paused.name}” đang tạm dừng — chỉ xem được, chưa lưu/gửi/duyệt/chốt. Vui lòng chờ thông báo tiếp tục.
        </div>
      )}
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">
          MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA, KHÔNG DÙNG CHO QUYẾT ĐỊNH KHEN THƯỞNG
        </div>
      )}
      <AppShell groups={visibleGroups} logo={logo} tasks={tasks.items} credit={<Credit />}
        user={{ name: a.fullName, id: a.email ? loginId(a.email) : a.code, roles: roles.join(", ") }}>
        {children}
      </AppShell>
    </>
  );
}
