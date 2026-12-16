/**
 * Danh sách CBNV được phân công đánh giá (người chấm Cấp 1) — dùng ở trang Cá nhân Công trình / Cá nhân Phòng/Ban.
 * Chọn CBNV → Đánh giá ngay (tạo phiếu nếu chưa có) hoặc mở phiếu đã có.
 */
import Link from "next/link";
import { Cols } from "@/components/cols";
import { EVAL_STATUS } from "@/lib/labels";
import type { proposalBoard } from "@/server/services/proposals";
import { StatusBadge } from "../bao-cao/parts";
import { CardHead } from "../bao-cao/visual";
import { EssayButton, EssayWithdraw, ProposeButton, WithdrawButton } from "./buttons";

export type Board = Awaited<ReturnType<typeof proposalBoard>>;
type St = keyof typeof EVAL_STATUS;
const editable = (s: { mine: boolean; status: string }) => s.mine && (s.status === "DRAFT" || s.status === "RETURNED");

const Kn = ({ parts }: { parts: { site: string; weight: number | null; status: string | null }[] }) =>
  parts.length ? <span className="ml-1 text-xs text-indigo-700 dark:text-indigo-300">(kiêm nhiệm)</span> : null;

/** Cá nhân Công trình: CBNV theo cụm, chấm bằng KPI chức danh */
export function SiteBoard({ b }: { b: Board }) {
  const list = b.periods.flatMap((pp) => pp.sites.map((s) => ({ pp, s })));
  if (!list.length) return null;
  return (
    <>
      {list.map(({ pp, s }) => {
        const open = pp.period.bch && pp.period.ready && pp.period.status === "OPEN" && !pp.period.paused;
        const rows = s.members.filter((m) => m.titleNo || m.sheet);
        const done = rows.filter((m) => m.sheet && m.sheet.status !== "DRAFT").length;
        const noTitle = s.members.filter((m) => !m.titleNo && !m.sheet);
        return (
          <section key={`${pp.period.id}-${s.site.id}`} className="crit-card">
            <CardHead title={`CBNV cần đánh giá · ${s.site.name}`} sub={`${pp.period.name} · ${rows.length} người · đã gửi ${done}`} />
            <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "50rem" }}>
              <Cols w={["24%", "20%", "28%", "14%", "14%"]} />
              <thead><tr><th>Họ tên</th><th>Chức vụ</th><th>Bộ KPI chức danh</th><th>Trạng thái</th><th /></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className={m.sheet && editable(m.sheet) ? "row-turn" : ""}>
                    <td><span className="font-semibold">{m.name}</span><Kn parts={m.parts} />{m.projects.length > 1 && <div className="text-xs text-[var(--shell-muted)]">công trình: {m.projects.join(", ")}</div>}</td>
                    <td>{m.position}</td>
                    <td>{m.titleNo ? `${String(m.titleNo).padStart(2, "0")}. ${m.title}` : "—"}</td>
                    <td>{m.sheet ? <StatusBadge s={m.sheet.status as St} /> : <span className="text-xs text-[var(--shell-muted)]">Chưa đánh giá</span>}</td>
                    <td className="text-right">
                      {m.sheet ? (
                        <span className="inline-flex flex-wrap justify-end gap-1">
                          <Link className={`btn btn-sm no-underline ${editable(m.sheet) ? "btn-primary" : ""}`} href={`/kpi-bch/${m.sheet.id}`}>{editable(m.sheet) ? "Đánh giá" : "Xem"}</Link>
                          {m.sheet.canWithdraw && <WithdrawButton sheetId={m.sheet.id} name={m.name} parts={Math.max(1, m.parts.filter((o) => o.status).length)} />}
                        </span>
                      ) : m.titleNo && open ? <ProposeButton periodId={pp.period.id} userId={m.id} /> : null}
                    </td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={5} className="py-4 text-center text-[var(--shell-muted)]">Chưa có CBNV có chức vụ đã gắn chức danh KPI.</td></tr>}
              </tbody>
            </table></div>
            {noTitle.length > 0 && <p className="mt-2 text-xs text-[var(--shell-muted)]">{noTitle.length} người có chức vụ chưa gắn chức danh KPI: {noTitle.map((m) => `${m.name} (${m.position})`).join(" · ")}</p>}
          </section>
        );
      })}
    </>
  );
}

