import Link from "next/link";
import { guard } from "@/lib/page";
import { requireActor, canAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PERIOD_STATUS } from "@/lib/labels";
import { PageIntro } from "@/components/page-intro";
import { siteTargetBoard } from "@/server/services/site-kpi-sheets";
import { listBlockKpiTemplates } from "@/server/services/block-kpi";
import { limitBoard } from "@/server/services/nomination-limits";
import { lastTestFill } from "@/server/services/site-kpi-testfill";
import { awardTitles, awardUsage, canEditAwards } from "@/server/services/award-titles";
import { TargetPanel } from "../../../kpi-cum/targets";
import { LimitPanel } from "../../../de-xuat/limits";
import { AwardEditor } from "../../../de-xuat/award-editor";
import { TestFillPanel } from "./test-fill";

export const dynamic = "force-dynamic";
const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
type Tab = "target" | "ke-hoach" | "danh-hieu" | "gioi-han" | "thu";

/** Bước 5 – THIẾT LẬP ĐỢT: mỗi phần 1 tab — target cụm, kế hoạch Khối, danh hiệu, giới hạn đề xuất, dữ liệu thử */
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; dot?: string }> }) {
  const a = await guard(requireActor());
  const sp = await searchParams;
  const periods = await prisma.period.findMany({ where: { status: { not: "PUBLISHED" }, isDemo: false }, orderBy: { startDate: "desc" }, select: { id: true, name: true, status: true, paused: true, siteKpiTemplateId: true, blockKpiTemplateId: true, blockKpiPlans: true } });
  const p = periods.find((x) => x.id === sp.dot) ?? periods[0];
  const awards = await awardTitles();
  const q = (t: Tab) => `?tab=${t}${p && p !== periods[0] ? `&dot=${p.id}` : ""}`;

  // Số liệu cho tab (tóm tắt trên thẻ tab + nội dung tab đang mở)
  const site = p?.siteKpiTemplateId && p.status !== "DRAFT" ? await siteTargetBoard(a, p.id) : null;
  const tpl = p ? (await listBlockKpiTemplates()).find((t) => t.id === p.blockKpiTemplateId) : undefined;
  const plans = (p?.blockKpiPlans ?? {}) as Record<string, number>;
  const lims = p ? (await Promise.all([limitBoard(a, "SITE"), limitBoard(a, "BLOCK")])).flat().filter((x) => x.periodId === p.id) : [];
  const testFill = !!p?.siteKpiTemplateId && p.status !== "DRAFT" && canAdmin(a, "dot-xet");
  // Giống khung Thông tin cụm: đủ các ô số (trừ DT hồ sơ), KH cam kết hoặc "không ký cam kết"
  const siteDone = site?.filter(({ target: t }) => !!t && (["contractCount", "contractValue", "actualSL", "penalty", "unresolved"] as const).every((k) => t[k] !== null) && (t.noCommit || t.plan !== null)).length ?? 0;
  const planDone = tpl?.plans.filter((x) => plans[x.blockCode] > 0).length ?? 0;
  const limCount = lims.reduce((n, l) => n + l.rules.length, 0);

  const tabs: { k: Tab; ic: string; t: string; s: string; warn?: boolean }[] = [
    { k: "target", ic: "◎", t: "Target cụm", s: site ? `${siteDone}/${site.length} cụm đủ số liệu` : p?.status === "DRAFT" ? "Nhập sau khi mở đợt" : "Không có phiếu cụm", warn: !!site && siteDone < site.length },
    { k: "ke-hoach", ic: "▤", t: "Kế hoạch Khối", s: tpl ? `${planDone}/${tpl.plans.length} Khối đã nhập` : "Đợt không có KPI Khối", warn: !!tpl && planDone < tpl.plans.length },
    ...(canEditAwards(a) ? [{ k: "danh-hieu" as const, ic: "★", t: "Danh hiệu", s: `${awards.filter((x) => x.active).length} danh hiệu đang dùng` }] : []),
    { k: "gioi-han", ic: "⚖", t: "Giới hạn đề xuất", s: limCount ? `${limCount} quy tắc` : "Chưa đặt — không giới hạn" },
    ...(testFill ? [{ k: "thu" as const, ic: "⚗", t: "Dữ liệu thử", s: "File giả định · đánh giá lại" }] : []),
  ];
  const tab = tabs.find((t) => t.k === sp.tab)?.k ?? "target";

  return (
    <>
      <PageIntro title="Thiết lập đợt" lead="Target, kế hoạch và giới hạn khen thưởng Ban Kiểm soát cố định cho đợt — Cấp 1 chỉ nhập phần còn lại trên phiếu."
        aside={p && <Link className="btn btn-sm no-underline" href={`/quan-tri/dot-xet/${p.id}`}>Cấu hình đợt →</Link>} />
      {!p ? <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét đang chạy — tạo ở <Link href="/quan-tri/dot-xet">Đợt xét</Link>.</div> : (
        <>
          <div className="st-period">
            {periods.length > 1
              ? periods.map((x) => <Link key={x.id} href={`?tab=${tab}&dot=${x.id}`} className={`st-chip no-underline ${x.id === p.id ? "is-on" : ""}`}>{x.name}</Link>)
              : <b>{p.name}</b>}
            <span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span>
            {p.paused && <span className="badge bg-amber-100 text-amber-800">Tạm dừng</span>}
          </div>
          <nav className="st-tabs" aria-label="Phần thiết lập">
            {tabs.map((t) => (
              <Link key={t.k} href={q(t.k)} aria-current={tab === t.k ? "page" : undefined} className={`st-tab no-underline ${tab === t.k ? "is-on" : ""}`}>
                <span className="st-ic" aria-hidden>{t.ic}</span>
                <span className="min-w-0"><span className="st-t">{t.t}</span><span className={`st-s ${t.warn ? "is-warn" : ""}`}>{t.s}</span></span>
              </Link>
            ))}
          </nav>

          {tab === "target" && (site?.length
            ? <TargetPanel periodId={p.id} rows={site} defaultOpen />
            : <div className="card text-sm text-[var(--shell-muted)]">{p.status === "DRAFT" ? "Nhập được sau khi mở đợt (phiếu cụm tạo khi mở đợt)." : "Đợt chưa có phiếu KPI cụm."}</div>)}

          {tab === "ke-hoach" && (tpl ? (
            <div className="crit-card space-y-2">
              <div className="crit-head">
                <div className="min-w-0 flex-1"><h2 className="crit-title">Kế hoạch năm của Khối</h2><span className="crit-sub">Tiêu chí 01 KPI Khối · mẫu {tpl.name} · đơn vị tỷ đồng</span></div>
                <Link className="btn btn-sm no-underline" href={`/quan-tri/dot-xet/${p.id}`}>{p.status === "DRAFT" || p.paused ? "Sửa ở Cấu hình đợt" : "Tạm dừng đợt để sửa"}</Link>
              </div>
              {tpl.plans.length ? (
                <table className="tbl text-sm"><thead><tr><th>Khối</th><th>Chỉ tiêu</th><th className="text-right">Kế hoạch</th></tr></thead>
                  <tbody>{tpl.plans.map((x) => <tr key={x.blockCode}><td>{x.name}</td><td className="text-xs">{x.label}</td><td className={`text-right font-semibold tabular-nums ${plans[x.blockCode] > 0 ? "" : "text-amber-700"}`}>{plans[x.blockCode] > 0 ? fmt(plans[x.blockCode]) : "Chưa nhập"}</td></tr>)}</tbody></table>
              ) : <p className="text-sm text-[var(--shell-muted)]">Mẫu không có chỉ tiêu theo kế hoạch.</p>}
            </div>
          ) : <div className="card text-sm text-[var(--shell-muted)]">Đợt không dùng mẫu KPI Khối.</div>)}

          {tab === "danh-hieu" && <AwardEditor awards={awards} usage={await awardUsage()} defaultOpen />}

          {tab === "gioi-han" && (lims.length ? (
            <div className="space-y-3">
              <LimitPanel periods={lims.filter((x) => x.unitType === "SITE")} site={true} awards={awards} defaultOpen hidePeriod />
              <LimitPanel periods={lims.filter((x) => x.unitType === "BLOCK")} site={false} awards={awards} defaultOpen hidePeriod />
            </div>
          ) : <div className="card text-sm text-[var(--shell-muted)]">{p.status === "DRAFT" ? "Đặt được sau khi mở đợt." : "Đợt chưa có mẫu đề xuất khen thưởng."}</div>)}

          {tab === "thu" && testFill && <TestFillPanel periodId={p.id} last={await lastTestFill(p.id).then((l) => (l ? { ...l, at: l.at.toISOString() } : null))} />}
        </>
      )}
    </>
  );
}
