import Link from "next/link";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { PERIOD_STATUS } from "@/lib/labels";
import { Denied } from "@/components/denied";
import { Cols } from "@/components/cols";
import { viewScope } from "@/server/services/access";
import { reportPeriods } from "@/server/services/reports";
import { otherAwardBoard } from "@/server/services/other-awards";
import { PeriodPicker } from "../../bao-cao/parts";
import { CardHead, Hero, accentOf } from "../../bao-cao/visual";
import { canPurgeNominations } from "@/server/services/nominations";
import { PurgeButton } from "../../de-xuat/purge-ui";
import { MUC } from "../../bao-cao/muc";
import { Opinion } from "../../bao-cao/muc-ca-nhan-van-phong";

export const dynamic = "force-dynamic";
const LIST_ST: Record<string, [string, string]> = { DRAFT: ["Cấp 1 đang lập", "bg-slate-100 text-slate-700"], PENDING_FINAL: ["Chờ Lãnh đạo chốt", "bg-indigo-100 text-indigo-800"], FINALIZED: ["Đã chốt", "bg-emerald-100 text-emerald-800"], SUBMITTED: ["Chờ BKS duyệt", "bg-blue-100 text-blue-800"], RETURNED: ["Trả lại Cấp 1", "bg-amber-100 text-amber-800"] };

/** BTH GIẢI CÁ NHÂN KHÁC — tự gom từ BTH đề xuất của mọi Cấp 1 (danh hiệu phụ), theo từng danh hiệu */
export default async function Page({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const a = await guard(requireActor());
  if (!(await viewScope(a)).all) return <Denied>BTH Giải cá nhân khác dành cho Ban Kiểm soát, Ban Lãnh đạo, HĐQT và người xem báo cáo toàn công ty.</Denied>;
  const sp = await searchParams;
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  if (!pid) return <div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div>;
  const b = await otherAwardBoard(a, pid);
  const sent = b.groups.reduce((t, g) => t + g.rows.filter((r) => ["SUBMITTED", "PENDING_FINAL", "FINALIZED"].includes(r.status)).length, 0);
  const rows = b.groups.reduce((t, g) => t + g.rows.length, 0);
  const done = b.groups.reduce((t, g) => t + g.rows.filter((r) => r.status === "FINALIZED").length, 0);
  const del = canPurgeNominations(a) && b.period.status !== "PUBLISHED";
  return (
    <div className="space-y-4" style={{ "--aw": accentOf(MUC.length + 1) } as React.CSSProperties}>
      <Hero eyebrow="Tổng quan" title="BTH Giải cá nhân khác"
        meta={<><span className={`badge ${PERIOD_STATUS[b.period.status].cls}`}>{PERIOD_STATUS[b.period.status].label}</span><span>{b.period.name} · tự gom từ BTH đề xuất của Cấp 1 (Công trình + Phòng/Ban)</span></>}
        actions={<><Link href={`/tong-quan?periodId=${pid}`} className="btn btn-sm no-underline">← Tổng quan</Link>{del && <Link href="/xoa-de-xuat" className="btn btn-sm no-underline">🗑 Xoá nhiều người</Link>}{periods.length > 1 && <PeriodPicker periods={periods} value={pid} action="/tong-quan/giai-khac" />}</>}
        kpis={[
          { v: b.total.toLocaleString("vi-VN"), l: "Cá nhân được đề xuất", icon: "people", tone: "accent" },
          { v: rows.toLocaleString("vi-VN"), l: "Lượt đề xuất", sub: `${b.groups.filter((g) => g.rows.length).length}/${b.groups.length} danh hiệu có người` },
          { v: `${rows ? Math.round((sent / rows) * 100) : 0}%`, ring: rows ? (sent / rows) * 100 : 0, l: "BTH đã gửi BKS", sub: `${sent}/${rows} lượt · Lãnh đạo đã chốt ${done}`, tone: "green" },
        ]} />
      {b.groups.map((g, k) => (
        <section key={g.code} className="crit-card">
          <CardHead title={<>{k + 1}. {g.name}</>} sub={`${g.rows.length} người · Cấp 1 chọn danh hiệu này trong BTH đề xuất`} />
          {g.rows.length ? (
            <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "85rem" }}>
              <Cols w={["3rem", null, "9rem", "4.5rem", "10rem", "9rem", "5rem", "6rem", "8rem", "8rem", "8.5rem", ...(del ? ["5rem"] : [])]} />
              <thead><tr><th>#</th><th>Cá nhân</th><th>Chức danh</th><th>Cấp bậc</th><th>Đơn vị</th><th>Cấp 1 đề xuất</th><th className="text-center" title="Xếp hạng Cấp 1 trong BTH Phòng/Ban">Xếp hạng</th><th className="text-center">Ưu tiên<span className="th-sub">Cấp 1</span></th><th>Cấp 2 · BKS</th><th>Cấp 3 · Lãnh đạo</th><th>BTH</th>{del && <th className="text-center">Xoá</th>}</tr></thead>
              <tbody>{g.rows.map((r, i) => (
                <tr key={`${r.userId}:${r.award}`}>
                  <td className="text-[var(--shell-muted)]">{i + 1}</td>
                  <td><Link href={`/de-xuat/${r.ids[0]}`} className="font-semibold" title="Mở phiếu đề xuất">{r.name}</Link><br />{r.short && <span className="nb-new">Chưa đủ 6 tháng</span>}{r.awardOther && <div className="text-xs text-[var(--shell-muted)]">Ghi rõ: {r.awardOther}</div>}</td>
                  <td>{r.position}</td>
                  <td className="tabular-nums">{r.grade}</td>
                  <td>{r.units.join(", ")}<div className="text-xs text-[var(--shell-muted)]">{r.unitType === "SITE" ? "Công trình" : "Phòng/Ban"}</div></td>
                  <td>{r.proposers.join(", ")}{r.proposers.length > 1 && <div className="text-xs text-indigo-700">kiêm nhiệm</div>}</td>
                  <td className="text-center">{r.rank ? <span className={`rk rk-${r.rank}`}>{r.rank}</span> : <span className="text-[var(--shell-muted)]">—</span>}</td>
                  <td className="whitespace-nowrap text-center font-semibold">{r.cap1Priority ? `Ưu tiên ${r.cap1Priority}` : "—"}</td>
                  <td><Opinion o={r.review} /></td>
                  <td><Opinion o={r.final} /></td>
                  <td><span className={`badge ${LIST_ST[r.status]?.[1] ?? ""}`}>{LIST_ST[r.status]?.[0] ?? r.status}</span></td>
                  {del && <td className="text-center"><PurgeButton target={{ ids: r.ids, name: r.name, hasKpi: r.hasKpi }} /></td>}
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className="text-sm text-[var(--shell-muted)]">Chưa có Cấp 1 nào đề xuất danh hiệu này.</p>}
        </section>
      ))}
      {!b.groups.length && <div className="card text-sm text-[var(--shell-muted)]">Danh mục chưa có danh hiệu phụ (ngoài Xuất sắc, Tốt) — thêm ở “Danh hiệu đề xuất”.</div>}
    </div>
  );
}
