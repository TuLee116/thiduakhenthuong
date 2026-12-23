"use client";
import { uiConfirm } from "@/components/dialog";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError, ErrorBox } from "@/components/client";
import { PasswordInput } from "@/components/password-input";
import { Help } from "@/components/page-intro";

type Status = {
  state: "idle" | "running" | "done" | "error" | "cleaning"; step: string; pct: number; startedAt?: string; finishedAt?: string; error?: string;
  periodId?: string; summary?: Record<string, number | string>; accounts?: { role: string; loginId: string; fullName: string }[]; stale: boolean; live?: boolean;
};

/** Sơ đồ liên kết dữ liệu: từ danh mục → đợt xét → hồ sơ/phiếu → kết quả → báo cáo */
const FLOW: { t: string; items: string[] }[] = [
  { t: "1. Danh mục tổ chức", items: ["Khối/Ban → Phòng ban", "Văn phòng / Khu vực → Cụm công trình", "Chức vụ (cấp & vai trò mặc định)", "Cấp bậc"] },
  { t: "2. CBNV (tài khoản)", items: ["Email = khóa định danh", "Phòng ban + Nơi làm việc", "Chức vụ + Cấp bậc", "Vai trò: duyệt, chốt, BĐH, HĐQT…"] },
  { t: "3. Đợt xét", items: ["Đối tượng (lọc theo chức vụ/phòng/nơi)", "Bộ tiêu chí theo chức vụ", "Tuyến duyệt theo nơi làm việc + phòng", "Phân công phiếu phòng ban, KPI cụm, bình chọn"] },
  { t: "4. Mở đợt → tạo hồ sơ", items: ["Hồ sơ cá nhân: ẢNH CHỤP thông tin CBNV lúc mở đợt", "Các bước duyệt/chốt theo tuyến", "Phiếu phòng ban, phiếu KPI cụm"] },
  { t: "5. Chấm & duyệt", items: ["Tự chấm → gửi", "Duyệt cấp 1..n (trả bổ sung nếu cần)", "Chốt → điểm cuối, xếp loại, danh hiệu", "Điểm phòng ban = tập thể + 30% bình quân cá nhân"] },
  { t: "6. Kết quả", items: ["Đóng đợt → Công bố (mọi hồ sơ & KPI cụm đã chốt)", "Tổng quan, Báo cáo, Màn hình tổng", "Xuất Excel kết quả, KPI cụm, đôn đốc"] },
];

