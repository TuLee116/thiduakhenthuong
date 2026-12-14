import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { EVAL_STATUS } from "@/lib/labels";
import { canViewAllBlockKpi, listBlockSheets } from "@/server/services/block-kpi-sheets";

export const dynamic = "force-dynamic";
const STEP = ["Khối tự đánh giá", "BKS đánh giá", "Ban lãnh đạo chốt"];

export default async function Page() {
  const a = await guard(requireActor());
  const rows = await listBlockSheets(a);
  const periods = [...new Map(rows.map((r) => [r.period.id, r.period])).values()];
  const all = canViewAllBlockKpi(a);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="!mb-1">KPI tập thể Khối / Phòng / Ban</h1>
        <p className="muted text-sm">Mỗi Khối 1 phiếu: Khối tự đánh giá (cấp 1) → BKS đánh giá (cấp 2) → Ban lãnh đạo chốt (cấp 3, điểm chính thức). Ban Kiểm soát: tự đánh giá → Ban lãnh đạo.{all ? " Bạn xem được toàn bộ phiếu." : " Danh sách phiếu bạn được giao."}</p>
      </div>
      {rows.length === 0 && <div className="card text-sm text-slate-600">Chưa có phiếu KPI Khối nào{all ? "" : " được giao cho bạn"}. Phiếu được tạo khi mở đợt xét có chấm KPI Khối, cho các Khối đã có đại diện.</div>}
      {periods.map((p) => {
        const list = rows.filter((r) => r.period.id === p.id);
        return (
          <section key={p.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="!mb-0">{p.name}</h2>
              <span className="badge bg-slate-100 text-slate-700">{list.filter((r) => r.status === "FINALIZED").length}/{list.length} phiếu đã chốt</span>
              <Link href={`/kpi-khoi/tong-hop?periodId=${p.id}`} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp →</Link>
            </div>
            <div className="tbl-wrap">
              <table className="tbl tbl-fixed" style={{ minWidth: "48rem" }}>
                <Cols w={["30%", "18%", "15%", "11%", "18%", "8%"]} />
                <thead><tr><th>Khối / Phòng / Ban</th><th>Bước hiện tại</th><th>Trạng thái</th><th className="text-right">Tổng điểm</th><th>Kết quả</th><th /></tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className={r.myTurn ? "bg-amber-50/60" : ""}>
                      <td><div className="font-medium">{r.snapshot.name}</div><div className="text-xs text-slate-500">{r.snapshot.code}{r.role && ` · Bạn: ${r.role}`}</div></td>
                      <td className="text-sm">{r.status === "FINALIZED" ? "Đã chốt" : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                      <td><span className={`badge ${EVAL_STATUS[r.status].cls}`}>{EVAL_STATUS[r.status].label}</span></td>
                      <td className="text-right font-semibold tabular-nums">{r.total ?? "—"}</td>
                      <td className={`text-sm ${r.eligible ? "text-emerald-700" : r.result ? "text-red-700" : ""}`}>{r.result ?? "—"}</td>
                      <td className="text-right"><Link href={`/kpi-khoi/${r.id}`} className={`btn btn-sm no-underline ${r.myTurn ? "btn-primary" : ""}`}>{r.myTurn ? ["Nhập", "Đánh giá", "Chốt"][r.stage] ?? "Mở" : "Xem"}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
