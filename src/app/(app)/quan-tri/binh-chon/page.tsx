import Link from "next/link";
import { prisma } from "@/lib/db";
import { PERIOD_STATUS, fmtDate } from "@/lib/labels";
import { VOTE_STATUS } from "@/server/services/votes";
import { ActionButton } from "@/components/client";
import { PageIntro } from "@/components/page-intro";

export default async function Page() {
  const periods = await prisma.period.findMany({
    orderBy: { startDate: "desc" },
    include: { voteCampaign: { include: { _count: { select: { ballots: true } } } } },
  });
  return (
    <>
      <div>
        <PageIntro title="Bình chọn phòng/ban/khối" lead="Mỗi đợt xét tối đa 1 cuộc bình chọn của BĐH – BTGĐ. Quản trị chỉ thấy tiến độ, không thấy điểm."
          help={[<>Thang điểm, thể lệ, đơn vị và đối tượng bầu cấu hình trong từng cuộc.</>]} />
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
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Link className="btn btn-sm" href={`/quan-tri/binh-chon/${p.voteCampaign.id}`}>{p.voteCampaign.status === "DRAFT" ? "Cấu hình" : "Xem"}</Link>
                      {p.voteCampaign.status === "CLOSED" && <ActionButton className="btn btn-sm" url={`/api/admin/votes/${p.voteCampaign.id}/action`} body={{ action: "reopen" }} label="Mở lại" askReason="Lý do mở lại bình chọn (người bình chọn được gửi / sửa phiếu tiếp):" />}
                      {p.voteCampaign.status !== "DRAFT" && <ActionButton className="btn btn-sm" url={`/api/admin/votes/${p.voteCampaign.id}/action`} body={{ action: "draft" }} label="Điều chỉnh"
                        {...(p.voteCampaign._count.ballots ? { askReason: `Đưa về cấu hình để điều chỉnh — ${p.voteCampaign._count.ballots} phiếu đã gửi sẽ bị HỦY, cần bình chọn lại. Lý do:` } : { confirm: "Đưa bình chọn về cấu hình để điều chỉnh? (chưa có phiếu nào)" })} />}
                      <ActionButton className="btn btn-sm btn-danger" method="DELETE" url={`/api/admin/votes/${p.voteCampaign.id}`} label="Xóa"
                        askReason={`Xóa cuộc bình chọn của “${p.name}”${p.voteCampaign._count.ballots ? ` cùng ${p.voteCampaign._count.ballots} phiếu đã gửi` : ""}? Không khôi phục được. Lý do:`} />
                    </div>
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
