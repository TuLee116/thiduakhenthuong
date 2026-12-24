import Link from "next/link";
import { guard } from "@/lib/page";
import { canAdmin, requireActor } from "@/lib/auth";
import { EVAL_STATUS } from "@/lib/labels";
import { ClassLabel } from "../bao-cao/parts";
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
import { listEssaySheets } from "@/server/services/essay";

export const dynamic = "force-dynamic";
const STEP = ["Cấp 1 – Đại diện", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"];

/** Phiếu tự luận văn phòng (cá nhân & tập thể phòng ban) mà mình chấm / duyệt; BKS, HĐQT xem tất cả */
export default async function Page() {
  const a = await guard(requireActor());
  // Mọi số liệu của trang tải song song — chờ 1 lượt thay vì nối tiếp
  const [rows, review, limits, awards, usage, units] = await Promise.all([
    listEssaySheets(a),
    nominationReviewBoard(a, "BLOCK"),
    limitBoard(a, "BLOCK"),
    awardTitles(),
    canEditAwards(a) ? awardUsage() : {},
    isRepresentative(a).then(async (rep) => (rep ? boardUnits(await nominationBoard(a), "BLOCK") : [])),
  ]);
  // Cấp 1: BTH đề xuất khen thưởng theo Khối/Ban; phiếu khác (tập thể, duyệt / theo dõi) bên dưới
  // BKS / Lãnh đạo: BTH đã gửi của các đơn vị
  const inBoard = new Set(units.flatMap((u) => u.members.flatMap((m) => (m.item?.sheetId ? [m.item.sheetId] : []))));
  const others = rows.filter((r) => !inBoard.has(r.id));
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(4) } as React.CSSProperties}>
      <Hero eyebrow="Đánh giá · Giải 4 (và tự luận tập thể)" title="Cá nhân Khối Phòng/Ban"
        actions={(canEditAwards(a) || limits.length > 0) ? <>{canEditAwards(a) && <HeroDialog label="★ Danh hiệu đề xuất"><AwardEditor awards={awards} usage={usage} defaultOpen /></HeroDialog>}{limits.length > 0 && <HeroDialog label="⚖ Giới hạn đề xuất"><LimitPanel periods={limits} site={false} awards={awards} defaultOpen /></HeroDialog>}</> : undefined}
        kpis={[
          { v: rows.filter((r) => r.subjectType !== "BLOCK").length, l: "phiếu cá nhân", sub: `${rows.filter((r) => r.subjectType === "BLOCK").length} phiếu tập thể` },
          { v: rows.filter((r) => r.myTurn).length, l: "phiếu đến lượt bạn", warn: rows.some((r) => r.myTurn) },
          { v: `${rows.length ? Math.round((rows.filter((r) => r.official).length / rows.length) * 100) : 0}%`, ring: rows.length ? (rows.filter((r) => r.official).length / rows.length) * 100 : 0, l: `đã chốt ${rows.filter((r) => r.official).length}/${rows.length}` },
        ]} />
      {units.length > 0 && <NominationBoard units={units} awards={awards} />}
      {review.length > 0 && <ReviewBoard lists={review} site={false} lv={{ l2: isLevel2(a), l3: isLevel3(a), purge: isLevel2(a) || canAdmin(a, "dot-xet") }} awards={awards} />}
      {(others.length > 0 || !units.length) && <section className="crit-card">
      <CardHead title={units.length ? "Phiếu khác (tập thể, duyệt / theo dõi)" : "Danh sách phiếu"} sub={`${others.length} phiếu`} />
      <div className="tbl-wrap">
        <table className="tbl text-sm">
          <thead><tr><th>Đợt</th><th>Loại</th><th>Đối tượng</th><th>Khối/Ban</th><th>Bước</th><th className="text-right">Điểm</th><th>Xếp loại</th><th /></tr></thead>
          <tbody>
            {others.map((r) => (
              <tr key={r.id} className={r.myTurn ? "row-turn" : ""}>
                <td>{r.period.name}</td>
                <td><span className={`badge ${r.subjectType === "BLOCK" ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"}`}>{r.subjectType === "BLOCK" ? "Tập thể" : "Cá nhân"}</span></td>
                <td><span className="font-semibold">{r.snapshot.name}</span>{r.snapshot.position && <div className="text-xs text-[var(--shell-muted)]">{r.snapshot.position}</div>}</td>
                <td>{r.snapshot.block}</td>
                <td>{r.official ? <span className={`badge ${EVAL_STATUS.FINALIZED.cls}`}>Đã chốt</span> : STEP[r.stage]}{r.myTurn && <span className="badge ml-1 bg-amber-100 text-amber-800">Đến lượt bạn</span>}</td>
                <td className="text-right font-semibold tabular-nums">{r.max ? `${r.total}/${r.max}` : "—"}</td>
                <td><ClassLabel label={r.classification} /></td>
                <td><Link className={`btn btn-sm no-underline ${r.myTurn ? "btn-primary" : ""}`} href={`/phieu-tu-luan/${r.id}`}>{r.myTurn ? (r.stage === 0 ? "Điền" : r.stage === 1 ? "Duyệt" : "Xác nhận") : "Xem"}</Link></td>
              </tr>
            ))}
            {!others.length && <tr><td colSpan={8} className="py-6 text-center text-slate-500">Chưa có phiếu tự luận nào.</td></tr>}
          </tbody>
        </table>
      </div>
      </section>}
    </div>
  );
}
