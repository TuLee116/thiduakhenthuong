"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { WelcomeView, type WelcomeLogo } from "@/components/welcome-view";
import type { UiSettings } from "@/server/services/ui-settings";

type Sec = keyof UiSettings;

function Field({ label, value, onChange, max, area, hint }: { label: string; value: string; onChange: (v: string) => void; max: number; area?: boolean; hint?: string }) {
  return (
    <label className="block">
      <span className="label flex justify-between"><span>{label}</span><span className="font-normal text-slate-400">{value.length}/{max}</span></span>
      {area
        ? <textarea className="input min-h-16" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input className="input" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />}
      {hint && <span className="mt-0.5 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5">
        {options.map(([v, l]) => (
          <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
            className={`rounded-md px-3 py-1 text-sm font-semibold transition ${value === v ? "bg-white text-navy-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}
    </label>
  );
}

export default function UiEditor({ initial, defaults, logos, loginLogo }: { initial: UiSettings; defaults: UiSettings; logos: WelcomeLogo[]; loginLogo: string | null }) {
  const router = useRouter();
  const [ui, setUi] = useState<UiSettings>(initial);
  const [saved, setSaved] = useState<UiSettings>(initial);
  const [tab, setTab] = useState<"welcome" | "login">("welcome");
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(ui) !== JSON.stringify(saved);
  const set = <S extends Sec>(sec: S, patch: Partial<UiSettings[S]>) => setUi((u) => ({ ...u, [sec]: { ...u[sec], ...patch } }));

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    try { const r = await api<UiSettings>("/api/admin/ui-settings", { method: "PUT", body: ui }); setUi(r); setSaved(r); setMsg("Đã lưu — giao diện đã cập nhật cho mọi người."); router.refresh(); }
    catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function reset() {
    if (!window.confirm("Khôi phục toàn bộ nội dung và bố cục về mặc định?")) return;
    setBusy(true); setErr(null); setMsg(null);
    try { await api("/api/admin/ui-settings", { method: "DELETE" }); setUi(defaults); setSaved(defaults); setMsg("Đã khôi phục mặc định."); router.refresh(); }
    catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  const w = ui.welcome, lg = ui.login, cr = ui.credit, L = ui.layout, hm = ui.home;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      {/* Form */}
      <div className="space-y-4">
        <section className="card space-y-3">
          <h2>Bố cục trang Welcome</h2>
          <Choice label="Hai thẻ chọn" value={L.choices} options={[["row", "Nằm ngang"], ["column", "Xếp dọc"]]} onChange={(v) => set("layout", { choices: v })} />
          <Choice label="Thứ tự thẻ" value={L.order} options={[["office-first", "Văn phòng trước"], ["site-first", "Công trình trước"]]} onChange={(v) => set("layout", { order: v })} />
          <Choice label="Căn lề nội dung" value={L.align} options={[["center", "Giữa"], ["left", "Trái"]]} onChange={(v) => set("layout", { align: v })} />
          <Choice label="Cỡ tiêu đề" value={L.headingSize} options={[["sm", "Nhỏ"], ["md", "Vừa"], ["lg", "Lớn"]]} onChange={(v) => set("layout", { headingSize: v })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Tiêu đề in hoa" checked={L.headingUppercase} onChange={(v) => set("layout", { headingUppercase: v })} />
            <Toggle label="Tấm kính mờ sau nội dung" checked={L.glassPanel} onChange={(v) => set("layout", { glassPanel: v })} />
            <Toggle label="Hiện logo TMN" checked={L.showLogoTmn} onChange={(v) => set("layout", { showLogoTmn: v })} />
            <Toggle label="Hiện logo 15 năm" checked={L.showLogo15} onChange={(v) => set("layout", { showLogo15: v })} />
          </div>
        </section>

        <section className="card space-y-3">
          <h2>Nội dung trang Welcome</h2>
          <Field label="Tên công ty (đầu trang)" value={w.brand} max={150} onChange={(v) => set("welcome", { brand: v })} />
          <Field label="Tiêu đề lớn" value={w.heading} max={120} onChange={(v) => set("welcome", { heading: v })} />
          <Field label="Câu hướng dẫn" value={w.intro} max={300} area onChange={(v) => set("welcome", { intro: v })} hint="Để trống = ẩn" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nhãn thẻ Văn phòng" value={w.office} max={60} onChange={(v) => set("welcome", { office: v })} />
            <Field label="Mô tả thẻ Văn phòng" value={w.officeDesc} max={160} onChange={(v) => set("welcome", { officeDesc: v })} />
            <Field label="Nhãn thẻ Công trình" value={w.site} max={60} onChange={(v) => set("welcome", { site: v })} />
            <Field label="Mô tả thẻ Công trình" value={w.siteDesc} max={160} onChange={(v) => set("welcome", { siteDesc: v })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nút Đăng nhập" value={w.login} max={40} onChange={(v) => set("welcome", { login: v })} />
            <Field label="Tiêu đề tab trình duyệt" value={w.pageTitle} max={120} onChange={(v) => set("welcome", { pageTitle: v })} />
          </div>
        </section>

        <section className="card space-y-3">
          <h2>Trang đăng nhập</h2>
          <Field label="Tiêu đề" value={lg.heading} max={120} onChange={(v) => set("login", { heading: v })} />
          <Field label="Phụ đề" value={lg.subtitle} max={200} onChange={(v) => set("login", { subtitle: v })} hint="Để trống = ẩn" />
          <Field label="Nhãn ô ID" value={lg.idLabel} max={60} onChange={(v) => set("login", { idLabel: v })} />
          <Field label="Dòng hỗ trợ" value={lg.help} max={300} area onChange={(v) => set("login", { help: v })} hint="Để trống = ẩn" />
        </section>

        <section className="card space-y-3">
          <h2>Khối chào trang Tổng quan</h2>
          <Field label="Dòng nhỏ phía trên" value={hm.eyebrow} max={60} onChange={(v) => set("home", { eyebrow: v })} hint="Để trống = ẩn" />
          <Field label="Tiêu đề" value={hm.heading} max={120} onChange={(v) => set("home", { heading: v })} />
          <Field label="Câu khẩu hiệu" value={hm.subtitle} max={200} area onChange={(v) => set("home", { subtitle: v })} hint="Để trống = ẩn" />
        </section>

        <section className="card space-y-3">
          <h2>Dòng ghi nhận</h2>
          <p className="muted">Hiện ở Welcome, trang đăng nhập và cuối mọi trang. Để trống cả hai = ẩn.</p>
          <Field label="Hàng 1" value={cr.line1} max={160} onChange={(v) => set("credit", { line1: v })} />
          <Field label="Hàng 2" value={cr.line2} max={160} onChange={(v) => set("credit", { line2: v })} />
        </section>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm">
          <button className="btn btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>
          <button className="btn" disabled={busy || !dirty} onClick={() => setUi(saved)}>Huỷ thay đổi</button>
          <button className="btn ml-auto" disabled={busy} onClick={reset}>Khôi phục mặc định</button>
          {dirty && <span className="w-full text-xs text-amber-700">Có thay đổi chưa lưu</span>}
          {msg && <span className="w-full text-sm text-emerald-700">{msg}</span>}
          <div className="w-full"><ErrorBox error={err} /></div>
        </div>
      </div>

      {/* Xem trước */}
      <div className="space-y-2 xl:sticky xl:top-20 xl:self-start">
        <div className="flex items-center justify-between">
          <h2>Xem trước</h2>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {([["welcome", "Welcome"], ["login", "Đăng nhập"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k}
                className={`rounded-md px-3 py-1 text-sm font-semibold ${tab === k ? "bg-white text-navy-800 shadow-sm" : "text-slate-500"}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 shadow-sm" aria-label="Xem trước giao diện">
          <div className="ui-preview">
            {tab === "welcome" ? (
              <WelcomeView ui={ui} logos={logos} preview />
            ) : (
              <div className="auth-bg !min-h-[40rem]">
                <div className="auth-card space-y-4">
                  <div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {loginLogo && <img src={loginLogo} alt="" className="mx-auto h-24 w-auto" />}
                    <h1>{lg.heading}</h1>
                    {lg.subtitle && <p className="auth-sub">{lg.subtitle}</p>}
                  </div>
                  <div><span className="label">{lg.idLabel}</span><div className="input" /></div>
                  <div><span className="label">Mật khẩu</span><div className="input" /></div>
                  <div className="btn btn-primary w-full">Đăng nhập</div>
                  {lg.help && <p className="auth-help">{lg.help}</p>}
                </div>
                {(cr.line1 || cr.line2) && <p className="auth-credit">{cr.line1 && <span className="block">{cr.line1}</span>}{cr.line2 && <span className="block">{cr.line2}</span>}</p>}
              </div>
            )}
          </div>
        </div>
        <p className="text-xs text-slate-500">Khung xem trước thu nhỏ; liên kết bị tắt. Trang thật tự co giãn theo màn hình.</p>
      </div>
    </div>
  );
}
