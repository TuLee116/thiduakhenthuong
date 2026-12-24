import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { fmtDateTime } from "@/lib/labels";
import { canHandleLoginRequests, listLoginRequests, RESET_HOURS } from "@/server/services/login-requests";
import { Denied } from "@/components/denied";
import { Decide } from "./decide";

export const dynamic = "force-dynamic";

/** BKS / quản trị: yêu cầu cấp lại đăng nhập (quên mật khẩu) */
export default async function Page() {
  const a = await guard(requireActor());
  if (!canHandleLoginRequests(a)) return <Denied>Chỉ người được cấp quyền quản trị mục Tài khoản xử lý yêu cầu cấp lại đăng nhập.</Denied>;
  const { pending, done } = await listLoginRequests(a);
  const ST: Record<string, [string, string]> = { APPROVED: ["Đã đồng ý", "bg-emerald-100 text-emerald-800"], REJECTED: ["Từ chối", "bg-red-100 text-red-700"] };
  return (
    <div className="space-y-4">
      <section className="crit-card space-y-3">
        <header className="crit-head !mb-0">
          <div className="min-w-0">
            <h1 className="crit-title">Yêu cầu cấp lại đăng nhập</h1>
            <span className="crit-sub">Người dùng quên mật khẩu gửi yêu cầu. Đồng ý → trong {RESET_HOURS} giờ họ đăng nhập lại như lần đầu: chỉ nhập ID, để trống mật khẩu, tự đặt mật khẩu mới (mọi phiên cũ bị thu hồi). Xác minh đúng người trước khi đồng ý.</span>
          </div>
        </header>
        <div className="tbl-wrap"><table className="tbl text-sm" style={{ minWidth: "52rem" }}>
          <thead><tr><th>Thời gian</th><th>Người yêu cầu</th><th>Chức vụ · Phòng ban</th><th>Lời nhắn</th><th /></tr></thead>
          <tbody>
            {pending.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</td>
                <td><div className="font-semibold">{r.name}</div><div className="text-xs text-slate-500">{r.email || "Chưa có email"}</div></td>
                <td className="text-xs">{r.position} · {r.department}</td>
                <td className="text-xs">{r.message || "—"}</td>
                <td className="whitespace-nowrap">{r.admin ? <span className="text-xs text-amber-700">Tài khoản quản trị — dùng “Cấp mã tạm”</span> : null}<Decide id={r.id} name={r.name} admin={r.admin} /></td>
              </tr>
            ))}
            {!pending.length && <tr><td colSpan={5} className="py-3 text-center text-slate-500">Không có yêu cầu đang chờ.</td></tr>}
          </tbody>
        </table></div>
      </section>
      {done.length > 0 && (
        <section className="crit-card space-y-3">
          <h2 className="crit-title">Đã xử lý gần đây</h2>
          <div className="tbl-wrap"><table className="tbl text-sm" style={{ minWidth: "48rem" }}>
            <thead><tr><th>Gửi lúc</th><th>Người yêu cầu</th><th>Kết quả</th><th>Người xử lý</th><th>Lúc</th></tr></thead>
            <tbody>{done.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</td>
                <td>{r.name}<div className="text-xs text-slate-500">{r.email}</div></td>
                <td><span className={`badge ${ST[r.status]?.[1] ?? ""}`}>{ST[r.status]?.[0] ?? r.status}</span></td>
                <td className="text-xs">{r.decidedBy ?? "—"}</td>
                <td className="whitespace-nowrap text-xs">{r.decidedAt ? fmtDateTime(r.decidedAt) : "—"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      )}
    </div>
  );
}
