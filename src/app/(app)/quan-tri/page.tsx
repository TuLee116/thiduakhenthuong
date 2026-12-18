import { mailConfigured } from "@/lib/mailer";
import { archiveConfigured } from "@/lib/archive";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { PERIOD_STATUS, fmtDate } from "@/lib/labels";
import { levelHolders } from "@/lib/levels";
import { targetOf } from "@/server/services/site-kpi-sheets";
import { listBlockKpiTemplates } from "@/server/services/block-kpi";

type Step = { no: number; title: string; desc: string; href: string; cta: string; ok: boolean; lines: (string | false)[] };

/** Trạng thái thiết lập theo quy trình: Tổ chức → Tài khoản → Hệ quy chiếu → Đợt xét → Số liệu đầu kỳ → Bình chọn */
async function setupSteps(): Promise<{ steps: Step[]; period: { id: string; name: string; status: keyof typeof PERIOD_STATUS } | null }> {
  const real = { isDemo: false };
  const [sites, blocks, reps, users, assigned, holders, defSite, defBch, defBlock, essays, positions] = await Promise.all([
    prisma.site.findMany({ where: { ...real, active: true }, select: { id: true, clusterKpi: true } }),
    prisma.block.findMany({ where: { ...real, active: true }, select: { id: true } }),
    prisma.unitRep.findMany({ select: { unit: true, unitId: true } }),
    prisma.user.count({ where: { ...real, active: true, deletedAt: null } }),
    prisma.evalAssign.findMany({ where: { user: { isDemo: false, active: true, deletedAt: null } }, select: { userId: true }, distinct: ["userId"] }),
    levelHolders(false),
    prisma.siteKpiTemplate.findFirst({ where: { isDefault: true, active: true }, select: { name: true } }),
    prisma.bchKpiTemplate.findFirst({ where: { isDefault: true, active: true }, select: { name: true, config: true } }),
    prisma.blockKpiTemplate.findFirst({ where: { isDefault: true, active: true }, select: { name: true } }),
    prisma.essayTemplate.count({ where: { active: true } }),
    prisma.position.findMany({ where: { ...real, active: true, bchTitleNo: { not: null } }, select: { bchTitleNo: true } }),
  ]);
  const repOf = (u: string, ids: string[]) => ids.filter((id) => reps.some((x) => x.unit === u && x.unitId === id)).length;
  const siteRep = repOf("SITE", sites.map((x) => x.id)), blockRep = repOf("BLOCK", blocks.map((x) => x.id));
  const titles = ((defBch?.config as { titles?: { no: number }[] } | null)?.titles ?? []);
  const unmapped = titles.filter((t) => !positions.some((p) => p.bchTitleNo === t.no)).length;
  const period = await prisma.period.findFirst({ where: { ...real, status: { not: "PUBLISHED" } }, orderBy: { startDate: "desc" }, include: { voteCampaign: { select: { status: true, voterUserIds: true } } } });
  let info = { done: 0, total: 0 }, plans = { done: 0, total: 0 };
  if (period) {
    const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId: period.id, site: { clusterKpi: true } }, select: { target: true } });
    info = { total: sheets.length, done: sheets.filter((x) => { const t = targetOf(x); return !!t && (t.noCommit || t.plan !== null) && t.actualSL !== null && t.penalty !== null && t.unresolved !== null; }).length };
    const tpl = (await listBlockKpiTemplates()).find((t) => t.id === period.blockKpiTemplateId);
    const pl = (period.blockKpiPlans ?? {}) as Record<string, number>;
    if (tpl) plans = { total: tpl.plans.length, done: tpl.plans.filter((x) => pl[x.blockCode] > 0).length };
  }
  const vc = period?.voteCampaign;
  const steps: Step[] = [
    { no: 1, title: "Tổ chức & đại diện", desc: "Khối, phòng ban, cụm công trình; đại diện Cấp 1 của từng đơn vị", href: "/quan-tri/to-chuc", cta: "Mở Tổ chức",
      ok: siteRep === sites.length && blockRep === blocks.length && sites.length + blocks.length > 0,
      lines: [`${sites.length} cụm công trình · ${sites.filter((x) => x.clusterKpi).length} chấm KPI tập thể`, `${blocks.length} Khối / Ban`, siteRep < sites.length && `${sites.length - siteRep} cụm chưa có đại diện`, blockRep < blocks.length && `${blocks.length - blockRep} Khối chưa có đại diện`] },
    { no: 2, title: "Tài khoản & phân công", desc: "Tài khoản CBNV, người chấm (Cấp 1), vai trò Cấp 2 BKS / Cấp 3 Lãnh đạo", href: "/quan-tri/tai-khoan", cta: "Mở Tài khoản",
      ok: holders.level2.length > 0 && holders.level3.length > 0,
      lines: [`${users} tài khoản đang dùng · ${assigned.length} người đã có người chấm`, `Cấp 2 – BKS: ${holders.level2.length} người · Cấp 3 – Lãnh đạo: ${holders.level3.length} người`, !holders.level2.length && "Chưa có ai giữ vai trò Cấp 2", !holders.level3.length && "Chưa có ai giữ vai trò Cấp 3"] },
    { no: 3, title: "Hệ quy chiếu (mẫu KPI)", desc: "Mẫu đánh giá 4 giải, mẫu mặc định, gắn chức vụ cho KPI cá nhân", href: "/quan-tri/tieu-chi", cta: "Mở Hệ quy chiếu",
      ok: !!defSite && !!defBch && !!defBlock && essays > 0 && unmapped === 0,
      lines: [`Cụm: ${defSite?.name ?? "chưa có mặc định"}`, `Cá nhân CT: ${defBch?.name ?? "chưa có mặc định"}${unmapped ? ` · ${unmapped} chức danh chưa gắn chức vụ` : ""}`, `Khối: ${defBlock?.name ?? "chưa có mặc định"} · ${essays} mẫu tự luận`] },
    { no: 4, title: "Đợt xét", desc: "Tạo đợt, chọn mẫu, kiểm tra và mở đợt", href: period ? `/quan-tri/dot-xet/${period.id}` : "/quan-tri/dot-xet", cta: period ? "Mở đợt hiện tại" : "Tạo đợt xét",
      ok: !!period && period.status !== "DRAFT", lines: [period ? `${period.name} · ${PERIOD_STATUS[period.status].label}${period.paused ? " · tạm dừng" : ""}` : "Chưa có đợt đang chạy"] },
    { no: 5, title: "Số liệu đầu kỳ & target", desc: "Thông tin cụm công trình (BKS), kế hoạch năm của Khối, giới hạn đề xuất", href: "/quan-tri/dot-xet/so-lieu", cta: "Nhập số liệu",
      ok: !!period && period.status !== "DRAFT" && info.done === info.total && plans.done === plans.total,
      lines: [period ? `Thông tin cụm: ${info.done}/${info.total} cụm đủ số liệu` : "Cần đợt xét trước", !!plans.total && `Kế hoạch năm Khối: ${plans.done}/${plans.total}`] },
    { no: 6, title: "Bình chọn phòng ban", desc: "Danh sách người bình chọn, mở bình chọn", href: "/quan-tri/binh-chon", cta: "Mở Bình chọn",
      ok: vc?.status === "OPEN" || vc?.status === "CLOSED", lines: [vc ? `${vc.status === "DRAFT" ? "Chưa mở" : vc.status === "OPEN" ? "Đang bình chọn" : "Đã đóng"} · ${vc.voterUserIds.length} người bình chọn` : "Chưa tạo cuộc bình chọn cho đợt"] },
  ];
  return { steps, period: period ? { id: period.id, name: period.name, status: period.status } : null };
}

