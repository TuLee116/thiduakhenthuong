import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { canSeeOverview } from "@/server/services/access";
import { ClassLabel, StatusBadge } from "../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../bao-cao/visual";
import { isRepresentative, proposalBoard } from "@/server/services/proposals";
import { SiteBoard } from "../de-xuat/board";
import { canViewAllBch, listBchSheets } from "@/server/services/bch-kpi-sheets";

export const dynamic = "force-dynamic";
const STEP = ["Cấp 1 – Đại diện", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"];

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; turn?: string }> }) {
  const a = await guard(requireActor());
  const sp = await searchParams;
  const all = canViewAllBch(a);
  const sum = await canSeeOverview(a); // tổng hợp: toàn bộ hoặc đơn vị được giao
  const rows = (await listBchSheets(a)).filter((r) => (!sp.turn || r.myTurn) && (!sp.q || `${r.snapshot.fullName} ${r.snapshot.code} ${r.snapshot.title.name} ${r.snapshot.site?.name ?? ""}`.toLowerCase().includes(sp.q.toLowerCase())));
  // Người chấm Cấp 1: danh sách CBNV được phân công → Đánh giá trực tiếp; phiếu khác (duyệt / theo dõi) bên dưới
  const board = (await isRepresentative(a)) ? await proposalBoard(a) : null;
  const hasBoard = !!board?.periods.some((pp) => pp.sites.length);
  const inBoard = new Set(board?.periods.flatMap((pp) => pp.sites.flatMap((s) => s.members.flatMap((m) => (m.sheet ? [m.sheet.id] : [])))) ?? []);
  const others = rows.filter((r) => !inBoard.has(r.id));
  const periods = [...new Map(others.map((r) => [r.period.id, r.period])).values()];
  const mine = rows.filter((r) => r.myTurn).length;
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(3) } as React.CSSProperties}>
      <Hero eyebrow="Chấm điểm · Giải 3" title="Cá nhân Công trình"
        actions={<Link href="/huong-dan#cap-1" className="btn btn-sm no-underline">? Hướng dẫn</Link>}
        kpis={[
          { v: rows.length, l: "phiếu" },
          { v: rows.filter((r) => r.myTurn).length, l: "phiếu đến lượt bạn", warn: rows.some((r) => r.myTurn) },
          { v: `${rows.length ? Math.round((rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100) : 0}%`, ring: rows.length ? (rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100 : 0, l: `đã chốt ${rows.filter((r) => r.status === "FINALIZED").length}/${rows.length}` },
        ]} />
      {hasBoard && <SiteBoard b={board!} />}
      {(others.length > 0 || !!sp.q || !!sp.turn) && <form className="crit-card flex flex-wrap items-center gap-2" method="get">
        <input name="q" defaultValue={sp.q ?? ""} className="input max-w-72" placeholder="Tìm tên, mã, chức danh, cụm…" />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="turn" value="1" defaultChecked={!!sp.turn} /> Chỉ phiếu đến lượt tôi ({mine})</label>
        <button className="btn">Lọc</button>
      </form>}
      {rows.length === 0 && !hasBoard && <div className="crit-card text-sm text-[var(--shell-muted)]">Chưa có phiếu KPI cá nhân theo chức danh nào{all ? "" : " được giao cho bạn"}. Người chấm được phân công sẽ thấy danh sách CBNV để đánh giá tại đây.</div>}
      {periods.map((p) => {
        const list = others.filter((r) => r.period.id === p.id);
        const done = list.filter((r) => r.status === "FINALIZED").length;
        return (
          <section key={p.id} className="crit-card">
            <CardHead title={p.name} sub={`${done}/${list.length} phiếu đã duyệt`}>{sum && <Link href={`/kpi-bch/tong-hop?periodId=${p.id}`} className="crit-link no-underline">Bảng tổng hợp →</Link>}</CardHead>
            <div className="tbl-wrap"><table className="tbl tbl-fixed" style={{ minWidth: "52rem" }}>
              <Cols w={["20%", "22%", "10%", "12%", "13%", "8%", "9%", "6%"]} />
              <thead><tr><th>Người được đánh giá</th><th>Chức danh</th><th>Cụm</th><th>Bước</th><th>Trạng thái</th><th className="text-right">Điểm A</th><th>Xếp loại</th><th></th></tr></thead>
              <tbody>{list.slice(0, 500).map((r) => (
                <tr key={r.id} className={r.myTurn ? "row-turn" : ""}>
                  <td><div className="font-semibold">{r.snapshot.fullName}</div><div className="text-xs text-[var(--shell-muted)]">{r.snapshot.code}{r.role && ` · Bạn: ${r.role}`}</div></td>
                  <td className="text-sm">{r.snapshot.title.no}. {r.snapshot.title.name}</td>
                  <td className="text-sm"><span className="whitespace-nowrap">{r.snapshot.site ? r.snapshot.site.code : "—"}</span>{r.merge && <div className="text-xs leading-snug text-indigo-700">{r.merge.merged ? (r.merge.waiting ? `kiêm nhiệm · chờ đủ ${r.merge.n} phiếu cấp 1` : `kiêm nhiệm · gộp ${r.merge.n} phiếu`) : `kiêm nhiệm · phần ${r.weight ?? "—"}%`}</div>}</td>
                  <td className="text-sm">{r.status === "FINALIZED" ? "Đã duyệt" : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                  <td><StatusBadge s={r.status} /></td>
                  <td className="text-right font-semibold tabular-nums">{r.a?.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) ?? "—"}</td>
                  <td><ClassLabel label={r.classification} /></td>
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
