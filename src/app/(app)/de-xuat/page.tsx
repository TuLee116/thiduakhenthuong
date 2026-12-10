import Link from "next/link";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { EVAL_STATUS } from "@/lib/labels";
import { proposalBoard } from "@/server/services/proposals";
import { ProposeButton, WithdrawButton } from "./buttons";

export const dynamic = "force-dynamic";

/** Đại diện đơn vị: chọn người đề xuất trong cụm và chấm cấp 1 theo bộ KPI chức danh */
export default async function Page() {
  const a = await guard(requireActor());
  const b = await proposalBoard(a);
  const none = !b.units.sites.length && !b.units.blocks.length;
  return (
    <>
      <h1>Đề xuất & đánh giá</h1>
      <p className="muted text-sm">Đại diện đơn vị chọn <b>người đề xuất</b> rồi chấm <b>Cấp 1</b> theo bộ KPI của chức danh người đó → <b>Cấp 2 – BKS</b> (giữ nguyên hoặc điều chỉnh) → <b>Cấp 3 – Lãnh đạo</b> xác nhận (kết quả = cấp 2).</p>
      {none && <div className="card text-sm">Bạn chưa là đại diện đơn vị nào. Quản trị chọn đại diện ở <b>Tổ chức → Cụm công trình / Khối-Ban → Đại diện đánh giá</b>.</div>}
      {b.units.blocks.length > 0 && (
        <div className="card text-sm">
          <b>Văn phòng</b> — bạn là đại diện: {b.units.blocks.map((x) => x.name).join(", ")}. Phiếu tập thể phòng ban xem ở mục Đánh giá Văn phòng; <b>đánh giá cá nhân văn phòng (mẫu tự luận)</b> sẽ có ở bản sau.
        </div>
      )}
      {b.units.sites.length > 0 && !b.periods.length && <div className="card text-sm">Chưa có đợt đang mở dùng KPI cá nhân theo chức danh.</div>}
      {b.periods.map((pp) => (
        <section key={pp.period.id} className="space-y-3">
          <h2 className="!mb-0">{pp.period.name} <span className="text-sm font-normal text-slate-500">· {pp.period.code}{pp.period.paused ? " · ĐANG TẠM DỪNG" : ""}</span></h2>
          {!pp.period.ready && <div className="warn text-sm">Đợt chưa chọn BKS (cấp 2) mặc định — quản trị cấu hình ở Đợt xét → Bước 3 → KPI cá nhân theo chức danh.</div>}
          {pp.sites.map((s) => {
            const proposed = s.members.filter((m) => m.sheet).length;
            return (
              <div key={s.site.id} className="card space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><h3 className="!mb-0">{s.site.code} – {s.site.name}</h3><div className="text-xs text-slate-500">{s.site.location} · {s.members.length} người · đã đề xuất {proposed}</div></div>
                  {s.siteSheet && <Link className="btn btn-sm" href={`/kpi-cum/${s.siteSheet.id}`}>Phiếu KPI cụm ({EVAL_STATUS[s.siteSheet.status as keyof typeof EVAL_STATUS]?.label ?? s.siteSheet.status})</Link>}
                </div>
                <div className="tbl-wrap">
                  <table className="tbl text-sm">
                    <thead><tr><th>Họ tên</th><th>Chức vụ</th><th>Bộ KPI chức danh</th><th>Trạng thái</th><th /></tr></thead>
                    <tbody>
                      {s.members.filter((m) => m.titleNo || m.sheet).map((m) => (
                        <tr key={m.id} className={m.sheet ? "" : "text-slate-600"}>
                          <td>{m.name}{m.projects.length > 1 && <div className="text-xs text-slate-500">kiêm nhiệm: {m.projects.join(", ")}</div>}</td>
                          <td>{m.position}</td>
                          <td>{m.titleNo ? `${String(m.titleNo).padStart(2, "0")}. ${m.title}` : <span className="text-xs text-amber-700">chức vụ chưa gắn chức danh KPI</span>}</td>
                          <td>{m.sheet ? <span className={`badge ${EVAL_STATUS[m.sheet.status as keyof typeof EVAL_STATUS]?.cls ?? ""}`}>{EVAL_STATUS[m.sheet.status as keyof typeof EVAL_STATUS]?.label ?? m.sheet.status}</span> : <span className="text-xs text-slate-400">Chưa đề xuất</span>}</td>
                          <td className="whitespace-nowrap">
                            {m.sheet ? (
                              <>
                                <Link className={`btn btn-sm no-underline ${m.sheet.mine && (m.sheet.status === "DRAFT" || m.sheet.status === "RETURNED") ? "btn-primary" : ""}`} href={`/kpi-bch/${m.sheet.id}`}>{m.sheet.mine && (m.sheet.status === "DRAFT" || m.sheet.status === "RETURNED") ? "Chấm" : "Xem"}</Link>
                                {m.sheet.canWithdraw && <WithdrawButton sheetId={m.sheet.id} name={m.name} />}
                              </>
                            ) : m.titleNo && pp.period.ready && pp.period.status === "OPEN" && !pp.period.paused ? <ProposeButton periodId={pp.period.id} userId={m.id} /> : null}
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
        </section>
      ))}
    </>
  );
}