/** Cá nhân Phòng/Ban: CBNV văn phòng (phiếu tự luận) + phiếu tập thể phòng ban */
export function BlockBoard({ b }: { b: Board }) {
  const list = b.periods.flatMap((pp) => pp.blocks.map((bl) => ({ pp, bl })));
  if (!list.length) return null;
  return (
    <>
      {list.map(({ pp, bl }) => {
        const open = pp.period.ready && pp.period.status === "OPEN" && !pp.period.paused;
        const done = bl.members.filter((m) => m.sheet && m.sheet.status !== "DRAFT").length;
        return (
          <section key={`${pp.period.id}-${bl.block.id}`} className="crit-card">
            <CardHead title={`CBNV cần đánh giá · ${bl.block.name}`} sub={`${pp.period.name} · ${bl.members.length} người · đã gửi ${done}`}>
              {bl.unitSheet.enabled && (bl.unitSheet.sheet
                ? <Link className="crit-link no-underline" href={`/phieu-tu-luan/${bl.unitSheet.sheet.id}`}>Phiếu tập thể phòng ban →</Link>
                : open ? <EssayButton periodId={pp.period.id} subjectType="BLOCK" subjectId={bl.block.id} label="+ Phiếu tập thể phòng ban" /> : null)}
            </CardHead>
            {bl.individual ? (
              <div className="tbl-wrap"><table className="tbl tbl-fixed text-sm" style={{ minWidth: "50rem" }}>
                <Cols w={["26%", "22%", "24%", "14%", "14%"]} />
                <thead><tr><th>Họ tên</th><th>Chức vụ</th><th>Phòng</th><th>Trạng thái</th><th /></tr></thead>
                <tbody>
                  {bl.members.map((m) => (
                    <tr key={m.id} className={m.sheet && editable(m.sheet) ? "row-turn" : ""}>
                      <td><span className="font-semibold">{m.name}</span><Kn parts={m.parts} /></td><td>{m.position}</td><td>{m.department}</td>
                      <td>{m.sheet ? <StatusBadge s={m.sheet.status as St} /> : <span className="text-xs text-[var(--shell-muted)]">Chưa đánh giá</span>}</td>
                      <td className="text-right">
                        {m.sheet ? (
                          <span className="inline-flex flex-wrap justify-end gap-1">
                            <Link className={`btn btn-sm no-underline ${editable(m.sheet) ? "btn-primary" : ""}`} href={`/phieu-tu-luan/${m.sheet.id}`}>{editable(m.sheet) ? "Đánh giá" : "Xem"}</Link>
                            {m.sheet.canWithdraw && <EssayWithdraw sheetId={m.sheet.id} name={m.name} parts={Math.max(1, m.parts.filter((o) => o.status).length)} />}
                          </span>
                        ) : open ? <EssayButton periodId={pp.period.id} subjectType="USER" subjectId={m.id} label="Đánh giá" /> : null}
                      </td>
                    </tr>
                  ))}
                  {!bl.members.length && <tr><td colSpan={5} className="py-4 text-center text-[var(--shell-muted)]">Khối/Ban chưa có CBNV nào được phân công.</td></tr>}
                </tbody>
              </table></div>
            ) : <p className="text-xs text-[var(--shell-muted)]">Đợt này không dùng phiếu tự luận cá nhân văn phòng.</p>}
          </section>
        );
      })}
    </>
  );
}

/** CBNV cùng đợt để chuyển nhanh trong màn hình đánh giá */
export type Peer = { userId: string; name: string; position: string; group: string; sheetId: string | null; status: string | null; canCreate: boolean };
export function sitePeers(b: Board, periodId: string): Peer[] {
  const pp = b.periods.find((x) => x.period.id === periodId);
  if (!pp) return [];
  const open = pp.period.bch && pp.period.status === "OPEN" && !pp.period.paused;
  return pp.sites.flatMap((s) => s.members.filter((m) => m.titleNo || m.sheet).map((m) => ({ userId: m.id, name: m.name, position: m.position, group: s.site.name, sheetId: m.sheet?.id ?? null, status: m.sheet?.status ?? null, canCreate: !m.sheet && !!m.titleNo && open })));
}
export function blockPeers(b: Board, periodId: string): Peer[] {
  const pp = b.periods.find((x) => x.period.id === periodId);
  if (!pp) return [];
  const open = pp.period.status === "OPEN" && !pp.period.paused;
  return pp.blocks.filter((bl) => bl.individual).flatMap((bl) => bl.members.map((m) => ({ userId: m.id, name: m.name, position: m.position, group: bl.block.name, sheetId: m.sheet?.id ?? null, status: m.sheet?.status ?? null, canCreate: !m.sheet && open })));
}
