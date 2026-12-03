import Link from "next/link";
import { prisma } from "@/lib/db";
import { PERIOD_STATUS, fmtDate } from "@/lib/labels";
import { VOTE_STATUS } from "@/server/services/votes";
import { ActionButton } from "@/components/client";

export default async function Page() {
  const periods = await prisma.period.findMany({
    orderBy: { startDate: "desc" },
    include: { voteCampaign: { include: { _count: { select: { ballots: true } } } } },
  });
  return (
    <>
      <div>
        <h1>Bình chọn phòng/ban/khối</h1>
        <p className="muted">Mỗi đợt xét có tối đa một cuộc bình chọn của cấp BĐH – BTGĐ. Thang điểm, thể lệ, đơn vị và đối tượng bầu cấu hình trong từng cuộc. Quản trị chỉ thấy tiến độ tham gia, không thấy điểm.</p>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Đợt xét</th><th>Thời gian</th><th>Trạng thái đợt</th><th>Bình chọn</th><th className="text-right">Số phiếu</th><th></th></tr></thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td className="text-xs">{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</td>
                <td><span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span></td>
                <td>{p.voteCampaign ? <span className={`badge ${VOTE_STATUS[p.voteCampaign.status].cls}`}>{VOTE_STATUS[p.voteCampaign.status].label}</span> : <span className="text-xs text-slate-400">Chưa tạo</span>}</td>
                <td className="text-right">{p.voteCampaign?._count.ballots ?? "—"}</td>
                <td>
                  {p.voteCampaign ? (
                    <Link className="btn btn-sm" href={`/quan-tri/binh-chon/${p.voteCampaign.id}`}>Cấu hình</Link>
                  ) : (
                    <ActionButton url="/api/admin/votes" body={{ periodId: p.id }} label="Tạo bình chọn" confirm={`Tạo cuộc bình chọn cho “${p.name}”?`} />
                  )}
                </td>
              </tr>
            ))}
            {!periods.length && <tr><td colSpan={6} className="text-center text-slate-500">Chưa có đợt xét.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
