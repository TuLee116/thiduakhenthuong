import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { myEvaluations } from "@/server/services/evaluations";
import { Empty, StatusBadge } from "@/components/ui";
import { fmtDate, fmtNum } from "@/lib/labels";

export default async function Page() {
  const a = await guard(requireActor());
  const rows = await myEvaluations(a);
  return (
    <>
      <h1>Tự đánh giá</h1>
      {rows.length === 0 ? <Empty>Bạn chưa có hồ sơ trong đợt xét nào.</Empty> : (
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
