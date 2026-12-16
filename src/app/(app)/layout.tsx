import { redirect } from "next/navigation";
import { canAdmin, getActor } from "@/lib/auth";
import { canSeeOverview } from "@/server/services/access";
import { myTasks } from "@/server/services/dashboard";
import { hasSiteKpiAccess } from "@/server/services/site-kpi-sheets";
import { hasBchAccess } from "@/server/services/bch-kpi-sheets";
import { hasBlockKpiAccess } from "@/server/services/block-kpi-sheets";
import { isRepresentative } from "@/server/services/proposals";
import { hasEssayAccess } from "@/server/services/essay";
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
import { MUC } from "./bao-cao/muc";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const a = await getActor();
  if (!a) redirect("/dang-nhap");
  if (a.mustChangePassword) redirect("/doi-mat-khau");
  const logo = themeImage("logo");
  const [essay, tasks, kpiCum, kpiBch, rep, overview, paused, kpiKhoi] = await Promise.all([hasEssayAccess(a), myTasks(a), hasSiteKpiAccess(a), hasBchAccess(a), isRepresentative(a), canSeeOverview(a),
    prisma.period.findFirst({ where: { paused: true, status: { in: ["OPEN", "CLOSED"] }, ...periodScope(a) }, select: { name: true } }), hasBlockKpiAccess(a)]);
  const adminNav = [
    ...ADMIN_MODULES.filter((m) => canAdmin(a, m.key)).map((m) => ({ href: m.href, label: m.label })),
    ...(a.isOwner ? [{ href: OWNER_ONLY.href, label: OWNER_ONLY.label }, { href: "/quan-tri/mo-phong", label: "Mô phỏng đợt xét" }] : []),
  ];
  const groups: NavGroup[] = [
    {
      title: "Chính",
      items: [
        // Tổng quan / Báo cáo: toàn bộ (BKS, Lãnh đạo, HĐQT, Xem báo cáo, quản trị) hoặc đơn vị được giao (đại diện)
        ...(overview ? [{ href: "/tong-quan", label: "Tổng quan", icon: "home" as const, children: [{ href: "/tong-quan", label: "Toàn đợt" }, ...MUC.map((m) => ({ href: `/tong-quan/${m.slug}`, label: `${m.no}. ${m.title.replace(/^KQĐG /, "")}` }))] }, { href: "/bao-cao", label: "Báo cáo", icon: "report" as const, children: MUC.map((m) => ({ href: `/bao-cao/${m.slug}`, label: `${m.no}. ${m.title.replace(/^KQĐG /, "")}` })) }] : []),
        ...(tasks.votesTotal ? [{ href: "/binh-chon", label: "Bình chọn", icon: "chart" as const, badge: tasks.votes }] : []),
        ...(canManageLeaders(a) ? [{ href: "/ban-lanh-dao", label: "Ban Lãnh đạo", icon: "people" as const }] : []),
        { href: "/huong-dan", label: "Hướng dẫn", icon: "help" },
      ],
    },
    {
      title: "Đánh giá",
      items: [
        ...(rep ? [{ href: "/de-xuat", label: "Đề xuất & đánh giá", icon: "people" as const }] : []),
        ...(kpiCum ? [{ href: "/kpi-cum", label: "KPI cụm công trình", icon: "site" as const, badge: tasks.kpi }] : []),
        ...(kpiKhoi ? [{ href: "/kpi-khoi", label: "KPI Khối / Phòng / Ban", icon: "office" as const, badge: tasks.block }] : []),
        ...(essay ? [{ href: "/phieu-tu-luan", label: "Phiếu tự luận văn phòng", icon: "office" as const, badge: tasks.essay }] : []),
        ...(kpiBch ? [{ href: "/kpi-bch", label: "KPI cá nhân theo chức danh", icon: "people" as const, badge: tasks.bch }] : []),
      ],
    },
    ...(adminNav.length ? [{ title: "Hệ thống", items: [{ href: "/quan-tri", label: "Quản trị", icon: "admin" as const, children: adminNav }] }] : []),
  ];
  const visibleGroups = groups.filter((g) => g.items.length > 0);
  const roles = [...a.roles].filter((r) => r !== "EMPLOYEE").map((r) => ROLE_LABEL[r]);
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
