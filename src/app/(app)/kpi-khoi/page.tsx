import { BLOCK_KPI_ENABLED } from "@/config/features";
import { Denied } from "@/components/denied";
import { viewAdmin } from "@/lib/auth";
import { fillBlockKpiSheets } from "@/server/services/block-kpi";
import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { StatusBadge } from "../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../bao-cao/visual";
import { canViewAllBlockKpi, listBlockSheets } from "@/server/services/block-kpi-sheets";

export const dynamic = "force-dynamic";
const STEP = ["Khối tự đánh giá", "BKS đánh giá", "Ban lãnh đạo chốt"];

export default async function Page() {
  const a = await guard(requireActor());
  if (!BLOCK_KPI_ENABLED) return <Denied title="Tạm ẩn năm 2026">KPI tập thể Khối / Phòng / Ban (Tiêu chí 01–03) tạm không áp dụng năm 2026. Giải Tập thể Khối Phòng/Ban xét theo số phiếu bình chọn Xuất sắc / Tốt của cán bộ Ban điều hành — xem ở Kết quả đánh giá.</Denied>;
  // Quản trị đợt mở trang: tự thêm phiếu cho Khối có đại diện & khớp mã nhưng chưa có phiếu (vd Ban Kiểm soát có đại diện sau khi mở đợt)
  if (viewAdmin(a)) await fillBlockKpiSheets(a.id);
  const rows = await listBlockSheets(a);
  const periods = [...new Map(rows.map((r) => [r.period.id, r.period])).values()];
  const all = canViewAllBlockKpi(a);
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(2) } as React.CSSProperties}>
      <Hero eyebrow="Danh sách phiếu · Giải 2" title="KPI tập thể Khối / Phòng / Ban"
        kpis={[
          { v: rows.length, l: "phiếu" },
          { v: rows.filter((r) => r.myTurn).length, l: "phiếu đến lượt bạn", warn: rows.some((r) => r.myTurn) },
          { v: `${rows.length ? Math.round((rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100) : 0}%`, ring: rows.length ? (rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100 : 0, l: `đã chốt ${rows.filter((r) => r.status === "FINALIZED").length}/${rows.length}` },
        ]} />
      {rows.length === 0 && <div className="crit-card text-sm text-[var(--shell-muted)]">Chưa có phiếu KPI Khối nào{all ? "" : " được giao cho bạn"}. Phiếu được tạo khi mở đợt xét có chấm KPI Khối, cho các Khối đã có đại diện.</div>}
      {periods.map((p) => {
        const list = rows.filter((r) => r.period.id === p.id);
        return (
          <section key={p.id} className="crit-card">
            <CardHead title={p.name} sub={`${list.filter((r) => r.status === "FINALIZED").length}/${list.length} phiếu đã chốt`}><Link href={`/kpi-khoi/tong-hop?periodId=${p.id}`} className="crit-link no-underline">Bảng tổng hợp →</Link></CardHead>
            <div className="tbl-wrap">
              <table className="tbl tbl-fixed" style={{ minWidth: "48rem" }}>
                <Cols w={["30%", "18%", "15%", "11%", "18%", "8%"]} />
                <thead><tr><th>Khối / Phòng / Ban</th><th>Bước hiện tại</th><th>Trạng thái</th><th className="text-right">Tổng điểm</th><th>Kết quả</th><th /></tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className={r.myTurn ? "row-turn" : ""}>
                      <td><div className="font-semibold">{r.snapshot.name}</div><div className="text-xs text-[var(--shell-muted)]">{r.snapshot.code}{r.role && ` · Bạn: ${r.role}`}</div></td>
                      <td className="text-sm">{r.status === "FINALIZED" ? "Đã chốt" : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                      <td><StatusBadge s={r.status} /></td>
                      <td className="text-right font-semibold tabular-nums">{r.total?.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) ?? "—"}</td>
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
