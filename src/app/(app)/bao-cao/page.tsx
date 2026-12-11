import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import Form from "next/form";
import { isSimPeriod, periodScope } from "@/lib/demo";
import Link from "next/link";
import { EvalKind, EvalStatus, PeriodStatus, Role } from "@prisma/client";
import { deptScope, isPersonalOnly, requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { classificationBreakdown, progress, reportUnits, results, type ReportFilter } from "@/server/services/reports";
import { EVAL_STATUS, fmtNum } from "@/lib/labels";
import { Empty, StatusBadge } from "@/components/ui";
import { canViewAllBch, listBchSheets } from "@/server/services/bch-kpi-sheets";
import { listEssaySheets } from "@/server/services/essay";
import { canSeeOverview, homeFor } from "@/server/services/access";

type SP = Record<string, string | undefined>;

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const a = await guard(requireActor());
  // Chỉ BKS, HĐQT (và chủ hệ thống) xem Tổng quan / Báo cáo; người khác về đúng phần việc của mình
  if (!(await canSeeOverview(a))) redirect(await homeFor(a));
  const sp = await searchParams;
  const periods = await prisma.period.findMany({ where: { status: { not: PeriodStatus.DRAFT }, ...periodScope(a) }, orderBy: { startDate: "desc" } });
  if (!periods.length) return <Empty>Chưa có đợt xét nào được mở.</Empty>;
  const periodId = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : periods[0].id;
  // Danh sách lọc chỉ gồm đơn vị trong phạm vi người xem (người xem toàn công ty: tất cả)
  const wide = deptScope(a, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER) === "ALL";
  const units = wide ? null : await reportUnits(a, periodId);
  // Đợt thật chỉ liệt kê đơn vị thật; đợt mô phỏng chỉ liệt kê đơn vị [MP]
  const cur = periods.find((p) => p.id === periodId);
  const demo = !!cur && isSimPeriod(cur);
  const inSet = (ids?: string[]) => ({ isDemo: demo, ...(ids ? { id: { in: ids } } : {}) });
  const [blocks, depts, locs, sites] = await Promise.all([
    prisma.block.findMany({ orderBy: { name: "asc" }, where: inSet(units?.blocks) }),
    prisma.department.findMany({ orderBy: { name: "asc" }, where: { ...(sp.blockId ? { blockId: sp.blockId } : {}), ...inSet(units?.departments) } }),
    prisma.location.findMany({ orderBy: { name: "asc" }, where: inSet(units?.locations) }),
    prisma.site.findMany({ orderBy: { name: "asc" }, where: { ...(sp.locationId ? { locationId: sp.locationId } : {}), ...inSet(units?.sites) } }),
  ]);
  const f: ReportFilter = {
    periodId,
    kind: (sp.kind as EvalKind) || undefined,
    blockId: sp.blockId || undefined,
    departmentId: sp.departmentId || undefined,
    locationId: sp.locationId || undefined,
    siteId: sp.siteId || undefined,
    status: (sp.status as EvalStatus) || undefined,
    classification: sp.classification || undefined,
    search: sp.q?.trim() || undefined,
  };
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const by = sp.by === "site" ? "site" : "department";
  const [prog, res, bchAll, br, essayAll] = await Promise.all([progress(a, f), results(a, f, page), listBchSheets(a, periodId), classificationBreakdown(a, f, by), listEssaySheets(a, periodId)]);
  const essays = essayAll.filter((r) => (!sp.status || r.status === sp.status) && (!sp.q || r.snapshot.name.toLowerCase().includes(sp.q.toLowerCase())));
  const grading = ((periods.find((p) => p.id === periodId)?.gradingRules ?? []) as { label: string; minPercent: number }[]).slice().sort((x, y) => y.minPercent - x.minPercent);
  const clsLabel = (l: string) => (l === "__none" ? "Chưa xếp loại" : l);
  /** Link tới danh sách người: cùng bộ lọc hiện tại + điều kiện thêm */
  const listHref = (extra: SP) => `/bao-cao?${qs({ page: "", ...extra })}#danh-sach`;
  // KPI cá nhân theo chức danh: cùng bộ lọc cụm / trạng thái / họ tên (lọc khối, phòng ban, loại PB không áp dụng)
  const siteCode = sp.siteId ? sites.find((x) => x.id === sp.siteId)?.code : null;
  const bch = sp.kind === "DEPARTMENT" || sp.blockId || sp.departmentId ? [] : bchAll.filter((r) =>
    (!siteCode || r.snapshot.site?.code === siteCode) && (!sp.status || r.status === sp.status) && (!f.search || r.snapshot.fullName.toLowerCase().includes(f.search.toLowerCase())));
  const total = prog.byStatus.reduce((s, x) => s + x.count, 0);
  const qs = (extra: SP) => new URLSearchParams(Object.entries({ ...sp, periodId, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  const current: SP = { ...sp, periodId };
  const sel = (name: string, opts: { v: string; l: string }[], all: string) => (
    <select name={name} defaultValue={current[name] ?? ""} className="input">
      <option value="">{all}</option>
      {opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
    </select>
  );

  // Người chỉ có hồ sơ của mình (CBNV): ẩn bộ lọc đơn vị và bảng tổng hợp — chỉ còn chọn đợt + danh sách
  const scope = deptScope(a, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER);
  const personal = isPersonalOnly(a);
  const nameOf = <T extends { id: string; name: string }>(list: T[], id?: string) => list.find((x) => x.id === id)?.name ?? "";
  const active: [string, string][] = ([
    ["kind", sp.kind === "INDIVIDUAL" ? "Cá nhân" : sp.kind === "DEPARTMENT" ? "Phòng ban" : ""],
    ["status", sp.status ? EVAL_STATUS[sp.status as EvalStatus]?.label ?? "" : ""],
    ["classification", sp.classification ? (sp.classification === "__none" ? "Chưa xếp loại" : sp.classification) : ""],
    ["blockId", nameOf(blocks, sp.blockId)], ["departmentId", nameOf(depts, sp.departmentId)],
    ["locationId", nameOf(locs, sp.locationId)], ["siteId", nameOf(sites, sp.siteId)], ["q", sp.q ?? ""],
  ] as [string, string][]).filter(([, v]) => v);
  const advCount = active.filter(([k]) => ["kind", "blockId", "departmentId", "locationId", "siteId"].includes(k)).length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="!mb-1">Báo cáo</h1>
          <p className="muted text-sm">Tiến độ và kết quả đánh giá · {personal ? "hồ sơ của bạn" : a.seesAllResults || scope === "ALL" ? "toàn công ty" : "trong phạm vi được giao"}</p>
        </div>
        {!personal && <a className="btn btn-primary" href={`/api/reports/export?${qs({})}`} title="Xuất Excel theo bộ lọc và phạm vi của bạn">⬇ Xuất Excel</a>}
      </div>

      <Form action="/bao-cao" className="card space-y-3">
        <div className={`grid gap-2 ${personal ? "" : "sm:grid-cols-2 lg:grid-cols-[2fr_1.4fr_1fr_1fr_auto]"}`}>
          <div><label className="label">Đợt xét</label>{sel("periodId", periods.map((p) => ({ v: p.id, l: p.name })), "— Chọn đợt —")}</div>
          {!personal && <>
            <div><label className="label">Tìm họ tên / mã</label><input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="vd: Nguyễn Văn A" /></div>
            <div><label className="label">Trạng thái</label>{sel("status", Object.entries(EVAL_STATUS).map(([v, x]) => ({ v, l: x.label })), "Tất cả")}</div>
            <div><label className="label">Xếp loại</label>{sel("classification", [...grading.map((g) => ({ v: g.label, l: g.label })), { v: "__none", l: "Chưa xếp loại" }], "Tất cả")}</div>
          </>}
          <div className="flex items-end gap-2"><SubmitButton className="btn btn-primary">{personal ? "Xem" : "Lọc"}</SubmitButton></div>
        </div>
        {!personal && (
          <details className="group" open={advCount > 0}>
            <summary className="cursor-pointer select-none text-sm font-medium text-brand-700">Lọc theo đơn vị{advCount ? ` (${advCount})` : ""} — loại, khối, phòng ban, khu vực, cụm</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <div><label className="label">Loại</label>{sel("kind", [{ v: "INDIVIDUAL", l: "Cá nhân" }, { v: "DEPARTMENT", l: "Phòng ban" }], "Tất cả")}</div>
              <div><label className="label">Khối</label>{sel("blockId", blocks.map((b) => ({ v: b.id, l: b.name })), "Tất cả khối")}</div>
              <div><label className="label">Phòng ban</label>{sel("departmentId", depts.map((d) => ({ v: d.id, l: d.name })), "Tất cả phòng ban")}</div>
              <div><label className="label">Văn phòng / Khu vực</label>{sel("locationId", locs.map((l) => ({ v: l.id, l: l.name })), "Tất cả")}</div>
              <div><label className="label">Cụm công trình</label>{sel("siteId", sites.map((x) => ({ v: x.id, l: x.name })), "Tất cả cụm")}</div>
            </div>
          </details>
        )}
        {active.length > 0 && !personal && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="muted">Đang lọc:</span>
            {active.map(([k, v]) => (
              <a key={k} href={`/bao-cao?${qs({ [k]: "", page: "" })}`} className="filter-chip" title="Bỏ điều kiện này">{v} <span aria-hidden>×</span></a>
            ))}
            <a href={`/bao-cao?periodId=${periodId}`} className="ml-1 font-medium">Xóa tất cả</a>
          </div>
        )}
      </Form>

      {!personal && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <a href={`/bao-cao?${qs({ status: "", page: "" })}#danh-sach`} className={`card stat-link ${!sp.status ? "stat-link--on" : ""}`}>
            <div className="text-2xl font-semibold tabular-nums">{total}</div><div className="text-xs text-slate-500">Tổng hồ sơ/phiếu</div>
          </a>
          {Object.entries(EVAL_STATUS).map(([s, x]) => {
            const n = prog.byStatus.filter((b) => b.status === s).reduce((t, b) => t + b.count, 0);
            return (
              <a key={s} href={`/bao-cao?${qs({ status: s, page: "" })}#danh-sach`} className={`card stat-link ${sp.status === s ? "stat-link--on" : ""}`} style={{ borderLeft: `4px solid var(--st-${s})` }}>
                <div className="text-2xl font-semibold tabular-nums">{n}</div>
                <div className="text-xs text-slate-500">{x.label}{total ? ` · ${Math.round((n / total) * 100)}%` : ""}</div>
              </a>
            );
          })}
        </section>
      )}

      {!personal && prog.byDept.length > 0 && (
        <section className="space-y-2">
          <h2>Tiến độ hồ sơ cá nhân theo phòng ban</h2>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Khối</th><th>Phòng ban</th>{Object.values(EVAL_STATUS).map((x) => <th key={x.label} className="text-right">{x.label}</th>)}<th className="text-right">Tổng</th><th>Đã chốt</th></tr></thead>
              <tbody>
                {prog.byDept.map((d) => (
                  <tr key={d.departmentId}>
                    <td className="text-xs text-slate-500">{d.block}</td>
                    <td><a href={listHref({ departmentId: d.departmentId, kind: "INDIVIDUAL" })} className="no-underline">{d.department}</a></td>
                    {(Object.keys(EVAL_STATUS) as EvalStatus[]).map((s) => <td key={s} className="text-right">{d.counts[s] || ""}</td>)}
                    <td className="text-right font-medium">{d.total}</td>
                    <td className="min-w-28"><div className="h-2 rounded bg-slate-100"><div className="h-2 rounded bg-emerald-500" style={{ width: `${d.donePct}%` }} /></div><span className="text-xs">{d.donePct}%</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {br && br.total > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="!mb-0">Phân loại kết quả cá nhân (hồ sơ đã chốt)</h2>
            <div className="ml-auto flex gap-1">
              {(["department", "site"] as const).map((k) => <a key={k} href={`/bao-cao?${qs({ by: k, page: "" })}#phan-loai`} className={`btn btn-sm no-underline ${by === k ? "btn-primary" : ""}`}>{k === "department" ? "Theo phòng ban" : "Theo cụm công trình"}</a>)}
            </div>
          </div>
          <p className="muted text-xs">Bấm vào số để xem danh sách người tương ứng; bấm tên để xem toàn bộ người của {by === "department" ? "phòng ban" : "cụm"} đó.</p>
          <div id="phan-loai" className="tbl-wrap scroll-mt-20">
            <table className="tbl">
              <thead><tr><th>{by === "department" ? "Phòng ban" : "Cụm công trình"}</th>{br.labels.map((l) => <th key={l} className="text-right">{clsLabel(l)}</th>)}<th className="text-right">Tổng</th></tr></thead>
              <tbody>
                {br.rows.map((r) => {
                  const key = by === "department" ? { departmentId: r.id } : { siteId: r.id };
                  return (
                    <tr key={r.id}>
                      <td><a href={listHref({ ...key, kind: "INDIVIDUAL", status: "FINALIZED", classification: "" })} className="font-medium no-underline">{r.name}</a>{r.sub && <div className="text-xs text-slate-500">{r.sub}</div>}</td>
                      {br.labels.map((l) => <td key={l} className="text-right tabular-nums">{r.counts[l] ? <a href={listHref({ ...key, kind: "INDIVIDUAL", status: "FINALIZED", classification: l })} className="font-semibold">{r.counts[l]}</a> : <span className="text-slate-300">·</span>}</td>)}
                      <td className="text-right font-semibold tabular-nums">{r.total}</td>
                    </tr>
                  );
                })}
                <tr className="font-semibold">
                  <td>Tổng</td>
                  {br.labels.map((l) => <td key={l} className="text-right tabular-nums">{br.totals[l] ? <a href={listHref({ kind: "INDIVIDUAL", status: "FINALIZED", classification: l })}>{br.totals[l]}</a> : "·"}</td>)}
                  <td className="text-right tabular-nums">{br.total}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section id="danh-sach" className="scroll-mt-20 space-y-2">
        <h2>Danh sách ({res.total}){f.classification && <span className="muted text-sm font-normal"> · xếp loại {clsLabel(f.classification)}</span>}</h2>
        {res.rows.length === 0 ? <Empty>Không có dữ liệu trong phạm vi của bạn.</Empty> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Họ tên / Phòng ban</th><th className="hidden md:table-cell">Phòng ban</th><th className="hidden lg:table-cell">Nơi làm</th><th>Trạng thái</th><th className="text-right">Tự chấm</th><th className="text-right">Điểm chốt</th><th className="text-right">%</th><th>Xếp loại</th><th className="hidden lg:table-cell">Đề xuất</th><th></th></tr></thead>
              <tbody>
                {res.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.kind === "DEPARTMENT" && <span className="badge mr-1 bg-indigo-100 text-indigo-800">PB</span>}{r.canOpen ? <Link href={`/ho-so/${r.id}`} className="font-medium no-underline">{r.fullName}</Link> : r.fullName}</td>
                    <td className="hidden md:table-cell">{r.department}</td>
                    <td className="hidden lg:table-cell">{r.site ?? r.location ?? "—"}</td>
                    <td><StatusBadge s={r.status} /></td>
                    <td className="text-right">{fmtNum(r.selfScore)}</td>
                    <td className="text-right">{fmtNum(r.finalScore)}</td>
                    <td className="text-right">{fmtNum(r.finalPercent)}</td>
                    <td>{r.classification ?? "—"}</td>
                    <td className="hidden text-xs lg:table-cell">{r.awards.join(", ")}</td>
                    <td>{r.canOpen && <Link href={`/ho-so/${r.id}`} className="btn btn-sm">Mở</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {res.pages > 1 && (
          <div className="flex items-center gap-2 text-sm">
            {page > 1 && <Link className="btn btn-sm" href={`?${qs({ page: String(page - 1) })}`}>← Trước</Link>}
            <span>Trang {page}/{res.pages}</span>
            {page < res.pages && <Link className="btn btn-sm" href={`?${qs({ page: String(page + 1) })}`}>Sau →</Link>}
          </div>
        )}
      </section>
      {bch.length > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="!mb-0">KPI cá nhân Ban chỉ huy công trường ({bch.length})</h2>
            {canViewAllBch(a) && <Link href={`/kpi-bch/tong-hop?periodId=${periodId}`} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp, xếp hạng →</Link>}
          </div>
          <p className="muted text-xs">Người giữ 33 chức danh BCH được chấm theo phiếu KPI chức danh thay cho hồ sơ cá nhân ở bảng trên. Điểm BKS duyệt là điểm chính thức.</p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Họ tên</th><th>Chức danh</th><th className="hidden lg:table-cell">Cụm</th><th>Trạng thái</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th></th></tr></thead>
              <tbody>
                {bch.slice(0, 300).map((r) => (
                  <tr key={r.id}>
                    <td>{r.snapshot.fullName}<div className="text-xs text-slate-500">{r.snapshot.code}</div></td>
                    <td className="text-sm">{r.snapshot.title.no}. {r.snapshot.title.name}</td>
                    <td className="hidden lg:table-cell">{r.snapshot.site?.code ?? "—"}</td>
                    <td><StatusBadge s={r.status} /></td>
                    <td className="text-right">{fmtNum(r.a)}{r.status !== "FINALIZED" && r.a !== null && <span className="text-xs text-slate-500"> (tạm)</span>}</td>
                    <td>{r.classification ?? "—"}</td>
                    <td><span className="flex gap-1"><Link href={`/kpi-bch/${r.id}`} className="btn btn-sm">Mở</Link><a href={`/api/kpi-bch/${r.id}/export`} className="btn btn-sm" title="Xuất Excel phiếu">⬇</a></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {bch.length > 300 && <p className="muted text-xs">Đang hiện 300/{bch.length} — dùng bộ lọc hoặc Bảng tổng hợp.</p>}
        </section>
      )}
      {essays.length > 0 && (
        <section className="space-y-2">
          <h2 className="!mb-0">Văn phòng – phiếu tự luận ({essays.length})</h2>
          <p className="muted text-xs">Phiếu tập thể phòng ban và phiếu cá nhân do đại diện Khối/Ban đề xuất. Kết quả chính thức = cấp 2 (BKS) sau khi Lãnh đạo xác nhận.</p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Loại</th><th>Đối tượng</th><th>Khối/Ban</th><th>Trạng thái</th><th className="text-right">Điểm</th><th>Xếp loại</th><th></th></tr></thead>
              <tbody>
                {essays.slice(0, 300).map((r) => (
                  <tr key={r.id}>
                    <td>{r.subjectType === "BLOCK" ? "Tập thể" : "Cá nhân"}</td>
                    <td>{r.snapshot.name}{r.snapshot.position && <div className="text-xs text-slate-500">{r.snapshot.position}</div>}</td>
                    <td className="text-sm">{r.snapshot.block}</td>
                    <td><StatusBadge s={r.status} /></td>
                    <td className="text-right">{r.max ? `${r.total}/${r.max}` : "—"}{!r.official && r.max > 0 && <span className="text-xs text-slate-500"> (tạm)</span>}</td>
                    <td>{r.classification ?? "—"}</td>
                    <td><Link href={`/phieu-tu-luan/${r.id}`} className="btn btn-sm">Mở</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
