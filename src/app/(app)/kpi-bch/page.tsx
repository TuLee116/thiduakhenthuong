import Link from "next/link";
import { Cols } from "@/components/cols";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { canSeeOverview } from "@/server/services/access";
import { ClassLabel, StatusBadge } from "../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../bao-cao/visual";
import { isRepresentative } from "@/server/services/proposals";
import { nominationBoard, nominationReviewBoard } from "@/server/services/nominations";
import { isLevel2, isLevel3 } from "@/lib/levels";
import { ReviewBoard } from "../de-xuat/review-board";
import { LimitPanel } from "../de-xuat/limits";
import { limitBoard } from "@/server/services/nomination-limits";
import { NominationBoard } from "../de-xuat/nomination-board";
import { awardTitles, awardUsage, canEditAwards } from "@/server/services/award-titles";
import { AwardEditor } from "../de-xuat/award-editor";
import { HeroDialog } from "@/components/hero-dialog";
import { boardUnits } from "../de-xuat/units";
import { canViewAllBch, listBchSheets } from "@/server/services/bch-kpi-sheets";
import { bchWeightTable } from "@/server/services/bch-kpi";
import { BchWeights } from "./weights";
import { PurgeBar } from "./purge";
import { canAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
const STEP = ["Cấp 1 – Đại diện", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"];

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; turn?: string }> }) {
  const a = await guard(requireActor());
  const sp = await searchParams;
  const all = canViewAllBch(a);
  // Mọi số liệu của trang tải song song — chờ 1 lượt thay vì 8 lượt nối tiếp
  const [sum, sheets, review, limits, awards, usage, weights, units] = await Promise.all([
    canSeeOverview(a), // tổng hợp: toàn bộ hoặc đơn vị được giao
    listBchSheets(a),
    nominationReviewBoard(a, "SITE"),
    limitBoard(a, "SITE"),
    awardTitles(),
    canEditAwards(a) ? awardUsage() : {},
    bchWeightTable(),
    isRepresentative(a).then(async (rep) => (rep ? boardUnits(await nominationBoard(a), "SITE") : [])),
  ]);
  const rows = sheets.filter((r) => (!sp.turn || r.myTurn) && (!sp.q || `${r.snapshot.fullName} ${r.snapshot.position ?? ""} ${r.snapshot.title.name} ${r.snapshot.site?.name ?? ""}`.toLowerCase().includes(sp.q.toLowerCase())));
  // Cấp 1: BTH đề xuất khen thưởng theo cụm (chọn CBNV → phiếu đề xuất + KPI); phiếu khác (duyệt / theo dõi) bên dưới
  // BKS / Lãnh đạo: BTH đã gửi của các đơn vị
  const inBoard = new Set(units.flatMap((u) => u.members.flatMap((m) => (m.item?.sheetId ? [m.item.sheetId] : []))));
  const others = rows.filter((r) => !inBoard.has(r.id));
  const periods = [...new Map(others.map((r) => [r.period.id, r.period])).values()];
  const mine = rows.filter((r) => r.myTurn).length;
  const purge = isLevel2(a) || canAdmin(a, "dot-xet"); // BKS / quản trị đợt: xoá phiếu để đề xuất lại
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(3) } as React.CSSProperties}>
      <Hero eyebrow="Đánh giá · Giải 3" title="Cá nhân Công trình"
        actions={<><Link href="/huong-dan#cap-1" className="btn btn-sm no-underline">? Hướng dẫn</Link>{canEditAwards(a) && <HeroDialog label="★ Danh hiệu đề xuất"><AwardEditor awards={awards} usage={usage} defaultOpen /></HeroDialog>}{limits.length > 0 && <HeroDialog label="⚖ Giới hạn đề xuất"><LimitPanel periods={limits} site={true} awards={awards} defaultOpen /></HeroDialog>}{weights && <BchWeights data={weights} />}</>}
        kpis={[
          { v: rows.length, l: "phiếu" },
          { v: rows.filter((r) => r.myTurn).length, l: "phiếu đến lượt bạn", warn: rows.some((r) => r.myTurn) },
          { v: `${rows.length ? Math.round((rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100) : 0}%`, ring: rows.length ? (rows.filter((r) => r.status === "FINALIZED").length / rows.length) * 100 : 0, l: `đã chốt ${rows.filter((r) => r.status === "FINALIZED").length}/${rows.length}` },
        ]} />
      {units.length > 0 && <NominationBoard units={units} awards={awards} />}
      {review.length > 0 && <ReviewBoard lists={review} site={true} lv={{ l2: isLevel2(a), l3: isLevel3(a), purge }} awards={awards} />}
      {(others.length > 0 || !!sp.q || !!sp.turn) && <form className="crit-card flex flex-wrap items-center gap-2" method="get">
        <input name="q" defaultValue={sp.q ?? ""} className="input max-w-72" placeholder="Tìm tên, mã, chức danh, cụm…" />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="turn" value="1" defaultChecked={!!sp.turn} /> Chỉ phiếu đến lượt tôi ({mine})</label>
        <button className="btn">Lọc</button>
      </form>}
      {rows.length === 0 && !units.length && <div className="crit-card text-sm text-[var(--shell-muted)]">Chưa có phiếu KPI cá nhân theo chức danh nào{all ? "" : " được giao cho bạn"}. Người chấm được phân công chọn CBNV đề xuất khen thưởng tại đây.</div>}
      {periods.map((p) => {
        const list = others.filter((r) => r.period.id === p.id);
        const done = list.filter((r) => r.status === "FINALIZED").length;
        const del = purge && p.status !== "PUBLISHED";
        return (
          <section key={p.id} className="crit-card">
            <CardHead title={p.name} sub={`${done}/${list.length} phiếu đã duyệt`}>{sum && <Link href={`/kpi-bch/tong-hop?periodId=${p.id}`} className="crit-link no-underline">Bảng tổng hợp →</Link>}</CardHead>
            <form id={`bch-${p.id}`} className="tbl-wrap"><table className="tbl tbl-fixed" style={{ minWidth: "52rem" }}>
              <Cols w={del ? ["4%", "19%", "20%", "10%", "12%", "12%", "8%", "9%", "6%"] : ["20%", "22%", "10%", "12%", "13%", "8%", "9%", "6%"]} />
              <thead><tr>{del && <th />}<th>Người được đánh giá</th><th>Chức danh</th><th>Cụm</th><th>Bước</th><th>Trạng thái</th><th className="text-right">Tổng điểm</th><th>Xếp loại</th><th></th></tr></thead>
              <tbody>{list.slice(0, 500).map((r) => (
                <tr key={r.id} className={r.myTurn ? "row-turn" : ""}>
                  {del && <td><input type="checkbox" name="u" value={r.userId} data-name={r.snapshot.fullName} aria-label={`Chọn ${r.snapshot.fullName}`} /></td>}
                  <td><div className="font-semibold">{r.snapshot.fullName}</div>{r.role && <div className="text-xs text-[var(--shell-muted)]">Bạn: {r.role}</div>}</td>
                  <td className="text-sm">{r.snapshot.position || r.snapshot.title.name}{r.snapshot.position && r.snapshot.position.trim().toLowerCase() !== r.snapshot.title.name.toLowerCase() && <div className="text-xs text-[var(--shell-muted)]">Mẫu KPI: {r.snapshot.title.name}</div>}</td>
                  <td className="text-sm"><span title={r.snapshot.site?.code}>{r.snapshot.site ? r.snapshot.site.name : "—"}</span>{r.merge && <div className="text-xs leading-snug text-indigo-700">{r.merge.merged ? (r.merge.waiting ? `kiêm nhiệm · chờ đủ ${r.merge.n} phiếu cấp 1` : `kiêm nhiệm · gộp ${r.merge.n} phiếu`) : `kiêm nhiệm · phần ${r.weight ?? "—"}%`}</div>}</td>
                  <td className="text-sm">{r.status === "FINALIZED" ? "Đã duyệt" : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                  <td><StatusBadge s={r.status} /></td>
                  <td className="text-right font-semibold tabular-nums">{r.a?.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) ?? "—"}</td>
                  <td><ClassLabel label={r.classification} /></td>
                  <td><Link href={`/kpi-bch/${r.id}`} className={`btn btn-sm no-underline ${r.myTurn ? "btn-primary" : ""}`}>{r.myTurn ? (r.stage === 2 ? "Xác nhận" : r.stage === 1 ? "Duyệt" : "Chấm") : "Xem"}</Link></td>
                </tr>
              ))}</tbody>
            </table></form>
            {del && <PurgeBar formId={`bch-${p.id}`} periodId={p.id} />}
            {list.length > 500 && <p className="muted text-xs">Đang hiện 500/{list.length} — dùng ô tìm kiếm.</p>}
          </section>
        );
      })}
    </div>
  );
}
