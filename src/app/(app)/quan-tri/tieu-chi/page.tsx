import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/labels";
import { ActionButton } from "@/components/client";
import NewSet from "./new-set";
import DeleteCriteria from "./delete-criteria";

const VS = { DRAFT: ["Nháp", "bg-slate-100 text-slate-700"], PUBLISHED: ["Đã ban hành", "bg-blue-100 text-blue-800"], LOCKED: ["Đã khóa (dùng trong đợt)", "bg-emerald-100 text-emerald-800"] } as const;

export default async function Page() {
  const [sets, positions, grades, bchTpls] = await Promise.all([
    prisma.criteriaSet.findMany({ where: { deletedAt: null }, orderBy: { code: "asc" }, include: { versions: { orderBy: { version: "desc" }, include: { _count: { select: { criteria: true } } } } } }),
    prisma.position.findMany(),
    prisma.grade.findMany(),
    prisma.bchKpiTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, include: { _count: { select: { periods: true } } } }),
  ]);
  const pn = new Map([...positions, ...grades].map((x) => [x.id, x.code]));
  return (
    <>
      <h1>Hệ quy chiếu – Bộ tiêu chí</h1>
      <p className="muted">Mỗi bộ có nhiều phiên bản. Phiên bản được <b>khóa</b> khi mở đợt; kết quả luôn gắn với phiên bản đã dùng. Muốn sửa bộ đã dùng: tạo phiên bản mới.</p>
      <NewSet />
      {bchTpls.map((b) => {
        const cfg = b.config as { titles?: { criteria?: unknown[] }[] };
        const titles = cfg.titles ?? [];
        return (
          <section key={b.id} className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2>KPI cá nhân Ban chỉ huy công trường – {b.name}</h2>
                <div className="text-xs text-slate-500">{b.code} · Cá nhân theo chức danh · {titles.length} chức danh · {titles.reduce((s, t) => s + (t.criteria?.length ?? 0), 0)} tiêu chí · dùng ở {b._count.periods} đợt</div>
              </div>
              <Link className="btn btn-sm" href={`/quan-tri/tieu-chi/kpi-bch/${b.id}`}>Xem tiêu chí theo chức danh</Link>
            </div>
            <p className="text-xs text-slate-500"><b>Mỗi chức danh một bảng tiêu chí riêng</b> (đúng cột B–F file mẫu) — người giữ chức vụ gắn với chức danh nào thì chấm theo bảng đó; Thực tế/Điểm/Diễn giải nhập khi đánh giá. Gán cho đợt tại Đợt xét → Bước 4 · Tuyến duyệt → KPI cá nhân BCH.</p>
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
