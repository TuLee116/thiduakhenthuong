import Link from "next/link";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PERIOD_STATUS } from "@/lib/labels";
import { siteTargetBoard } from "@/server/services/site-kpi-sheets";
import { listBlockKpiTemplates } from "@/server/services/block-kpi";
import { limitBoard } from "@/server/services/nomination-limits";
import { TargetPanel } from "../../../kpi-cum/targets";
import { LimitPanel } from "../../../de-xuat/limits";
import { AwardEditor } from "../../../de-xuat/award-editor";
import { TestFillPanel } from "./test-fill";
import { lastTestFill } from "@/server/services/site-kpi-testfill";
import { canAdmin } from "@/lib/auth";
import { awardTitles, awardUsage, canEditAwards } from "@/server/services/award-titles";

export const dynamic = "force-dynamic";
const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

/** Bước 5 – Số liệu đầu kỳ & target của đợt: Thông tin cụm (BKS), kế hoạch năm Khối, giới hạn đề xuất */
export default async function Page() {
  const a = await guard(requireActor());
  const periods = await prisma.period.findMany({ where: { status: { not: "PUBLISHED" }, isDemo: false }, orderBy: { startDate: "desc" }, select: { id: true, name: true, status: true, paused: true, siteKpiTemplateId: true, blockKpiTemplateId: true, blockKpiPlans: true } });
  const blockTpls = await listBlockKpiTemplates();
  const [limSite, limBlock] = await Promise.all([limitBoard(a, "SITE"), limitBoard(a, "BLOCK")]);
  const awards = await awardTitles();
  return (
    <>
      <div>
        <h1>Số liệu đầu kỳ &amp; target</h1>
        <p className="muted">Bước 5 của thiết lập: số liệu Ban Kiểm soát cố định cho từng đợt (như các ô không tô vàng trong file mẫu) — Cấp 1 chỉ nhập phần còn lại trên phiếu.</p>
      </div>
      {canEditAwards(a) && <AwardEditor awards={awards} usage={await awardUsage()} />}
      {!periods.length && <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đang chạy. Tạo đợt ở <Link href="/quan-tri/dot-xet">Đợt xét</Link>.</div>}
      {await Promise.all(periods.map(async (p) => {
        const site = p.siteKpiTemplateId && p.status !== "DRAFT" ? await siteTargetBoard(a, p.id) : null;
        const tpl = blockTpls.find((t) => t.id === p.blockKpiTemplateId);
        const plans = (p.blockKpiPlans ?? {}) as Record<string, number>;
        const editPlans = p.status === "DRAFT" || p.paused;
        const lims = [...limSite, ...limBlock].filter((x) => x.periodId === p.id);
        const testFill = !!p.siteKpiTemplateId && p.status !== "DRAFT" && canAdmin(a, "dot-xet");
        const lastFill = testFill ? await lastTestFill(p.id) : null;
        return (
          <section key={p.id} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="!mb-0">{p.name}</h2>
              <span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span>
              {p.paused && <span className="badge bg-amber-100 text-amber-800">Tạm dừng</span>}
              <Link className="btn btn-sm ml-auto no-underline" href={`/quan-tri/dot-xet/${p.id}`}>Cấu hình đợt →</Link>
            </div>

            {p.siteKpiTemplateId && (site?.length
              ? <TargetPanel periodId={p.id} periodName={p.name} rows={site} />
              : <div className="card text-sm"><b>Thông tin cụm công trình</b> — {p.status === "DRAFT" ? "nhập được sau khi mở đợt (phiếu cụm được tạo khi mở đợt)." : "đợt chưa có phiếu KPI cụm."}</div>)}

            {testFill && <TestFillPanel periodId={p.id} last={lastFill ? { ...lastFill, at: lastFill.at.toISOString() } : null} />}

            {tpl && (
              <div className="card space-y-2">
                <div className="flex flex-wrap items-center gap-2"><b>Kế hoạch năm của Khối (Tiêu chí 01 KPI Khối)</b><span className="text-xs text-[var(--shell-muted)]">· mẫu {tpl.name}</span>
                  <Link className="btn btn-sm ml-auto no-underline" href={`/quan-tri/dot-xet/${p.id}`}>{editPlans ? "Sửa ở Bước 2 – Nội dung" : "Tạm dừng đợt để sửa"}</Link></div>
                {tpl.plans.length ? (
                  <table className="tbl text-sm"><thead><tr><th>Khối</th><th>Chỉ tiêu</th><th className="text-right">Kế hoạch (tỷ đồng)</th></tr></thead>
                    <tbody>{tpl.plans.map((x) => <tr key={x.blockCode}><td>{x.name}</td><td className="text-xs">{x.label}</td><td className={`text-right font-semibold tabular-nums ${plans[x.blockCode] > 0 ? "" : "text-amber-700"}`}>{plans[x.blockCode] > 0 ? fmt(plans[x.blockCode]) : "Chưa nhập"}</td></tr>)}</tbody></table>
                ) : <p className="text-sm text-[var(--shell-muted)]">Mẫu không có chỉ tiêu theo kế hoạch.</p>}
              </div>
            )}

            {lims.length > 0 && <LimitPanel periods={lims.filter((x) => x.unitType === "SITE")} site={true} awards={awards} />}
            {lims.length > 0 && <LimitPanel periods={lims.filter((x) => x.unitType === "BLOCK")} site={false} awards={awards} />}
            {!lims.length && p.status !== "DRAFT" && <div className="card text-sm"><b>Giới hạn đề xuất khen thưởng</b> — Ban Kiểm soát (Cấp 2) đặt ở trang Cá nhân Công trình / Cá nhân Khối Phòng/Ban.</div>}
          </section>
        );
      }))}
    </>
  );
}
