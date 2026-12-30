import { BLOCK_KPI_ENABLED } from "@/config/features";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { canAdmin, getActor } from "@/lib/auth";
import { canSeeOverview, mucFor } from "@/server/services/access";
import { myTasks } from "@/server/services/dashboard";
import { hasSiteKpiAccess } from "@/server/services/site-kpi-sheets";
import { hasBchAccess } from "@/server/services/bch-kpi-sheets";
import { hasBlockKpiAccess } from "@/server/services/block-kpi-sheets";
import { isRepresentative, repKinds } from "@/server/services/proposals";
import { hasEssayAccess } from "@/server/services/essay";
import { canManageLeaders } from "@/server/services/leaders";
import { canEditKpi } from "@/server/services/kpi-access";
import { canHandleLoginRequests, pendingLoginRequests } from "@/server/services/login-requests";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import { periodScope } from "@/lib/demo";
import { loginId } from "@/lib/email";
import { NameWatermark } from "@/components/name-watermark";
import { ScreenGuard } from "@/components/screen-guard";
import { Role } from "@prisma/client";
import { isLevel2, isLevel3 } from "@/lib/levels";
import { lateText, lateWork } from "@/server/services/overdue";
import { canPurgeNominations } from "@/server/services/nominations";
import { displayPosition } from "@/server/services/votes";
import { ROLE_LABEL, fmtDate } from "@/lib/labels";
import { AppShell, type NavGroup } from "@/components/app-shell";
import { ADMIN_MODULES, OWNER_ONLY } from "@/config/admin-modules";
import { themeImage } from "@/lib/theme";
import { Credit } from "@/components/credit";
import { RowLinkNav } from "@/components/row-link-nav";
import { MUC } from "./bao-cao/muc";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const a = await getActor();
  if (!a) redirect("/dang-nhap");
  if (a.mustChangePassword) redirect("/doi-mat-khau");
  const logo = themeImage("logo");
  // Mọi truy vấn của khung (menu, chuông, quyền) chạy song song — 1 lượt chờ CSDL thay vì nhiều lượt nối tiếp
  const [essay, tasks, kpiCum, kpiBch, rep, overview, paused, kpiKhoi, muc, repKind, loginReqs, late, position] = await Promise.all([hasEssayAccess(a), myTasks(a), hasSiteKpiAccess(a), hasBchAccess(a), isRepresentative(a), canSeeOverview(a),
    prisma.period.findFirst({ where: { paused: true, status: { in: ["OPEN", "CLOSED"] }, ...periodScope(a) }, select: { name: true } }), hasBlockKpiAccess(a),
    mucFor(a), repKinds(a), canHandleLoginRequests(a) ? pendingLoginRequests(a) : Promise.resolve(0), lateWork(a, true), displayPosition(a)]);
  const adminNav = [
    ...ADMIN_MODULES.filter((m) => canAdmin(a, m.key)).map((m) => ({ href: m.href, label: m.label })),
    ...(a.isOwner ? [{ href: OWNER_ONLY.href, label: OWNER_ONLY.label }, { href: "/quan-tri/mo-phong", label: "Mô phỏng đợt xét" }] : []),
  ];
  // Quản trị chia nhóm theo quy trình: Bảng điều hành · Thiết lập · Điều hành đợt · Hệ thống (chỉ mục được cấp quyền)
  const can = (k: (typeof ADMIN_MODULES)[number]["key"]) => canAdmin(a, k);
  const href = (k: (typeof ADMIN_MODULES)[number]["key"]) => ADMIN_MODULES.find((m) => m.key === k)!;
  const pick = (list: ({ href: string; label: string } | false)[]) => list.filter((x): x is { href: string; label: string } => !!x);
  const setupKids = pick([can("to-chuc") && { href: href("to-chuc").href, label: "1. Tổ chức & đại diện" }, can("tai-khoan") && { href: href("tai-khoan").href, label: "2. Tài khoản & phân công" },
    can("tieu-chi") && { href: href("tieu-chi").href, label: "3. Hệ quy chiếu (mẫu KPI)" }, can("nhap-excel") && { href: href("nhap-excel").href, label: "Nhập dữ liệu đánh giá" }]);
  const runKids = pick([can("dot-xet") && { href: href("dot-xet").href, label: "4. Đợt xét" }, can("dot-xet") && { href: "/quan-tri/dot-xet/so-lieu", label: "5. Thiết lập đợt" },
    can("binh-chon") && { href: href("binh-chon").href, label: "6. Bình chọn phòng ban" }]);
  const sysKids = pick([can("giao-dien") && { href: href("giao-dien").href, label: "Giao diện" }, can("nhat-ky") && { href: href("nhat-ky").href, label: "Nhật ký" },
    a.isOwner && { href: OWNER_ONLY.href, label: OWNER_ONLY.label }, a.isOwner && { href: "/quan-tri/mo-phong", label: "Mô phỏng đợt xét" }]);
  const adminGroups = [
    ...(can("tong-quan") ? [{ href: "/quan-tri", label: "Bảng điều hành", icon: "home" as const, exact: true }] : []),
    ...(setupKids.length ? [{ href: setupKids[0].href, label: "Thiết lập", icon: "key" as const, children: setupKids }] : []),
    ...(runKids.length ? [{ href: runKids[0].href, label: "Điều hành đợt", icon: "check" as const, children: runKids }] : []),
    ...(sysKids.length ? [{ href: sysKids[0].href, label: "Hệ thống", icon: "admin" as const, children: sysKids }] : []),
  ];
  const groups: NavGroup[] = [
    {
      title: "Chính",
      items: [
        // Tổng quan / Báo cáo: toàn bộ (BKS, Lãnh đạo, HĐQT, Xem báo cáo, quản trị) hoặc đơn vị được giao (đại diện)
        ...(overview ? [{ href: "/tong-quan", label: "Tổng quan", icon: "home" as const }, { href: "/bao-cao", label: "Kết quả đánh giá", icon: "report" as const, children: MUC.filter((m) => muc.includes(m.key)).map((m) => ({ href: `/bao-cao/${m.slug}`, label: `${m.no}. ${m.title.replace(/^KQĐG /, "")}` })) }] : []),
        // Bình chọn phòng ban: chỉ người có tên trong cuộc bình chọn (hoặc quản trị mục Bình chọn)
        ...(tasks.votesTotal > 0 || can("binh-chon") ? [{ href: "/binh-chon", label: "Bình chọn phòng ban", icon: "chart" as const, badge: tasks.votes }] : []),
        ...(canHandleLoginRequests(a) ? [{ href: "/yeu-cau-dang-nhap", label: "Cấp lại đăng nhập", icon: "people" as const, badge: loginReqs }] : []),
        ...(canManageLeaders(a) ? [{ href: "/ban-lanh-dao", label: "Ban Lãnh đạo", icon: "people" as const }] : []),
        { href: "/huong-dan", label: "Hướng dẫn", icon: "help" },
      ],
    },
    {
      // Đánh giá: phiếu theo thứ tự giải (như Kết quả đánh giá); Cấp 1 chọn CBNV đề xuất khen thưởng ngay trong trang Cá nhân
      title: "Đánh giá",
      items: [
        ...(kpiCum ? [{ href: "/kpi-cum", label: "Tập thể Công trình", icon: "site" as const, badge: tasks.kpi }] : []),
        ...(kpiKhoi && BLOCK_KPI_ENABLED ? [{ href: "/kpi-khoi", label: "Tập thể Khối Phòng/Ban", icon: "office" as const, badge: tasks.block }] : []),
        ...(kpiBch || (rep && repKind.site) ? [{ href: "/kpi-bch", label: "Cá nhân Công trình", icon: "self" as const, badge: tasks.bch }] : []),
        ...(essay || (rep && repKind.block) ? [{ href: "/phieu-tu-luan", label: "Cá nhân Khối Phòng/Ban", icon: "briefcase" as const, badge: tasks.essay }] : []),
        ...(canPurgeNominations(a) ? [{ href: "/xoa-de-xuat", label: "Xoá đề xuất cá nhân", icon: "self" as const }] : []),
      ],
    },
    ...(adminNav.length ? [{ title: "Quản trị", items: adminGroups }] : []),
    // Ban Kiểm soát không phải quản trị: vẫn sửa được mẫu KPI (nội dung, định mức, trọng số) và đặt mặc định
    ...(!canAdmin(a, "tieu-chi") && canEditKpi(a) ? [{ title: "Hệ thống", items: [{ href: "/quan-tri/tieu-chi/mau-kpi", label: "Mẫu KPI", icon: "admin" as const }] }] : []),
  ];
  // Chỉ bình chọn (VD Ban Điều hành công trình) / chưa giao gì: chỉ mục Bình chọn, không Hướng dẫn hay màn hình khác
  const work = overview || essay || kpiCum || kpiKhoi || kpiBch || rep || adminNav.length > 0 || canManageLeaders(a) || canEditKpi(a);
  if (!work) {
    // Chỉ được vào Bình chọn (khi có cuộc bình chọn) / trang báo chưa giao tính năng
    const path = (await headers()).get("x-tdkt-path");
    const ok = path === "/khong-co-tinh-nang" || (tasks.votesTotal > 0 && (path === "/binh-chon" || !!path?.startsWith("/binh-chon/")));
    if (path && !ok) redirect(tasks.votesTotal ? "/binh-chon" : "/khong-co-tinh-nang");
  }
  const visibleGroups = work ? groups.filter((g) => g.items.length > 0)
    : tasks.votesTotal ? [{ title: "Chính", items: [{ href: "/binh-chon", label: "Bình chọn phòng ban", icon: "chart" as const, badge: tasks.votes }] }] : [];
  const roles = [...a.roles].filter((r) => r !== "EMPLOYEE").map((r) => ROLE_LABEL[r]);
  const notices = (
    <>
      {paused && (
        <div className="bg-amber-100 px-3 py-1.5 text-center text-sm font-medium text-amber-900">
          ⏸ Đợt “{paused.name}” đang tạm dừng — chỉ xem được, chưa lưu/gửi/duyệt/chốt.
        </div>
      )}
      {/* Quá hạn nộp: chỉ nhắc Cấp 1 phần của mình, không khoá */}
      {late.map((x) => (
        <div key={x.period} role="status" className="bg-orange-100 px-3 py-1.5 text-center text-sm font-medium text-orange-900">
          ⚠ Quá hạn nộp {x.days} ngày (hạn {fmtDate(x.deadline)}): bạn còn {lateText(x.people[0])} chưa gửi Ban Kiểm soát. Vẫn chấm và gửi được.
        </div>
      ))}
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-[11px] font-semibold text-amber-950 sm:text-xs" title="Dữ liệu minh họa, không dùng cho quyết định khen thưởng">
          <span className="sm:hidden">{env.appEnv.toUpperCase()} · dữ liệu minh họa</span>
          <span className="hidden sm:inline">MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA, KHÔNG DÙNG CHO QUYẾT ĐỊNH KHEN THƯỞNG</span>
        </div>
      )}
    </>
  );
  return (
    <AppShell groups={visibleGroups} help={work} logo={logo} tasks={tasks.items} credit={<Credit />} notices={notices}
      user={{ name: a.fullName, id: a.email ? loginId(a.email) : a.code, roles: position ?? roles.join(", ") }}>
      <RowLinkNav />
      {/* Watermark tên: chỉ Cấp 1 (đại diện / người đánh giá) — không áp cho BKS (Cấp 2) và Lãnh đạo (Cấp 3), kể cả khi kiêm Cấp 1 */}
      <NameWatermark name={a.fullName} show={(rep || a.roles.has(Role.MANAGER)) && !isLevel2(a) && !isLevel3(a)} />
      {/* Chống sao chép: mọi người, trừ chủ hệ thống và người có quyền quản trị (cần chép số liệu để xử lý) */}
      {!a.isOwner && !a.roles.has(Role.ADMIN) && a.adminModules.size === 0 && <ScreenGuard />}
      {children}
    </AppShell>
  );
}