export default function SimulationPanel({ initial, domain }: { initial: Status; domain: string }) {
  const [st, setSt] = useState<Status>(initial);
  const [total, setTotal] = useState(1000);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [liveMode, setLiveMode] = useState(true);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const live = (st.state === "running" || st.state === "cleaning") && !st.stale;

  useEffect(() => {
    if (!live) return;
    const t = setInterval(async () => { try { setSt(await api<Status>("/api/admin/simulation")); } catch { /* thử lại lần sau */ } }, 2000);
    return () => clearInterval(t);
  }, [live]);

  async function run() {
    if (pw !== pw2) { setErr(new ApiError("Hai lần nhập mật khẩu không khớp", "VALIDATION")); return; }
    if (!await uiConfirm(`Tạo ${total} tài khoản mô phỏng và ${liveMode ? "1 đợt xét ĐANG CHẠY DỞ để tự đăng nhập thao tác" : "chạy trọn 1 đợt xét đến công bố"}?`)) return;
    setBusy(true); setErr(null);
    try { setSt(await api<Status>("/api/admin/simulation", { body: { action: "run", total, password: pw, live: liveMode } })); setPw(""); setPw2(""); }
    catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function clean() {
    if (!await uiConfirm("Xóa TOÀN BỘ dữ liệu mô phỏng (tài khoản mp.*, đợt [MÔ PHỎNG], khối/phòng/cụm [MP])? Dữ liệu thật không bị ảnh hưởng.")) return;
    setBusy(true); setErr(null);
    try { const r = await api<{ status: Status }>("/api/admin/simulation", { body: { action: "clean" } }); setSt(r.status); }
    catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  const links = st.periodId ? [
    ["/tong-quan", "Tổng quan"], [`/bao-cao?periodId=${st.periodId}`, "Kết quả đánh giá"], [`/kpi-bch/tong-hop?periodId=${st.periodId}`, "KPI chức danh – tổng hợp"],
    [`/kpi-cum/tong-hop?periodId=${st.periodId}`, "KPI cụm – tổng hợp"], [`/quan-tri/dot-xet/${st.periodId}`, "Cấu hình đợt"], ["/quan-tri/tai-khoan?demo=1", "Tài khoản mô phỏng"],
  ] : [];

  return (
    <div className="space-y-4">
      <ErrorBox error={err} />
      {(st.state === "idle" || st.state === "error" || st.stale) && st.state !== "done" && (
        <section className="card space-y-3">
          <h2>Chạy mô phỏng</h2>
          {st.state === "error" && <div className="err">Lần chạy trước lỗi: {st.error}. Bấm “Xóa dữ liệu mô phỏng” rồi chạy lại.</div>}
          {st.stale && <div className="warn">Lần chạy trước bị gián đoạn (máy chủ khởi động lại?). Bấm “Xóa dữ liệu mô phỏng” rồi chạy lại.</div>}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm"><span className="label">Số CBNV mô phỏng</span>
              <input className="input" type="number" min={60} max={1500} step={10} value={total} onChange={(e) => setTotal(Number(e.target.value))} />
            </label>
            <label className="text-sm"><span className="label">Mật khẩu chung cho tài khoản mô phỏng</span><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
            <label className="text-sm"><span className="label">Nhập lại mật khẩu</span><PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {([[true, "Đợt đang chạy dở (để tự thử từng vai trò)", "Phiếu dừng ở mọi bước: mới đề xuất, đang chấm, chờ BKS, bị trả lại, chờ Lãnh đạo, đã chốt (KPI cụm, KPI chức danh, phiếu tự luận); bình chọn còn người chưa gửi. Đợt vẫn mở — đăng nhập tài khoản mp.* (đại diện, BKS, Lãnh đạo, HĐQT) để tự thao tác."],
               [false, "Chạy trọn đến công bố", "Mọi bước tự động đến khi công bố — để xem kết quả, báo cáo, xếp hạng cuối cùng."]] as const).map(([v, t, d]) => (
              <label key={String(v)} className={`role-opt cursor-pointer ${liveMode === v ? "role-opt--on" : ""}`}>
                <span className="flex items-start gap-2"><input type="radio" className="mt-1" checked={liveMode === v} onChange={() => setLiveMode(v)} />
                  <span><span className="block text-sm font-semibold">{t}</span><span className="block text-xs text-slate-500">{d}</span></span></span>
              </label>
            ))}
          </div>
          <Help items={[<>Mật khẩu tối thiểu 8 ký tự: chữ thường, chữ hoa, số, ký tự đặc biệt.</>, <>Đăng nhập tài khoản mô phỏng bằng ID dạng <code>mp.bks01</code> (email <code>mp.bks01@{domain}</code>); CBNV mô phỏng chỉ là danh sách, không đăng nhập.</>, <>~1.000 người chạy khoảng vài phút — có thể rời trang và quay lại xem.</>]} />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={busy || !pw} onClick={run}>{busy ? "Đang bắt đầu…" : "▶ Tạo & chạy mô phỏng"}</button>
            <button className="btn" disabled={busy} onClick={clean}>Xóa dữ liệu mô phỏng</button>
          </div>
        </section>
      )}

      {live && (
        <section className="card space-y-2">
          <h2>{st.state === "cleaning" ? "Đang xóa dữ liệu mô phỏng" : "Đang chạy mô phỏng"}</h2>
          <div className="text-sm">{st.step}</div>
          <div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${st.pct}%`, background: "var(--grad-btn)" }} /></div>
          <div className="muted text-xs">{st.pct}% · bắt đầu {st.startedAt ? new Date(st.startedAt).toLocaleTimeString("vi-VN") : ""} — tự cập nhật mỗi 2 giây</div>
        </section>
      )}

      {st.state === "done" && (
        <>
          <section className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="!mb-0">Kết quả mô phỏng</h2>
              <button className="btn btn-sm" disabled={busy} onClick={clean}>Xóa dữ liệu mô phỏng</button>
            </div>
            <div className="ok">Hoàn tất lúc {st.finishedAt ? new Date(st.finishedAt).toLocaleString("vi-VN") : ""}. {st.live ? <>Đợt <b>[MÔ PHỎNG]</b> đang <b>mở</b>, còn việc chờ ở mọi vai trò — đăng nhập các tài khoản bên dưới để tự thao tác.</> : <>Đợt <b>[MÔ PHỎNG]</b> đã được công bố.</>}</div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(st.summary ?? {}).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-slate-200 px-3 py-2"><div className="text-xs text-slate-500">{k}</div><div className="text-lg font-bold tabular-nums">{typeof v === "number" ? v.toLocaleString("vi-VN") : v}</div></div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">{links.map(([h, l]) => <Link key={h} href={h} className="btn btn-sm no-underline">{l} →</Link>)}</div>
          </section>
          <section className="card space-y-2">
            <h2>Tài khoản để xem từng vai trò</h2>
            <p className="muted text-xs">Đăng nhập (cửa sổ ẩn danh) bằng ID dưới đây và mật khẩu chung đã đặt. Tài khoản mô phỏng chỉ thấy đợt mô phỏng.</p>
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Vai trò</th><th>ID đăng nhập</th><th>Họ tên</th></tr></thead>
              <tbody>{(st.accounts ?? []).map((x) => <tr key={x.loginId}><td>{x.role}</td><td className="font-mono">{x.loginId}</td><td>{x.fullName}</td></tr>)}</tbody>
            </table></div>
          </section>
        </>
      )}

      <section className="card space-y-3">
        <h2>Sơ đồ liên kết dữ liệu</h2>
        <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
          {FLOW.map((b, i) => (
            <div key={b.t} className="relative rounded-xl border border-slate-200 p-3">
              <div className="mb-1 text-sm font-semibold" style={{ color: "var(--c-teal, #0fa3a3)" }}>{b.t}</div>
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-600">{b.items.map((x) => <li key={x}>{x}</li>)}</ul>
              {i < FLOW.length - 1 && <span className="absolute -right-2 top-1/2 hidden -translate-y-1/2 text-slate-400 xl:block" aria-hidden>›</span>}
            </div>
          ))}
        </div>
        <p className="muted text-xs">Hồ sơ lưu <b>ảnh chụp</b> thông tin CBNV lúc mở đợt: đổi phòng/chức vụ sau đó không làm sai kết quả đợt đã mở. Mọi thao tác ghi Nhật ký (ai, lúc nào, trước/sau, lý do).</p>
      </section>
    </div>
  );
}
