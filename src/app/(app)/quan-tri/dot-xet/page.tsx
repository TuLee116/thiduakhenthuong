import Link from "next/link";
import { prisma } from "@/lib/db";
import { PERIOD_STATUS, fmtDate } from "@/lib/labels";
import NewPeriod from "./new-period";
import DeletePeriod from "./delete-period";

export default async function Page() {
  const periods = await prisma.period.findMany({ orderBy: { startDate: "desc" }, include: { _count: { select: { evaluations: true } } } });
  return (
    <>
      <h1>Đợt xét</h1>
      <NewPeriod />
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Mã</th><th>Tên đợt</th><th>Thời gian</th><th>Hạn nộp</th><th>Trạng thái</th><th className="text-right">Hồ sơ</th><th></th></tr></thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.id}>
                <td className="font-mono text-xs">{p.code}</td>
                <td>{p.name}</td>
                <td className="text-xs">{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</td>
                <td className="text-xs">{fmtDate(p.submitDeadline)}</td>
                <td><span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span></td>
                <td className="text-right">{p._count.evaluations}</td>
                <td>
                  <div className="flex justify-end gap-2">
                    <Link className="btn btn-sm" href={`/quan-tri/dot-xet/${p.id}`}>Cấu hình</Link>
                    <DeletePeriod id={p.id} name={p.name} allowed={p.status === "DRAFT" && p._count.evaluations === 0}
                      reason={p.status !== "DRAFT" ? "Chỉ xoá được đợt đang cấu hình (chưa mở)" : "Đợt đã có hồ sơ, không thể xoá"} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
