import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { canSeeOverview } from "@/server/services/access";
import { EVAL_STATUS } from "@/lib/labels";
import { canViewAllSiteKpi, listSheets } from "@/server/services/site-kpi-sheets";

export const dynamic = "force-dynamic";
const STEP = ["BCH tự đánh giá", "BKS kiểm tra", "BLĐ chốt"];

export default async function Page() {
  const a = await guard(requireActor());
  const rows = await listSheets(a);
  const periods = [...new Map(rows.map((r) => [r.period.id, r.period])).values()];
  const all = canViewAllSiteKpi(a);
  const sum = await canSeeOverview(a); // tổng hợp: toàn bộ hoặc đơn vị được giao
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2"><h1 className="!mb-1">KPI tập thể Cụm công trình</h1><Link href="/kpi-cum/huong-dan" className="btn btn-sm ml-auto no-underline">? Hướng dẫn</Link></div>
        <p className="muted text-sm">Mỗi cụm 1 phiếu: Đại diện cụm (cấp 1) chấm → BKS (cấp 2) điều chỉnh nếu có → Lãnh đạo (cấp 3) xác nhận, kết quả = cấp 2.{all ? " Bạn xem được toàn bộ phiếu." : " Danh sách phiếu bạn được phân công."}</p>
      </div>
      {rows.length === 0 && <div className="card text-sm text-slate-600">Chưa có phiếu KPI cụm nào{all ? "" : " được phân công cho bạn"}. Phiếu được tạo khi mở đợt xét có chấm KPI cụm, cho các cụm đã có đại diện.</div>}
      {periods.map((p) => {
        const list = rows.filter((r) => r.period.id === p.id);
        const done = list.filter((r) => r.status === "FINALIZED").length;
        return (
          <section key={p.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="!mb-0">{p.name}</h2>
              <span className="badge bg-slate-100 text-slate-700">{done}/{list.length} phiếu đã chốt</span>
              {sum && <Link href={`/kpi-cum/tong-hop?periodId=${p.id}`} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp →</Link>}
            </div>
            <div className="tbl-wrap">
              <table className="tbl tbl-fixed" style={{ minWidth: "48rem" }}>
                <Cols w={["28%", "16%", "14%", "11%", "12%", "12%", "7%"]} />
                <thead><tr><th>Cụm công trình</th><th>Bước hiện tại</th><th>Trạng thái</th><th className="text-right">Điểm A tạm</th><th>Xếp loại tạm</th><th>Lỗi nghiêm trọng</th><th></th></tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className={r.myTurn ? "bg-amber-50/60" : ""}>
                      <td><div className="font-medium">{r.snapshot.code} · {r.snapshot.name}</div><div className="text-xs text-slate-500">{r.snapshot.location}{r.role && ` · Bạn: ${r.role}`}</div></td>
                      <td className="text-sm">{r.status === "FINALIZED" ? "Đã chốt" : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                      <td><span className={`badge ${EVAL_STATUS[r.status].cls}`}>{EVAL_STATUS[r.status].label}</span></td>
                      <td className="text-right font-semibold tabular-nums">{r.aTemp ?? (r.missing ? <span className="text-xs font-normal text-slate-500">thiếu {r.missing} mục</span> : "—")}</td>
                      <td>{r.classTemp ?? "—"}</td>
                      <td className={r.flags.length ? "text-sm font-semibold text-red-600" : "text-sm text-slate-400"}>{r.flags.join("; ") || "—"}</td>
                      <td className="text-right"><Link href={`/kpi-cum/${r.id}`} className={`btn btn-sm no-underline ${r.myTurn ? "btn-primary" : ""}`}>{r.myTurn ? ["Nhập phiếu", "Kiểm tra", "Chốt"][r.stage] ?? "Mở" : "Xem"}</Link></td>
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
