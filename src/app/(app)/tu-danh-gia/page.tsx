import { redirect } from "next/navigation";
import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { myEvaluations } from "@/server/services/evaluations";
import { Empty, StatusBadge } from "@/components/ui";
import { EVAL_STATUS, fmtDate, fmtNum } from "@/lib/labels";
import { mySubjectBchSheets } from "@/server/services/bch-kpi-sheets";
import { canSeeOverview, homeFor } from "@/server/services/access";

export default async function Page() {
  const a = await guard(requireActor());
  // Quy trình mới: luồng hồ sơ cũ chỉ dành cho BKS / HĐQT; người khác về đúng phần việc
  if (!(await canSeeOverview(a))) redirect(await homeFor(a));
  const [rows, bch] = await Promise.all([myEvaluations(a), mySubjectBchSheets(a)]);
  return (
    <>
      <h1>Tự đánh giá</h1>
      {bch.length > 0 && (
        <section className="card mb-4 space-y-2">
          <h2 className="!mb-0">KPI cá nhân Ban chỉ huy công trường</h2>
          <p className="muted text-sm">Bạn được chấm theo phiếu KPI chức danh (người đánh giá cấp 1 → BKS duyệt) thay cho hồ sơ tự đánh giá của đợt này. Điểm và phiếu chi tiết hiện khi đợt được công bố.</p>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Đợt xét</th><th>Chức danh</th><th>Trạng thái</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th>Xét thi đua</th><th></th></tr></thead>
            <tbody>{bch.map((r) => (
              <tr key={r.id}>
                <td>{r.period}</td>
                <td className="text-sm">{r.title}</td>
                <td><span className={`badge ${EVAL_STATUS[r.status].cls}`}>{r.official ? "Đã công bố" : r.approved ? "BKS đã duyệt · chờ công bố" : "Đang chấm"}</span></td>
                <td className="text-right tabular-nums">{r.official ? fmtNum(r.a) : "—"}</td>
                <td>{r.official ? r.classification : "—"}</td>
                <td className="text-xs">{r.official ? r.award ?? "—" : "—"}</td>
                <td>{r.official && <span className="flex gap-1"><Link className="btn btn-sm" href={`/kpi-bch/${r.id}`}>Xem</Link><a className="btn btn-sm" href={`/api/kpi-bch/${r.id}/export`} title="Xuất Excel phiếu">⬇</a></span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      )}
      {rows.length === 0 && bch.length > 0 ? null : rows.length === 0 ? <Empty>Bạn chưa có hồ sơ trong đợt xét nào.</Empty> : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Đợt xét</th><th>Hạn nộp</th><th>Trạng thái</th><th className="text-right">Tự chấm</th><th className="text-right">Kết quả</th><th></th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>{e.period.name}</td>
                  <td>{fmtDate(e.period.submitDeadline)}</td>
                  <td><StatusBadge s={e.status} /></td>
                  <td className="text-right">{fmtNum(e.selfScore?.toString())}</td>
                  <td className="text-right">{e.published ? `${fmtNum(e.finalScore?.toString())} · ${e.classification ?? ""}` : "Chưa công bố"}</td>
                  <td><Link className="btn btn-sm" href={`/ho-so/${e.id}`}>Mở</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