export default async function Page() {
  const now = new Date();
  const [total, notIssued, tempValid, tempExpired, changed, inactive, periods] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, isTempPassword: true, passwordChangedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, passwordHash: { not: null }, isTempPassword: true, passwordChangedAt: { not: null }, tempPasswordExpires: { gte: now } } }),
    prisma.user.count({ where: { deletedAt: null, passwordHash: { not: null }, isTempPassword: true, passwordChangedAt: { not: null }, tempPasswordExpires: { lt: now } } }),
    prisma.user.count({ where: { deletedAt: null, isTempPassword: false } }),
    prisma.user.count({ where: { deletedAt: null, active: false } }),
    prisma.period.findMany({ orderBy: { startDate: "desc" }, take: 5 }),
  ]);
  const { steps } = await setupSteps();
  const doneN = steps.filter((x) => x.ok).length;
  const stat = (n: number, l: string, href: string) => (
    <Link href={href} className="card no-underline hover:border-brand-600"><div className="text-2xl font-semibold">{n}</div><div className="text-xs text-slate-500">{l}</div></Link>
  );
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h1 className="!mb-0">Bảng điều hành</h1><p className="muted text-sm">Thiết lập theo thứ tự 1 → 6; mỗi bước có trạng thái và nút đi thẳng tới chỗ làm.</p></div>
        <span className="badge bg-slate-100 text-slate-800">Đã xong {doneN}/{steps.length} bước</span>
      </div>
      <div className="adm-steps">
        {steps.map((x) => (
          <Link key={x.no} href={x.href} className={`adm-step no-underline ${x.ok ? "adm-step--ok" : ""}`}>
            <div className="adm-step-h"><span className="adm-step-no">{x.ok ? "✓" : x.no}</span><div className="min-w-0"><div className="adm-step-k">Bước {x.no}</div><div className="adm-step-t">{x.title}</div></div>
              <span className={`badge ml-auto ${x.ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{x.ok ? "Đã xong" : "Cần làm"}</span></div>
            <div className="adm-step-d">{x.desc}</div>
            <ul className="adm-step-l">{x.lines.filter(Boolean).map((l, i) => <li key={i}>{l}</li>)}</ul>
            <span className="adm-step-cta">{x.cta} →</span>
          </Link>
        ))}
      </div>
      <h2 className="!mb-0 pt-2">Tài khoản & đăng nhập</h2>
      {!archiveConfigured() && <div className="warn">Chưa cấu hình <b>kho GitHub lưu trữ</b>: khi quản trị xoá, bản sao dữ liệu đang ghi tạm vào Nhật ký. Tạo 1 kho GitHub <b>riêng tư (private)</b> rồi đặt biến môi trường <code>ARCHIVE_GITHUB_REPO</code> (vd <code>tanminhnhan/tdkt-luu-tru</code>) và <code>ARCHIVE_GITHUB_TOKEN</code> (token chỉ quyền Contents của kho đó).</div>}
      {!mailConfigured() && <div className="warn">Chưa bật gửi email: “Quên mật khẩu” gửi <b>yêu cầu cấp lại đăng nhập</b> cho BKS / quản trị duyệt (menu Cấp lại đăng nhập); bật email để có thêm cách tự đặt lại qua liên kết. Bật bằng biến môi trường trên Railway: <code>MAIL_FROM</code> + <code>RESEND_API_KEY</code> (khuyên dùng) hoặc <code>SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS</code>.</div>}
      {!env.adminMfaRequired && <div className="warn">MFA cho quản trị đang TẮT (staging). Bật ADMIN_MFA_REQUIRED=true khi vận hành thật. <Link href="/xac-thuc-mfa">Thiết lập MFA</Link></div>}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stat(total, "Tổng tài khoản", "/quan-tri/tai-khoan")}
        {stat(changed, "Đã đổi mật khẩu", "/quan-tri/tai-khoan?status=CHANGED")}
        {stat(tempValid, "Mã tạm (quên MK) còn hạn", "/quan-tri/tai-khoan?status=TEMP_VALID")}
        {stat(tempExpired, "Mã tạm hết hạn", "/quan-tri/tai-khoan?status=TEMP_EXPIRED")}
        {stat(notIssued, "Chưa kích hoạt (lần đầu chỉ cần ID)", "/quan-tri/tai-khoan?status=NOT_ISSUED")}
        {stat(inactive, "Đang khóa", "/quan-tri/tai-khoan?active=0")}
      </div>
      <section className="card space-y-2">
        <h2>Đợt xét gần đây</h2>
        <ul className="space-y-1 text-sm">
          {periods.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2">
              <span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span>
              <Link href={`/quan-tri/dot-xet/${p.id}`}>{p.name}</Link>
              <span className="text-xs text-slate-500">{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
