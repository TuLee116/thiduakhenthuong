import { SubmitButton } from "@/components/submit-button";
import Form from "next/form";
import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { fold } from "@/lib/text";
import { fmtDate, PERIOD_STATUS } from "@/lib/labels";
import { canOpen, POLICY_KEYS } from "@/server/services/access";
import { followUp } from "@/server/services/followup";
import { Denied } from "@/components/denied";

export const dynamic = "force-dynamic";
type Tab = "chua-nop" | "ton-dong" | "kpi" | "bch";
const LIMIT = 300;

export default async function Page({ searchParams }: { searchParams: Promise<{ dot?: string; tab?: string; q?: string }> }) {
  const a = await guard(requireActor());
  if (!(await canOpen(a, POLICY_KEYS.BKS))) return <Denied>Trang Đôn đốc mở cho cấp bậc / chức vụ được phân quyền Màn hình tổng.</Denied>;
  const sp = await searchParams;
  const d = await followUp(a, sp.dot);
  const tab: Tab = sp.tab === "ton-dong" || sp.tab === "kpi" || sp.tab === "bch" ? sp.tab : "chua-nop";
  const q = fold(sp.q);
  const hit = (...xs: (string | null | undefined)[]) => !q || xs.some((x) => fold(x).includes(q));
  const href = (t: Tab) => `?${new URLSearchParams({ ...(d.period ? { dot: d.period.id } : {}), tab: t }).toString()}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/bks" className="text-sm no-underline">← Màn hình tổng</Link>
          <h1 className="!mb-1">Đôn đốc</h1>
          <p className="muted text-sm">Ai chưa nộp hồ sơ, ai đang giữ hồ sơ chờ duyệt/chốt, phiếu KPI cụm / KPI chức danh chưa xong — xuất Excel để nhắc việc.</p>
        </div>
        {d.periods.length > 0 && (
          <Form action="/bks/don-doc" className="flex items-end gap-2">
            <input type="hidden" name="tab" value={tab} />
            <label className="text-sm"><span className="label">Đợt xét</span>
              <select name="dot" className="input" defaultValue={d.period?.id}>{d.periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
            <SubmitButton className="btn">Xem</SubmitButton>
            {d.period && <a className="btn btn-primary no-underline" href={`/api/don-doc/export?dot=${d.period.id}`}>⬇ Xuất Excel</a>}
          </Form>
        )}
      </div>

      {!d.period ? <div className="card text-sm text-slate-500">Chưa có đợt xét nào được mở.</div> : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className={`badge ${PERIOD_STATUS[d.period.status].cls}`}>{PERIOD_STATUS[d.period.status].label}</span>
            <span>Hạn nộp {fmtDate(d.period.submitDeadline)} —</span>
            <b className={d.period.daysLeft < 0 ? "text-red-600" : d.period.daysLeft <= 3 ? "text-amber-700" : ""}>
              {d.period.daysLeft < 0 ? `đã quá hạn ${-d.period.daysLeft} ngày` : d.period.daysLeft === 0 ? "hết hạn hôm nay" : `còn ${d.period.daysLeft} ngày`}
            </b>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Chưa nộp hồ sơ" value={d.totals.notSubmitted} sub={`${d.totals.returned} bị trả bổ sung · ${d.totals.neverLoggedIn} chưa đăng nhập lần nào`} warn={d.totals.notSubmitted > 0 && d.period.daysLeft <= 3} />
            <Tile label="Hồ sơ chờ duyệt/chốt" value={d.totals.pendingSteps} sub={`đang ở ${d.totals.approvers} người`} />
            <Tile label="Người chờ ≥ 7 ngày" value={d.totals.overdue7} sub="cần nhắc trước" warn={d.totals.overdue7 > 0} />
            <Tile label="Phiếu KPI cụm chưa chốt" value={d.totals.kpi} sub="theo bước đang xử lý" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {([["chua-nop", `Chưa nộp (${d.totals.notSubmitted})`], ["ton-dong", `Tồn đọng duyệt/chốt (${d.totals.approvers})`], ["kpi", `KPI cụm (${d.totals.kpi})`], ...(d.totals.bch ? [["bch", `KPI chức danh (${d.totals.bch})`]] : [])] as [Tab, string][]).map(([k, l]) => (
              <Link key={k} href={href(k)} className={`btn btn-sm no-underline ${tab === k ? "btn-primary" : ""}`}>{l}</Link>
            ))}
            <Form action="/bks/don-doc" className="ml-auto flex gap-2">
              <input type="hidden" name="dot" value={d.period.id} /><input type="hidden" name="tab" value={tab} />
              <input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Tìm tên, ID, phòng ban…" />
              <SubmitButton className="btn">Lọc</SubmitButton>
            </Form>
          </div>

          {tab === "chua-nop" && (() => {
            const rows = d.notSubmitted.filter((x) => hit(x.fullName, x.email, x.department, x.block, x.place, x.position));
            return (
              <section className="card space-y-2">
                {rows.length === 0 ? <p className="muted text-sm">{q ? "Không có kết quả phù hợp." : "Mọi CBNV đã nộp hồ sơ. 🎉"}</p> : (
                  <div className="tbl-wrap"><table className="tbl">
                    <thead><tr><th className="w-10">#</th><th>Họ và tên</th><th>Phòng ban</th><th>Nơi làm việc</th><th>Tình trạng</th></tr></thead>
                    <tbody>{rows.slice(0, LIMIT).map((x, i) => (
                      <tr key={x.id}>
                        <td className="tabular-nums">{i + 1}</td>
                        <td><span className="font-medium">{x.fullName}</span><div className="text-xs text-slate-500">{x.email}{x.position && ` · ${x.position}`}</div></td>
                        <td><div>{x.department}</div><div className="text-xs text-slate-500">{x.block}</div></td>
                        <td className="text-sm">{x.place}</td>
                        <td className="text-sm">
                          {x.status === "RETURNED" ? <span className="badge bg-amber-100 text-amber-800">Bị trả bổ sung</span> : <span className="badge bg-slate-100 text-slate-700">Chưa nộp</span>}
                          {x.neverLoggedIn && <div className="mt-0.5 text-xs text-red-600">Chưa đăng nhập lần nào</div>}
                          {x.locked && <div className="mt-0.5 text-xs text-red-600">Tài khoản đang khóa</div>}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
                {rows.length > LIMIT && <p className="muted text-xs">Đang hiện {LIMIT}/{rows.length} người — dùng ô tìm kiếm hoặc Xuất Excel để xem đủ.</p>}
              </section>
            );
          })()}

          {tab === "ton-dong" && (() => {
            const rows = d.backlog.filter((x) => hit(x.fullName, x.email, x.department, x.position));
            return (
              <section className="card space-y-2">
                <p className="muted text-xs">Xếp theo thời gian chờ lâu nhất. &quot;Chờ từ&quot; tính từ lúc cấp trước xử lý xong (cấp duyệt đầu: từ lúc CBNV nộp).</p>
                {rows.length === 0 ? <p className="muted text-sm">{q ? "Không có kết quả phù hợp." : "Không có hồ sơ nào đang chờ duyệt/chốt."}</p> : (
                  <div className="tbl-wrap"><table className="tbl">
                    <thead><tr><th className="w-10">#</th><th>Người duyệt / chốt</th><th>Phòng ban</th><th className="text-right">Chờ duyệt</th><th className="text-right">Chờ chốt</th><th className="text-right">Phiếu phòng ban</th><th className="text-right">Chờ lâu nhất</th></tr></thead>
                    <tbody>{rows.slice(0, LIMIT).map((x, i) => (
                      <tr key={x.approverId}>
                        <td className="tabular-nums">{i + 1}</td>
                        <td><div className="font-medium">{x.fullName}</div><div className="text-xs text-slate-500">{x.email} · {x.position}{x.locked && <span className="text-red-600"> · tài khoản đang khóa — cần đổi người duyệt</span>}</div></td>
                        <td className="text-sm">{x.department}</td>
                        <td className="text-right tabular-nums">{x.review || "—"}</td>
                        <td className="text-right tabular-nums">{x.final || "—"}</td>
                        <td className="text-right tabular-nums">{x.dept || "—"}</td>
                        <td className={`text-right font-semibold tabular-nums ${x.oldestDays >= 7 ? "text-red-600" : x.oldestDays >= 3 ? "text-amber-700" : ""}`}>{x.oldestDays} ngày</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </section>
            );
          })()}

          {tab === "kpi" && (() => {
            const rows = d.kpi.filter((x) => hit(x.code, x.name, x.holder, x.holderEmail, x.location));
            return (
              <section className="card space-y-2">
                {rows.length === 0 ? <p className="muted text-sm">{q ? "Không có kết quả phù hợp." : "Không có phiếu KPI cụm nào đang chờ."}</p> : (
                  <div className="tbl-wrap"><table className="tbl">
                    <thead><tr><th>Cụm công trình</th><th>Đang ở bước</th><th>Người đang giữ</th><th className="text-right">Không thao tác</th></tr></thead>
                    <tbody>{rows.map((x) => (
                      <tr key={x.id}>
                        <td><Link href={`/kpi-cum/${x.id}`} className="font-medium no-underline">{x.code} · {x.name}</Link><div className="text-xs text-slate-500">{x.location}</div></td>
                        <td className="text-sm">{x.step}{x.status === "RETURNED" && <span className="badge ml-1 bg-amber-100 text-amber-800">Bị trả lại</span>}</td>
                        <td><div>{x.holder}</div><div className="text-xs text-slate-500">{x.holderEmail}</div></td>
                        <td className={`text-right tabular-nums ${x.idleDays >= 7 ? "font-semibold text-red-600" : ""}`}>{x.idleDays} ngày</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </section>
            );
          })()}
          {tab === "bch" && (() => {
            const rows = d.bch.filter((x) => hit(x.fullName, x.code, x.title, x.site, x.holder, x.holderEmail));
            return (
              <section className="card space-y-2">
                {rows.length === 0 ? <p className="muted text-sm">{q ? "Không có kết quả phù hợp." : "Không có phiếu KPI chức danh nào đang chờ."}</p> : (
                  <div className="tbl-wrap"><table className="tbl">
                    <thead><tr><th>Người được đánh giá</th><th>Chức danh</th><th>Đang ở bước</th><th>Người đang giữ</th><th className="text-right">Không thao tác</th></tr></thead>
                    <tbody>{rows.map((x) => (
                      <tr key={x.id}>
                        <td><Link href={`/kpi-bch/${x.id}`} className="font-medium no-underline">{x.fullName}</Link><div className="text-xs text-slate-500">{x.code}{x.site && ` · ${x.site}`}</div></td>
                        <td className="text-sm">{x.title}</td>
                        <td className="text-sm">{x.step}{x.status === "RETURNED" && <span className="badge ml-1 bg-amber-100 text-amber-800">Bị trả lại</span>}</td>
                        <td><div>{x.holder}</div><div className="text-xs text-slate-500">{x.holderEmail}</div></td>
                        <td className={`text-right tabular-nums ${x.idleDays >= 7 ? "font-semibold text-red-600" : ""}`}>{x.idleDays} ngày</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </section>
            );
          })()}
        </>
      )}
    </div>
  );
}

function Tile({ label, value, sub, warn }: { label: string; value: number; sub: string; warn?: boolean }) {
  return (
    <div className={`card ${warn ? "border-amber-300" : ""}`}>
      <div className="text-[13px] font-medium text-slate-500">{label}</div>
      <div className={`text-2xl font-bold tabular-nums ${warn ? "text-amber-700" : "text-slate-900"}`}>{value.toLocaleString("vi-VN")}</div>
      <div className="text-xs text-slate-500">{sub}</div>
    </div>
  );
}
