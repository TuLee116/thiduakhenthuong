import Link from "next/link";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { EVAL_STATUS } from "@/lib/labels";
import { proposalBoard } from "@/server/services/proposals";
import { EssayButton, EssayWithdraw, ProposeButton, WithdrawButton } from "./buttons";
import { Cols } from "@/components/cols";

/** Cột cố định: các cụm / Khối-Ban xếp chồng thẳng hàng nhau */
const COLS_SITE = ["24%", "18%", "28%", "14%", "16%"];
const COLS_BLOCK = ["24%", "18%", "28%", "14%", "16%"];

export const dynamic = "force-dynamic";

/** Người chấm: chọn người đề xuất trong số CBNV được phân công và chấm cấp 1 */
export default async function Page() {
  const a = await guard(requireActor());
  const b = await proposalBoard(a);
  const none = !b.units.sites.length && !b.units.blocks.length;
  return (
    <>
      <h1>Đề xuất & đánh giá</h1>
      <p className="muted text-sm">Người chấm chọn <b>người đề xuất</b> trong danh sách được phân công rồi chấm <b>Cấp 1</b> theo bộ KPI của chức danh người đó → <b>Cấp 2 – BKS</b> (giữ nguyên hoặc điều chỉnh) → <b>Cấp 3 – Lãnh đạo</b> xác nhận (kết quả = cấp 2).</p>
      {none && <div className="card text-sm">Bạn chưa được phân công chấm CBNV nào. Quản trị phân công ở <b>Quản trị → Nhập Excel → Phân công chấm</b>.</div>}
      {!none && <p className="text-sm">Bạn được phân công chấm <b>{b.assignedCount}</b> CBNV — chỉ những người này hiển thị bên dưới. Người <b>(kiêm nhiệm)</b>: mỗi người chấm điền phiếu Cấp 1 riêng; đủ phiếu thì gộp 1 phiếu cho BKS / Lãnh đạo duyệt.</p>}
      {!none && !b.periods.length && <div className="card text-sm">Chưa có đợt đang mở cho phần việc của bạn.</div>}
      {b.periods.map((pp) => (
        <section key={pp.period.id} className="space-y-3">
          <h2 className="!mb-0">{pp.period.name} <span className="text-sm font-normal text-slate-500">· {pp.period.code}{pp.period.paused ? " · ĐANG TẠM DỪNG" : ""}</span></h2>
                    {pp.sites.map((s) => {
            const proposed = s.members.filter((m) => m.sheet).length;
            return (
              <div key={s.site.id} className="card space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><h3 className="!mb-0">{s.site.code} – {s.site.name}</h3><div className="text-xs text-slate-500">{s.site.location} · {s.members.length} người · đã đề xuất {proposed}</div></div>
                  {s.siteSheet && <Link className="btn btn-sm" href={`/kpi-cum/${s.siteSheet.id}`}>Phiếu KPI cụm ({EVAL_STATUS[s.siteSheet.status as keyof typeof EVAL_STATUS]?.label ?? s.siteSheet.status})</Link>}
                </div>
                <div className="tbl-wrap">
                  <table className="tbl tbl-fixed text-sm" style={{ minWidth: "46rem" }}>
                    <Cols w={COLS_SITE} /><thead><tr><th>Họ tên</th><th>Chức vụ</th><th>Bộ KPI chức danh</th><th>Trạng thái</th><th /></tr></thead>
                    <tbody>
                      {s.members.filter((m) => m.titleNo || m.sheet).map((m) => (
                        <tr key={m.id} className={m.sheet ? "" : "text-slate-600"}>
                          <td>{m.name}
                            {m.parts.length > 0 && (
                              <span className="ml-1 text-xs text-indigo-700 dark:text-indigo-300" title={`Người chấm: ${m.parts.map((o) => `${o.site}${o.weight !== null ? ` ${o.weight}%` : ""}${o.status ? ` (${EVAL_STATUS[o.status as keyof typeof EVAL_STATUS]?.label ?? o.status})` : " (chưa có phiếu)"}`).join(" · ")}`}>(kiêm nhiệm)</span>
                            )}
                            {m.projects.length > 1 && <div className="text-xs text-slate-500">công trình: {m.projects.join(", ")}</div>}
                          </td>
                          <td>{m.position}</td>
                          <td>{m.titleNo ? `${String(m.titleNo).padStart(2, "0")}. ${m.title}` : <span className="text-xs text-amber-700">chức vụ chưa gắn chức danh KPI</span>}</td>
                          <td>{m.sheet ? <span className={`badge ${EVAL_STATUS[m.sheet.status as keyof typeof EVAL_STATUS]?.cls ?? ""}`}>{EVAL_STATUS[m.sheet.status as keyof typeof EVAL_STATUS]?.label ?? m.sheet.status}</span> : <span className="text-xs text-slate-400">Chưa đề xuất</span>}</td>
                          <td className="space-y-1">
                            {m.sheet ? (
                              <>
                                <Link className={`btn btn-sm no-underline ${m.sheet.mine && (m.sheet.status === "DRAFT" || m.sheet.status === "RETURNED") ? "btn-primary" : ""}`} href={`/kpi-bch/${m.sheet.id}`}>{m.sheet.mine && (m.sheet.status === "DRAFT" || m.sheet.status === "RETURNED") ? "Chấm" : "Xem"}</Link>
                                {m.sheet.canWithdraw && <WithdrawButton sheetId={m.sheet.id} name={m.name} parts={Math.max(1, m.parts.filter((o) => o.status).length)} />}
                              </>
                            ) : m.titleNo && pp.period.bch && pp.period.ready && pp.period.status === "OPEN" && !pp.period.paused ? <ProposeButton periodId={pp.period.id} userId={m.id} /> : null}
                          </td>
                        </tr>
                      ))}
                      {!s.members.some((m) => m.titleNo || m.sheet) && <tr><td colSpan={5} className="py-4 text-center text-slate-500">Chưa có người giữ chức vụ đã gắn chức danh KPI (quản trị gắn ở Hệ quy chiếu → KPI cá nhân theo chức danh).</td></tr>}
                    </tbody>
                  </table>
                </div>
                {s.members.some((m) => !m.titleNo && !m.sheet) && (
                  <details className="text-xs text-slate-500">
                    <summary className="cursor-pointer">{s.members.filter((m) => !m.titleNo && !m.sheet).length} người có chức vụ chưa gắn chức danh KPI (chưa đề xuất được)</summary>
                    <p className="mt-1">{s.members.filter((m) => !m.titleNo && !m.sheet).map((m) => `${m.name} (${m.position})`).join(" · ")}</p>
                  </details>
                )}
              </div>
            );
          })}
          {pp.blocks.map((bl) => {
            const open = pp.period.ready && pp.period.status === "OPEN" && !pp.period.paused;
            const st = (x: string) => EVAL_STATUS[x as keyof typeof EVAL_STATUS];
            return (
              <div key={bl.block.id} className="card space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><h3 className="!mb-0">Văn phòng – {bl.block.name}</h3><div className="text-xs text-slate-500">{bl.members.length} người · đã đề xuất {bl.members.filter((m) => m.sheet).length}</div></div>
                  {bl.unitSheet.enabled && (bl.unitSheet.sheet
                    ? <Link className="btn btn-sm" href={`/phieu-tu-luan/${bl.unitSheet.sheet.id}`}>Phiếu tập thể phòng ban ({st(bl.unitSheet.sheet.status)?.label})</Link>
                    : open ? <EssayButton periodId={pp.period.id} subjectType="BLOCK" subjectId={bl.block.id} label="+ Lập phiếu tập thể phòng ban" /> : null)}
                </div>
                {bl.individual ? (
                  <div className="tbl-wrap">
                    <table className="tbl tbl-fixed text-sm" style={{ minWidth: "46rem" }}>
                      <Cols w={COLS_BLOCK} /><thead><tr><th>Họ tên</th><th>Chức vụ</th><th>Phòng</th><th>Trạng thái</th><th /></tr></thead>
                      <tbody>
                        {bl.members.map((m) => (
                          <tr key={m.id}>
                            <td>{m.name}{m.parts.length > 0 && (
                              <span className="ml-1 text-xs text-indigo-700 dark:text-indigo-300" title={`Người chấm: ${m.parts.map((o) => `${o.site}${o.weight !== null ? ` ${o.weight}%` : ""}${o.status ? ` (${EVAL_STATUS[o.status as keyof typeof EVAL_STATUS]?.label ?? o.status})` : " (chưa có phiếu)"}`).join(" · ")}`}>(kiêm nhiệm)</span>
                            )}</td><td>{m.position}</td><td>{m.department}</td>
                            <td>{m.sheet ? <span className={`badge ${st(m.sheet.status)?.cls ?? ""}`}>{st(m.sheet.status)?.label}</span> : <span className="text-xs text-slate-400">Chưa đề xuất</span>}</td>
                            <td className="space-y-1">
                              {m.sheet ? (
                                <>
                                  <Link className={`btn btn-sm no-underline ${m.sheet.mine && (m.sheet.status === "DRAFT" || m.sheet.status === "RETURNED") ? "btn-primary" : ""}`} href={`/phieu-tu-luan/${m.sheet.id}`}>{m.sheet.mine && (m.sheet.status === "DRAFT" || m.sheet.status === "RETURNED") ? "Điền" : "Xem"}</Link>
                                  {m.sheet.canWithdraw && <EssayWithdraw sheetId={m.sheet.id} name={m.name} parts={Math.max(1, m.parts.filter((o) => o.status).length)} />}
                                </>
                              ) : open ? <EssayButton periodId={pp.period.id} subjectType="USER" subjectId={m.id} label="+ Đề xuất & điền" /> : null}
                            </td>
                          </tr>
                        ))}
                        {!bl.members.length && <tr><td colSpan={5} className="py-4 text-center text-slate-500">Khối/Ban chưa có CBNV nào.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="text-xs text-slate-500">Đợt này không dùng phiếu tự luận cá nhân văn phòng.</p>}
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}
