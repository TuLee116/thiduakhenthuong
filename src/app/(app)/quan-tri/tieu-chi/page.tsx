import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/labels";
import { ActionButton } from "@/components/client";
import NewSet from "./new-set";

const VS = { DRAFT: ["Nháp", "bg-slate-100 text-slate-700"], PUBLISHED: ["Đã ban hành", "bg-blue-100 text-blue-800"], LOCKED: ["Đã khóa (dùng trong đợt)", "bg-emerald-100 text-emerald-800"] } as const;

export default async function Page() {
  const [sets, positions, grades] = await Promise.all([
    prisma.criteriaSet.findMany({ where: { deletedAt: null }, orderBy: { code: "asc" }, include: { versions: { orderBy: { version: "desc" }, include: { _count: { select: { criteria: true } } } } } }),
    prisma.position.findMany(),
    prisma.grade.findMany(),
  ]);
  const pn = new Map([...positions, ...grades].map((x) => [x.id, x.code]));
  return (
    <>
      <h1>Hệ quy chiếu – Bộ tiêu chí</h1>
      <p className="muted">Mỗi bộ có nhiều phiên bản. Phiên bản được <b>khóa</b> khi mở đợt; kết quả luôn gắn với phiên bản đã dùng. Muốn sửa bộ đã dùng: tạo phiên bản mới.</p>
      <NewSet />
      {sets.map((s) => (
        <section key={s.id} className="card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2>{s.name}</h2><div className="text-xs text-slate-500">{s.code} · {s.kind === "INDIVIDUAL" ? "Cá nhân" : "Tập thể phòng ban"}{s.isDemo && " · DỮ LIỆU MINH HỌA"}</div></div>
            <div className="flex flex-wrap items-start gap-2">
              <Link className="btn btn-sm" href={`/quan-tri/tieu-chi/moi?set=${s.id}${s.versions[0] ? `&from=${s.versions[0].id}` : ""}`}>+ Phiên bản mới</Link>
              <ActionButton url={`/api/admin/criteria-sets?id=${s.id}`} method="DELETE" label="Xoá bộ" className="btn btn-sm border-red-200 text-red-700 hover:bg-red-50"
                confirm={`Xoá bộ tiêu chí “${s.name}”?\n\n• Chưa dùng: xoá hẳn.\n• Đã dùng trong đợt: xoá khỏi danh sách, không chọn được nữa, GIỮ lịch sử để kết quả đợt cũ vẫn đúng.`} />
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
                  {s.versions.length > 1 && <ActionButton url={`/api/admin/criteria-sets?version=${v.id}`} method="DELETE" label="Xoá" className="btn btn-sm border-red-200 text-red-700 hover:bg-red-50"
                    confirm={`Xoá phiên bản v${v.version} của “${s.name}”? Chỉ xoá được khi không đợt nào đang dùng.`} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
