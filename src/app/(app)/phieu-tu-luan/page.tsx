import Link from "next/link";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { EVAL_STATUS } from "@/lib/labels";
import { ClassLabel } from "../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../bao-cao/visual";
import { isRepresentative, proposalBoard } from "@/server/services/proposals";
import { BlockBoard } from "../de-xuat/board";
import { listEssaySheets } from "@/server/services/essay";

export const dynamic = "force-dynamic";
const STEP = ["Cấp 1 – Đại diện", "Cấp 2 – BKS", "Cấp 3 – Lãnh đạo"];

/** Phiếu tự luận văn phòng (cá nhân & tập thể phòng ban) mà mình chấm / duyệt; BKS, HĐQT xem tất cả */
export default async function Page() {
  const a = await guard(requireActor());
  const rows = await listEssaySheets(a);
  // Người chấm Cấp 1: danh sách CBNV được phân công → Đánh giá trực tiếp; phiếu khác (duyệt / theo dõi) bên dưới
  const board = (await isRepresentative(a)) ? await proposalBoard(a) : null;
  const hasBoard = !!board?.periods.some((pp) => pp.blocks.length);
  const inBoard = new Set(board?.periods.flatMap((pp) => pp.blocks.flatMap((bl) => [...(bl.unitSheet.sheet ? [bl.unitSheet.sheet.id] : []), ...bl.members.flatMap((m) => (m.sheet ? [m.sheet.id] : []))])) ?? []);
  const others = rows.filter((r) => !inBoard.has(r.id));
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(4) } as React.CSSProperties}>
      <Hero eyebrow="Chấm điểm · Giải 4 (và tự luận tập thể)" title="Cá nhân Phòng/Ban"
        kpis={[
          { v: rows.filter((r) => r.subjectType !== "BLOCK").length, l: "phiếu cá nhân", sub: `${rows.filter((r) => r.subjectType === "BLOCK").length} phiếu tập thể` },
          { v: rows.filter((r) => r.myTurn).length, l: "phiếu đến lượt bạn", warn: rows.some((r) => r.myTurn) },
          { v: `${rows.length ? Math.round((rows.filter((r) => r.official).length / rows.length) * 100) : 0}%`, ring: rows.length ? (rows.filter((r) => r.official).length / rows.length) * 100 : 0, l: `đã chốt ${rows.filter((r) => r.official).length}/${rows.length}` },
        ]} />
      {hasBoard && <BlockBoard b={board!} />}
      {(others.length > 0 || !hasBoard) && <section className="crit-card">
      <CardHead title={hasBoard ? "Phiếu khác (duyệt / theo dõi)" : "Danh sách phiếu"} sub={`${others.length} phiếu`} />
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
