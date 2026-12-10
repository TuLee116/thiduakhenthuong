import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/labels";
import { ActionButton } from "@/components/client";
import NewSet from "./new-set";
import DeleteCriteria from "./delete-criteria";

const VS = { DRAFT: ["Nháp", "bg-slate-100 text-slate-700"], PUBLISHED: ["Đã ban hành", "bg-blue-100 text-blue-800"], LOCKED: ["Đã khóa (dùng trong đợt)", "bg-emerald-100 text-emerald-800"] } as const;

export default async function Page() {
  const essays = await prisma.essayTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, include: { _count: { select: { periodsI: true, periodsU: true } } } });
  const [sets, positions, grades, bchTpls, mappedPos] = await Promise.all([
    prisma.criteriaSet.findMany({ where: { deletedAt: null }, orderBy: { code: "asc" }, include: { versions: { orderBy: { version: "desc" }, include: { _count: { select: { criteria: true } } } } } }),
    prisma.position.findMany(),
    prisma.grade.findMany(),
    prisma.bchKpiTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, include: { _count: { select: { periods: true } } } }),
    prisma.position.findMany({ where: { active: true, isDemo: false, bchTitleNo: { not: null } }, select: { name: true, bchTitleNo: true, _count: { select: { users: { where: { active: true } } } } } }),
  ]);
  const pn = new Map([...positions, ...grades].map((x) => [x.id, x.code]));
  return (
    <>
      <h1>Hệ quy chiếu – Bộ tiêu chí</h1>
      <p className="muted">Mỗi bộ có nhiều phiên bản. Phiên bản được <b>khóa</b> khi mở đợt; kết quả luôn gắn với phiên bản đã dùng. Muốn sửa bộ đã dùng: tạo phiên bản mới.</p>
      <NewSet />
      <section className="card space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="!mb-0">Mẫu phiếu tự luận – Văn phòng</h2><div className="text-xs text-slate-500">Cá nhân văn phòng (đại diện phòng ban đề xuất & điền) · Tập thể phòng ban — quy trình 3 cấp. Chọn mẫu cho đợt ở Đợt xét → Bước 3.</div></div>
          <div className="flex gap-2"><Link className="btn btn-sm" href="/quan-tri/tieu-chi/tu-luan/moi?kind=INDIVIDUAL">+ Mẫu cá nhân</Link><Link className="btn btn-sm" href="/quan-tri/tieu-chi/tu-luan/moi?kind=UNIT">+ Mẫu tập thể</Link></div>
        </div>
        {essays.length ? (
          <ul className="space-y-1 text-sm">
            {essays.map((e) => {
              const c = e.config as { sections?: { questions?: unknown[] }[] };
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-2">
                  <b>{e.name}</b><span className="text-xs text-slate-500">{e.code} · {e.kind === "UNIT" ? "Tập thể phòng ban" : "Cá nhân văn phòng"} · {c.sections?.length ?? 0} mục · {c.sections?.reduce((n, s) => n + (s.questions?.length ?? 0), 0) ?? 0} câu · dùng ở {e._count.periodsI + e._count.periodsU} đợt</span>
                  <Link className="btn btn-sm" href={`/quan-tri/tieu-chi/tu-luan/${e.id}`}>Xem / sửa</Link>
                  <Link className="btn btn-sm" href={`/quan-tri/tieu-chi/tu-luan/moi?from=${e.id}`}>Sao chép</Link>
                  <DeleteCriteria url={`/api/admin/criteria/essay?id=${e.id}`} label="Xoá" name={e.name} />
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-slate-500">Chưa có mẫu — bấm “+ Mẫu cá nhân” / “+ Mẫu tập thể” (có sẵn nội dung gợi ý để sửa).</p>}
      </section>
      {bchTpls.map((b) => {
        const cfg = b.config as { titles?: { no: number; name: string; section: string; grade: string; criteria?: unknown[] }[] };
        const titles = cfg.titles ?? [];
        const missing = titles.filter((t) => !mappedPos.some((p) => p.bchTitleNo === t.no)).length;
        return (
          <section key={b.id} className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2>Bộ tiêu chí cá nhân theo chức danh – {b.name}</h2>
                <div className="text-xs text-slate-500">{b.code} · <b>{titles.length} bộ riêng</b>, mỗi chức danh 1 bộ · {titles.reduce((s, t) => s + (t.criteria?.length ?? 0), 0)} tiêu chí · dùng ở {b._count.periods} đợt{missing ? <span className="text-amber-700"> · {missing} bộ chưa gắn chức vụ</span> : ""}</div>
              </div>
              <Link className="btn btn-sm" href={`/quan-tri/tieu-chi/kpi-bch/${b.id}`}>Gắn chức vụ / xem tất cả</Link>
            </div>
            <div className="tbl-wrap max-h-[60vh] overflow-auto">
              <table className="tbl text-sm">
                <thead><tr><th className="w-10">#</th><th>Bộ tiêu chí (chức danh)</th><th>Cấp</th><th>Tiêu chí</th><th>Áp dụng cho chức vụ</th><th /></tr></thead>
                <tbody>
                  {titles.map((t) => {
                    const ps = mappedPos.filter((p) => p.bchTitleNo === t.no);
                    return (
                      <tr key={t.no}>
                        <td>{String(t.no).padStart(2, "0")}</td>
                        <td><b>{t.name}</b><div className="text-xs text-slate-500">{t.section}</div></td>
                        <td>{t.grade}</td>
                        <td>{t.criteria?.length ?? 0}</td>
                        <td className="text-xs">{ps.length ? ps.map((p) => `${p.name} (${p._count.users} người)`).join(" · ") : <span className="text-amber-700">chưa gắn chức vụ</span>}</td>
                        <td><Link className="btn btn-sm" href={`/quan-tri/tieu-chi/kpi-bch/${b.id}?t=${t.no}`}>Xem</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">Lấy nguyên cột B–F file KPI cá nhân. Dùng cho đợt: <b>Đợt xét → Bước 3 · Tiêu chí → KPI cá nhân theo chức danh</b>; người giữ chức vụ đã gắn tự chấm theo đúng bộ của chức danh mình.</p>
          </section>
        );
      })}
      {sets.map((s) => (
        <section key={s.id} className="card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2>{s.name}</h2><div className="text-xs text-slate-500">{s.code} · {s.kind === "INDIVIDUAL" ? "Cá nhân" : "Tập thể phòng ban"}{s.isDemo && " · DỮ LIỆU MINH HỌA"}</div></div>
            <div className="flex flex-wrap items-start gap-2">
              <Link className="btn btn-sm" href={`/quan-tri/tieu-chi/moi?set=${s.id}${s.versions[0] ? `&from=${s.versions[0].id}` : ""}`}>+ Phiên bản mới</Link>
              <DeleteCriteria url={`/api/admin/criteria-sets?id=${s.id}`} label="Xoá bộ" name={s.name} />
            </div>
          </div>
          <ul className="space-y-1 text-sm">
            {s.versions.map((v) => {
              const ap = v.appliesTo as { positionIds?: string[]; gradeIds?: string[] };
              const who = [...(ap.positionIds ?? []).map((x) => pn.get(x)), ...(ap.gradeIds ?? []).map((x) => pn.get(x))].filter(Boolean).join(", ") || "Tất cả";
              return (
                <li key={v.id} className="flex flex-wrap items-center gap-2">
                  <b>v{v.version}</b>
                  <span className={`badge ${VS[v.status][1]}`}>{VS[v.status][0]}</span>
                  <span className="text-xs text-slate-500">{v._count.criteria} tiêu chí · Áp dụng: {who} · tạo {fmtDate(v.createdAt)}</span>
                  <Link className="btn btn-sm" href={`/quan-tri/tieu-chi/${v.id}`}>{v.status === "DRAFT" ? "Sửa" : "Xem"}</Link>
                  {v.status === "DRAFT" && <ActionButton url={`/api/admin/criteria/${v.id}/publish`} label="Ban hành" confirm="Ban hành phiên bản này? Sau khi ban hành không sửa được." />}
                  {s.versions.length > 1 && <DeleteCriteria url={`/api/admin/criteria-sets?version=${v.id}`} label="Xoá" name={`${s.name} v${v.version}`} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
