import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { canSeeOverview } from "@/server/services/access";
import { EVAL_STATUS } from "@/lib/labels";
import { canViewAllBch, listBchSheets } from "@/server/services/bch-kpi-sheets";

export const dynamic = "force-dynamic";
const STEP = ["Cấp 1 – Đại diện", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"];

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; turn?: string }> }) {
  const a = await guard(requireActor());
  const sp = await searchParams;
  const all = canViewAllBch(a);
  const sum = await canSeeOverview(a); // tổng hợp: toàn bộ hoặc đơn vị được giao
  const rows = (await listBchSheets(a)).filter((r) => (!sp.turn || r.myTurn) && (!sp.q || `${r.snapshot.fullName} ${r.snapshot.code} ${r.snapshot.title.name} ${r.snapshot.site?.name ?? ""}`.toLowerCase().includes(sp.q.toLowerCase())));
  const periods = [...new Map(rows.map((r) => [r.period.id, r.period])).values()];
  const mine = rows.filter((r) => r.myTurn).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h1 className="!mb-1">KPI cá nhân theo chức danh</h1>
          <p className="muted text-sm">Mỗi người 1 phiếu theo chức danh: Đại diện (cấp 1) chấm → BKS (cấp 2) điều chỉnh nếu có → Lãnh đạo (cấp 3) duyệt, điều chỉnh nếu có — kết quả chính thức = cột Lãnh đạo.{all ? " Bạn xem được toàn bộ phiếu." : " Danh sách phiếu bạn được giao."}</p>
        </div>
        <Link href="/huong-dan#cap-1" className="btn btn-sm ml-auto no-underline">? Hướng dẫn</Link>
      </div>
      <form className="flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={sp.q ?? ""} className="input max-w-72" placeholder="Tìm tên, mã, chức danh, cụm…" />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="turn" value="1" defaultChecked={!!sp.turn} /> Chỉ phiếu đến lượt tôi ({mine})</label>
        <button className="btn">Lọc</button>
      </form>
      {rows.length === 0 && <div className="card text-sm text-slate-600">Chưa có phiếu KPI cá nhân theo chức danh nào{all ? "" : " được giao cho bạn"}. Phiếu được tạo khi đại diện cụm đề xuất người ở mục Đề xuất & đánh giá.</div>}
      {periods.map((p) => {
        const list = rows.filter((r) => r.period.id === p.id);
        const done = list.filter((r) => r.status === "FINALIZED").length;
        return (
          <section key={p.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="!mb-0">{p.name}</h2>
              <span className="badge bg-slate-100 text-slate-700">{done}/{list.length} phiếu đã duyệt</span>
              {sum && <Link href={`/kpi-bch/tong-hop?periodId=${p.id}`} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp →</Link>}
            </div>
            <div className="tbl-wrap"><table className="tbl tbl-fixed" style={{ minWidth: "52rem" }}>
              <Cols w={["20%", "22%", "10%", "12%", "13%", "8%", "9%", "6%"]} />
              <thead><tr><th>Người được đánh giá</th><th>Chức danh</th><th>Cụm</th><th>Bước</th><th>Trạng thái</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th></th></tr></thead>
              <tbody>{list.slice(0, 500).map((r) => (
                <tr key={r.id} className={r.myTurn ? "bg-amber-50/60" : ""}>
                  <td><div className="font-medium">{r.snapshot.fullName}</div><div className="text-xs text-slate-500">{r.snapshot.code}{r.role && ` · Bạn: ${r.role}`}</div></td>
                  <td className="text-sm">{r.snapshot.title.no}. {r.snapshot.title.name}</td>
                  <td className="text-sm"><span className="whitespace-nowrap">{r.snapshot.site ? r.snapshot.site.code : "—"}</span>{r.merge && <div className="text-xs leading-snug text-indigo-700">{r.merge.merged ? (r.merge.waiting ? `kiêm nhiệm · chờ đủ ${r.merge.n} phiếu cấp 1` : `kiêm nhiệm · gộp ${r.merge.n} phiếu`) : `kiêm nhiệm · phần ${r.weight ?? "—"}%`}</div>}</td>
                  <td className="text-sm">{r.status === "FINALIZED" ? "Đã duyệt" : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                  <td><span className={`badge ${EVAL_STATUS[r.status].cls}`}>{EVAL_STATUS[r.status].label}</span></td>
                  <td className="text-right tabular-nums">{r.a?.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) ?? "—"}</td>
                  <td>{r.classification ?? "—"}</td>
                  <td><Link href={`/kpi-bch/${r.id}`} className={`btn btn-sm no-underline ${r.myTurn ? "btn-primary" : ""}`}>{r.myTurn ? (r.stage === 2 ? "Xác nhận" : r.stage === 1 ? "Duyệt" : "Chấm") : "Xem"}</Link></td>
                </tr>
              ))}</tbody>
            </table></div>
            {list.length > 500 && <p className="muted text-xs">Đang hiện 500/{list.length} — dùng ô tìm kiếm.</p>}
          </section>
        );
      })}
    </div>
  );
}
