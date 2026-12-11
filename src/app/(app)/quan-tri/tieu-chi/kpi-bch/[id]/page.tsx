import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { bchConfigSchema, type BchCriterion } from "@/server/kpi/bch-kpi";
import { suggestTitleNo } from "@/server/services/bch-kpi";
import { BindAll, TitleBinding } from "./binding";

/**
 * Xem bộ tiêu chí KPI cá nhân theo chức danh (mẫu B4): đúng cột B–F của file Excel (STT · Tiêu chí · ĐVT · Định mức/Mục tiêu · Trọng số),
 * phần chấm điểm (Thực tế · Điểm · Diễn giải) để trống — nhập khi đánh giá thực tế trong phiếu của đợt.
 */
const GROUP_NAME: Record<string, string> = { I: "AN TOÀN", II: "CHẤT LƯỢNG", III: "TIẾN ĐỘ", IV: "HIỆU QUẢ" };
const normText = (c: BchCriterion) => {
  if (c.normPerProject !== undefined) return `${c.normPerProject.toLocaleString("vi-VN")} × số dự án`;
  if (typeof c.norm === "number") return c.unit === "%" ? `${(c.norm * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%` : c.norm.toLocaleString("vi-VN");
  return c.norm ?? "";
};

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tpl = await prisma.bchKpiTemplate.findUnique({ where: { id } });
  if (!tpl) notFound();
  const parsed = bchConfigSchema.safeParse(tpl.config);
  if (!parsed.success) return <div className="card text-red-700">Mẫu KPI chức danh chưa hợp lệ: {parsed.error.issues[0]?.message}</div>;
  const cfg = parsed.data;
  const t = cfg.titles.find((x) => String(x.no) === sp.t) ?? cfg.titles[0];
  const sections = [...new Set(cfg.titles.map((x) => x.section))];
  const [used, mapped] = await Promise.all([
    prisma.period.count({ where: { bchKpiTemplateId: tpl.id } }),
    prisma.position.findMany({ where: { active: true, isDemo: false }, orderBy: { name: "asc" }, select: { id: true, code: true, name: true, bchTitleNo: true, _count: { select: { users: { where: { active: true } } } } } }),
  ]);
  const posOf = (no: number) => mapped.filter((x) => x.bchTitleNo === no);
  const missing = cfg.titles.filter((x) => !posOf(x.no).length).length;
  const unmappedSuggest = mapped.filter((x) => !x.bchTitleNo && suggestTitleNo(cfg, x.name)).length;
  const posList = mapped.map((x) => ({ id: x.id, code: x.code, name: x.name, titleNo: x.bchTitleNo, people: x._count.users }));
  const titleNames = Object.fromEntries(cfg.titles.map((x) => [x.no, x.name]));
  const sumW = t.criteria.reduce((s, c) => s + c.weight, 0);
  const gw = (g: string) => t.criteria.filter((c) => c.group === g).reduce((s, c) => s + c.weight, 0);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{tpl.name}</h1>
        <Link className="btn btn-sm" href="/quan-tri/tieu-chi">← Bộ tiêu chí</Link>
      </div>
      <p className="muted">
        Mã {tpl.code} · {cfg.titles.length} chức danh · {cfg.titles.reduce((s, x) => s + x.criteria.length, 0)} tiêu chí · đang dùng ở {used} đợt.
        <b>Mỗi chức danh là 1 bộ KPI riêng</b> (33 bộ, lấy nguyên từ file cá nhân): người giữ chức vụ gắn với chức danh nào thì phiếu của người đó chỉ gồm bộ KPI của chức danh đó. Nội dung lấy nguyên văn cột B–F của file mẫu; phần <b>Thực tế · Điểm · Diễn giải</b> để trống — người đánh giá cấp 1 và BKS nhập khi đánh giá thực tế (mục <Link className="underline" href="/kpi-bch">KPI cá nhân theo chức danh</Link>).
        Áp dụng cho đợt: <b>Đợt xét → Bước 3 · Tiêu chí → KPI cá nhân theo chức danh</b>.
      </p>
      <BindAll templateId={tpl.id} missing={missing} unmappedSuggest={unmappedSuggest} />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <nav className="card space-y-3 self-start p-3 text-sm" aria-label="Chức danh">
          {sections.map((s) => (
            <div key={s}>
              <div className="mb-1 text-xs font-semibold uppercase text-slate-500">{s}</div>
              <ul className="space-y-0.5">
                {cfg.titles.filter((x) => x.section === s).map((x) => (
                  <li key={x.no}>
                    <Link href={`?t=${x.no}`} className={`block rounded px-2 py-1 ${x.no === t.no ? "bg-blue-50 font-semibold text-blue-800 dark:bg-blue-900/40 dark:text-blue-200" : "hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                      {String(x.no).padStart(2, "0")}. {x.name} <span className="text-xs text-slate-500">· {x.criteria.length} TC</span>
                      {!posOf(x.no).length ? <span className="ml-1 text-xs text-amber-700" title="Chưa có chức vụ chấm theo bộ này">· chưa gắn</span> : <span className="ml-1 text-xs text-emerald-700">✓</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <section className="card min-w-0 space-y-3">
          <div>
            <h2>{String(t.no).padStart(2, "0")}. {t.name}</h2>
            <div className="text-xs text-slate-500">{t.section} · Cấp {t.grade} · Người đánh giá cấp 1: {t.assessor}{t.clusterManager ? " · Cấp quản lý cụm" : ""}{t.projects ? ` · Mục ${t.projects.code}: ${t.projects.label}` : ""}</div>
            <div className="mt-2"><TitleBinding titleNo={t.no} titleName={t.name} positions={posList} titles={titleNames} /></div>
          </div>
          <div className="tbl-wrap overflow-x-auto"><table className="tbl w-full min-w-[640px] text-sm">
            <thead>
              <tr>
                <th className="w-12">STT</th><th className="min-w-[300px]">TIÊU CHÍ ĐÁNH GIÁ</th><th className="w-20">ĐVT</th>
                <th className="w-28 text-right">ĐỊNH MỨC / MỤC TIÊU</th><th className="w-20 text-right">TRỌNG SỐ (%)</th>
              </tr>
            </thead>
            <tbody>
              {t.groups.map((g) => (
                <Fragment key={g.code}>
                  <tr className="bg-slate-50 font-semibold dark:bg-slate-800/60">
                    <td>{g.code}</td><td colSpan={3}>{GROUP_NAME[g.code] ?? g.name}{t.dkkc[g.code] ? <span className="ml-2 text-xs font-normal text-slate-500">ĐKKC: {t.dkkc[g.code]}</span> : null}</td>
                    <td className="text-right">{gw(g.code).toLocaleString("vi-VN")}</td>
                  </tr>
                  {t.criteria.filter((c) => c.group === g.code).map((c) => (
                    <Fragment key={c.no}>
                      <tr>
                        <td className="text-center">{c.no}</td>
                        <td>{c.name}{c.hint && <details className="mt-1 text-xs text-slate-500"><summary className="cursor-pointer">Cách nhập / tính điểm</summary>{c.hint}</details>}</td>
                        <td>{c.unit ?? ""}</td><td className="text-right">{normText(c)}</td><td className="text-right">{c.weight.toLocaleString("vi-VN")}</td>
                      </tr>
                      {c.sub && (
                        <tr className="text-slate-600">
                          <td className="text-center">{c.sub.code}</td><td className="italic">{c.sub.name}</td><td>{c.sub.unit ?? ""}</td><td /><td />
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
              <tr className="font-semibold"><td colSpan={4} className="text-right">TỔNG TRỌNG SỐ</td><td className={`text-right ${sumW === 100 ? "" : "text-red-600"}`}>{sumW.toLocaleString("vi-VN")}</td></tr>
            </tbody>
          </table></div>
          <div className="text-xs text-slate-500">Thực tế · Điểm · Diễn giải: người đánh giá cấp 1 và BKS nhập trong phiếu khi đánh giá thực tế. Xếp loại: {cfg.grading.map((g) => `${g.label} ≥ ${g.min}`).join(" · ")} · còn lại: {cfg.fallback}.</div>
        </section>
      </div>
    </>
  );
}
