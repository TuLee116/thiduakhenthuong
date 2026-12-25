import { guard } from "@/lib/page";
import { requireAdmin } from "@/lib/auth";
import { assignmentOverview } from "@/server/services/assignments";
import { AssignUpload } from "./upload";
import { ImportTabs } from "../tabs";
import { Stats } from "@/components/import-kit";

export const dynamic = "force-dynamic";

/** Phân công chấm cá nhân: người chấm → CBNV (nhập từ cột "Người đánh giá" của file danh sách CBNV) */
export default async function Page() {
  const a = await guard(requireAdmin());
  const o = await assignmentOverview(a);
  return (
    <div className="space-y-4">
      <ImportTabs active="danh-gia" />
      <AssignUpload />
      <section className="space-y-2">
        <h2 className="!mb-0">Phân công hiện tại</h2>
        <Stats items={[{ l: "Người chấm", v: o.evaluators.length }, { l: "CBNV được phân công", v: o.subjects }, { l: "Kiêm nhiệm (2–3 người chấm)", v: o.multi }]} />
        {!o.evaluators.length && <div className="card text-sm">Chưa có phân công. Tải file danh sách CBNV có cột “Người đánh giá” ở trên.</div>}
        {o.evaluators.map((e) => (
          <details key={e.id} className="card">
            <summary className="cursor-pointer">
              <b>{e.name}</b>{e.login && <span className="text-xs text-slate-500"> ({e.login})</span>} · {e.people.length} CBNV <span className="font-normal text-slate-500">(đủ 6 tháng {e.people.filter((p) => !p.short).length} · chưa đủ {e.people.filter((p) => p.short).length})</span>{e.people.some((p) => p.multi) ? ` · ${e.people.filter((p) => p.multi).length} kiêm nhiệm` : ""}
              {!e.canLogin && <span className="badge ml-2 bg-amber-100 text-amber-800">chưa là tài khoản đánh giá</span>}
            </summary>
            <div className="tbl-wrap mt-2">
              <table className="tbl text-sm">
                <thead><tr><th>Họ tên</th><th>Chức vụ</th><th>Nơi làm việc</th><th /></tr></thead>
                <tbody>
                  {e.people.map((p) => (
                    <tr key={p.id}><td>{p.name}</td><td>{p.position}</td><td>{p.place}</td><td>{p.multi && <span className="badge bg-sky-100 text-sky-800">kiêm nhiệm</span>}{p.short && <span className="badge ml-1 bg-amber-100 text-amber-800">chưa đủ 6 tháng</span>}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}
