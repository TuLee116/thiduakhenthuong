import Link from "next/link";
import { guard } from "@/lib/page";
import { requireAdmin } from "@/lib/auth";
import { assignmentOverview } from "@/server/services/assignments";
import { AssignUpload } from "./upload";

export const dynamic = "force-dynamic";

/** Phân công chấm cá nhân: người chấm → CBNV (nhập từ cột "Người đánh giá" của file danh sách CBNV) */
export default async function Page() {
  const a = await guard(requireAdmin());
  const o = await assignmentOverview(a);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="!mb-0">Phân công chấm cá nhân</h1>
        <Link href="/quan-tri/nhap-excel" className="btn btn-sm">← Nhập Excel CBNV</Link>
      </div>
      <div className="card space-y-1 text-sm">
        <p>Mỗi <b>người chấm</b> chỉ thấy và chấm đúng các CBNV được phân công cho mình (trang Đề xuất & đánh giá, danh sách phiếu, tổng hợp, báo cáo).</p>
        <p><b>Kiêm nhiệm</b>: ô “Người đánh giá” ghi 2–3 người (mỗi người 1 dòng trong ô) → cả 2–3 người cùng thấy và <b>chấm chung 1 phiếu</b>.</p>
        <p>Ghi <b>Lãnh đạo</b> hoặc <b>Không xét</b> → người đó <b>không đánh giá</b>. Người chấm cần là <b>tài khoản đánh giá</b> đang hoạt động để đăng nhập.</p>
        <p className="text-slate-600">Khớp người theo <b>Họ và tên</b> đúng như danh sách tài khoản. Ghi dữ liệu sẽ <b>thay toàn bộ</b> phân công cũ; phiếu chưa chốt trong đợt đang chạy được cập nhật người chấm theo phân công mới.</p>
      </div>
      <AssignUpload />
      <section className="space-y-2">
        <h2 className="!mb-0">Phân công hiện tại</h2>
        <p className="text-sm text-slate-600">{o.evaluators.length} người chấm · {o.subjects} CBNV được phân công · {o.multi} CBNV kiêm nhiệm (2–3 người chấm)</p>
        {!o.evaluators.length && <div className="card text-sm">Chưa có phân công. Tải file danh sách CBNV có cột “Người đánh giá” ở trên.</div>}
        {o.evaluators.map((e) => (
          <details key={e.id} className="card">
            <summary className="cursor-pointer">
              <b>{e.name}</b> <span className="text-xs text-slate-500">({e.login})</span> · {e.people.length} CBNV{e.people.some((p) => p.multi) ? ` · ${e.people.filter((p) => p.multi).length} kiêm nhiệm` : ""}
              {!e.canLogin && <span className="badge ml-2 bg-amber-100 text-amber-800">chưa là tài khoản đánh giá</span>}
            </summary>
            <div className="tbl-wrap mt-2">
              <table className="tbl text-sm">
                <thead><tr><th>Họ tên</th><th>Chức vụ</th><th>Nơi làm việc</th><th /></tr></thead>
                <tbody>
                  {e.people.map((p) => (
                    <tr key={p.id}><td>{p.name}</td><td>{p.position}</td><td>{p.place}</td><td>{p.multi && <span className="badge bg-sky-100 text-sky-800">kiêm nhiệm</span>}</td></tr>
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
