import Link from "next/link";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { EVAL_STATUS } from "@/lib/labels";
import { listEssaySheets } from "@/server/services/essay";

export const dynamic = "force-dynamic";
const STEP = ["Cấp 1 – Đại diện", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"];

/** Phiếu tự luận văn phòng (cá nhân & tập thể phòng ban) mà mình chấm / duyệt; BKS, HĐQT xem tất cả */
export default async function Page() {
  const a = await guard(requireActor());
  const rows = await listEssaySheets(a);
  return (
    <>
      <h1>Phiếu tự luận văn phòng</h1>
      <p className="muted text-sm">Cấp 1 – Đại diện phòng ban điền → Cấp 2 – BKS giữ nguyên / điều chỉnh → Cấp 3 – Lãnh đạo duyệt, điều chỉnh nếu có (kết quả chính thức = cột Lãnh đạo).</p>
      <div className="tbl-wrap">
        <table className="tbl text-sm">
          <thead><tr><th>Đợt</th><th>Loại</th><th>Đối tượng</th><th>Khối/Ban</th><th>Bước</th><th className="text-right">Điểm</th><th>Xếp loại</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.period.name}</td>
                <td>{r.subjectType === "BLOCK" ? "Tập thể" : "Cá nhân"}</td>
                <td>{r.snapshot.name}{r.snapshot.position && <div className="text-xs text-slate-500">{r.snapshot.position}</div>}</td>
                <td>{r.snapshot.block}</td>
                <td>{r.official ? <span className={`badge ${EVAL_STATUS.FINALIZED.cls}`}>Đã chốt</span> : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                <td className="text-right">{r.max ? `${r.total}/${r.max}` : "—"}</td>
                <td>{r.classification ?? "—"}</td>
                <td><Link className={`btn btn-sm no-underline ${r.myTurn ? "btn-primary" : ""}`} href={`/phieu-tu-luan/${r.id}`}>{r.myTurn ? (r.stage === 0 ? "Điền" : r.stage === 1 ? "Duyệt" : "Xác nhận") : "Xem"}</Link></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="py-6 text-center text-slate-500">Chưa có phiếu tự luận nào.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
