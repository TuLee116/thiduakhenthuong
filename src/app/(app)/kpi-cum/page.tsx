import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { canSeeOverview } from "@/server/services/access";
import { ClassLabel, StatusBadge } from "../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../bao-cao/visual";
import { canViewAllSiteKpi, listSheets, siteTargetBoard } from "@/server/services/site-kpi-sheets";
import { TargetPanel } from "./targets";

export const dynamic = "force-dynamic";
const STEP = ["BCH tự đánh giá", "BKS kiểm tra", "BLĐ chốt"];

export default async function Page() {
  const a = await guard(requireActor());
  const [rows, sum] = await Promise.all([listSheets(a), canSeeOverview(a)]); // sum – tổng hợp: toàn bộ hoặc đơn vị được giao
  const periods = [...new Map(rows.map((r) => [r.period.id, r.period])).values()];
  const all = canViewAllSiteKpi(a);
  // BKS: giao mục tiêu sản lượng cho từng cụm (đợt chưa công bố)
  const targets = await Promise.all(periods.filter((p) => p.status !== "PUBLISHED").map(async (p) => ({ p, rows: await siteTargetBoard(a, p.id) })));
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(1) } as React.CSSProperties}>
      <Hero eyebrow="Danh sách phiếu · Giải 1" title="KPI tập thể Cụm công trình"
        actions={<Link href="/kpi-cum/huong-dan" className="btn btn-sm no-underline">? Hướng dẫn chấm</Link>}
        kpis={[
          { v: rows.length, l: "phiếu" },
          { v: rows.filter((r) => r.myTurn).length, l: "phiếu đến lượt bạn", warn: rows.some((r) => r.myTurn) },
          { v: `${rows.length ? Math.round((rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100) : 0}%`, ring: rows.length ? (rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100 : 0, l: `đã chốt ${rows.filter((r) => r.status === "FINALIZED").length}/${rows.length}` },
        ]} />
      {targets.map(({ p, rows: t }) => t && t.length > 0 && <TargetPanel key={p.id} periodId={p.id} periodName={p.name} rows={t} />)}
      {rows.length === 0 && <div className="crit-card text-sm text-[var(--shell-muted)]">Chưa có phiếu KPI cụm nào{all ? "" : " được phân công cho bạn"}. Phiếu được tạo khi mở đợt xét có chấm KPI cụm, cho các cụm đã có đại diện.</div>}
      {periods.map((p) => {
        const list = rows.filter((r) => r.period.id === p.id);
        const done = list.filter((r) => r.status === "FINALIZED").length;
        return (
          <section key={p.id} className="crit-card">
            <CardHead title={p.name} sub={`${done}/${list.length} phiếu đã chốt`}>{sum && <Link href={`/kpi-cum/tong-hop?periodId=${p.id}`} className="crit-link no-underline">Bảng tổng hợp →</Link>}</CardHead>
            <div className="tbl-wrap">
              <table className="tbl tbl-fixed" style={{ minWidth: "48rem" }}>
                <Cols w={["28%", "16%", "14%", "11%", "12%", "12%", "7%"]} />
                <thead><tr><th>Cụm công trình</th><th>Bước hiện tại</th><th>Trạng thái</th><th className="text-right">Tổng điểm tạm</th><th>Xếp loại tạm</th><th>Lỗi nghiêm trọng</th><th></th></tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className={r.myTurn ? "row-turn" : ""}>
                      <td><div className="font-semibold">{r.snapshot.name}</div><div className="text-xs text-[var(--shell-muted)]">{r.snapshot.code} · {r.snapshot.location}{r.role && ` · Bạn: ${r.role}`}</div></td>
                      <td className="text-sm">{r.status === "FINALIZED" ? "Đã chốt" : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                      <td><StatusBadge s={r.status} /></td>
                      <td className="text-right font-semibold tabular-nums">{r.aTemp ?? (r.missing ? <span className="text-xs font-normal text-slate-500">thiếu {r.missing} mục</span> : "—")}</td>
                      <td><ClassLabel label={r.classTemp} /></td>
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
