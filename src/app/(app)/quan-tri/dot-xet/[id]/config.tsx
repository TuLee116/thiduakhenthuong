"use client";
import { uiConfirm, uiPrompt, uiAlert } from "@/components/dialog";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DateInput } from "@/components/date-input";
import { api, ApiError, ErrorBox } from "@/components/client";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";
import { Help } from "@/components/page-intro";

type Opt = { id: string; label: string };
type Person = { id: string; name: string; login: string };
type Period = {
  id: string; code: string; name: string; status: keyof typeof PERIOD_STATUS; version: number; isDemo: boolean;
  startDate: string; endDate: string; submitDeadline: string;
  paused?: boolean; pausedAt?: string | null; pausedReason?: string | null;
};
type Issue = { severity: "error" | "warning"; message: string; ref?: string };
type Check = { ok: boolean; issues: Issue[] };
export type Content = { bch: string | null; site: string | null; essayInd: string | null; essayUnit: string | null; block: string | null; plans: Record<string, number> };
type BlockTpl = Opt & { plans: { blockCode: string; name: string; label: string; example: number | null }[] };
type Props = {
  period: Period;
  counts: Record<string, number>;
  content: Content;
  templates: { bch: (Opt & { unmapped: number })[]; site: Opt[]; essayInd: Opt[]; essayUnit: Opt[]; block: BlockTpl[] };
  holders: { level2: Person[]; level3: Person[] };
  sheets: { site: number; bch: number; essay: number; block: number };
};

const d10 = (s: string) => s.slice(0, 10);
const STEPS = [
  { key: "info", title: "Thông tin đợt", hint: "Tên & thời gian" },
  { key: "content", title: "Nội dung đánh giá", hint: "Mẫu phiếu dùng trong đợt" },
  { key: "check", title: "Kiểm tra & mở đợt", hint: "Rà lỗi rồi mở" },
] as const;
type StepKey = (typeof STEPS)[number]["key"];
type State = "ok" | "todo" | "error";

/** Cấu hình đợt xét theo quy trình đại diện đơn vị – 3 cấp: Thông tin → Nội dung → Kiểm tra & mở */
export default function PeriodConfig(props: Props) {
  const router = useRouter();
  const p = props.period;
  const draft = p.status === "DRAFT";
  const live = p.status === "OPEN" || p.status === "CLOSED";
  /** Bước 2 sửa được: đang cấu hình, hoặc đã mở nhưng đang tạm dừng (áp dụng cho phiếu chưa chốt) */
  const editC = draft || (live && p.paused);
  const [step, setStep] = useState<StepKey>(draft ? "info" : "check");
  const g0 = { code: p.code, name: p.name, startDate: d10(p.startDate), endDate: d10(p.endDate), submitDeadline: d10(p.submitDeadline), isDemo: p.isDemo };
  const [g, setG] = useState(g0);
  const [c, setC] = useState<Content>(props.content);
  const [savedG, setSavedG] = useState(JSON.stringify(g0));
  const [savedC, setSavedC] = useState(JSON.stringify(props.content));
  const [check, setCheck] = useState<Check | null>(null);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const dirtyG = JSON.stringify(g) !== savedG;
  const dirtyC = JSON.stringify(c) !== savedC;
  const anyDirty = dirtyG || dirtyC;
  useEffect(() => {
    if (!anyDirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [anyDirty]);

  const dateErr = !g.startDate || !g.endDate || !g.submitDeadline ? "Nhập đủ 3 ngày"
    : g.endDate < g.startDate ? "Ngày kết thúc phải sau ngày bắt đầu"
    : g.submitDeadline < g.startDate ? "Hạn nộp phải sau ngày bắt đầu"
    : g.submitDeadline > g.endDate ? "Hạn nộp đang sau ngày kết thúc" : null;
  const hardDate = dateErr && dateErr !== "Hạn nộp đang sau ngày kết thúc" ? dateErr : null;
  const hasContent = !!(c.bch || c.site || c.essayInd || c.essayUnit || c.block);
  const noLevels = !props.holders.level2.length || !props.holders.level3.length;
  const status: Record<StepKey, State> = {
    info: g.code.trim() && g.name.trim() && !dateErr ? "ok" : "todo",
    content: hasContent && !noLevels ? "ok" : "todo",
    check: check ? (check.ok ? "ok" : "error") : "todo",
  };
  const blockers: { step: StepKey; text: string }[] = [
    ...(!g.code.trim() || !g.name.trim() ? [{ step: "info" as const, text: "Bước 1: nhập mã và tên đợt" }] : []),
    ...(hardDate ? [{ step: "info" as const, text: `Bước 1: ${hardDate}` }] : []),
    ...(!hasContent ? [{ step: "content" as const, text: "Bước 2: chọn ít nhất một mẫu (KPI chức danh / KPI cụm / phiếu tự luận)" }] : []),
  ];

  async function saveAll() {
    if (dirtyG && (hardDate || !g.code.trim() || !g.name.trim())) { setErr(new Error(`Chưa lưu được: ${hardDate ?? "nhập mã và tên đợt"}.`)); return false; }
    let reason: string | undefined;
    if (dirtyC && !draft && !await uiConfirm("Đợt đang tạm dừng — áp dụng nội dung mới cho các phiếu CHƯA CHỐT?\n\nSố liệu đã nhập được giữ (tiêu chí trùng mã); phiếu đã chốt giữ nguyên. Bấm ▶ Tiếp tục khi xong.")) return false;
    if (dirtyG && !draft) { const r = await uiPrompt("Đợt đang mở — nhập lý do sửa (ghi nhật ký):"); if (!r?.trim()) return false; reason = r.trim(); }
    setBusy(true); setErr(null); setMsg(null);
    try {
      if (dirtyG) await api(`/api/admin/periods/${p.id}`, { method: "PUT", body: { version: p.version, reason, data: { ...g, submitDeadline: `${g.submitDeadline}T23:59:59+07:00` } } });
      if (dirtyC && editC) {
        const s0 = JSON.parse(savedC) as Content;
        if (c.bch !== s0.bch) await api(`/api/admin/periods/${p.id}/bch-kpi`, { method: "PUT", body: { templateId: c.bch } });
        if (c.site !== s0.site) await api(`/api/admin/periods/${p.id}/site-kpi`, { method: "PUT", body: { templateId: c.site } });
        if (c.essayInd !== s0.essayInd || c.essayUnit !== s0.essayUnit) await api(`/api/admin/periods/${p.id}/essay`, { method: "PUT", body: { individualId: c.essayInd, unitId: c.essayUnit } });
        if (c.block !== s0.block || JSON.stringify(c.plans) !== JSON.stringify(s0.plans)) await api(`/api/admin/periods/${p.id}/block-kpi`, { method: "PUT", body: { templateId: c.block, plans: c.plans } });
      }
      setSavedG(JSON.stringify(g)); setSavedC(JSON.stringify(c));
      setCheck(null);
      setMsg("Đã lưu cấu hình đợt");
      router.refresh();
      return true;
    } catch (e) { setErr(e as ApiError); return false; } finally { setBusy(false); }
  }
  async function runCheck() {
    if (blockers.length) { setCheck(null); return; }
    if (anyDirty && !(await saveAll())) return;
    setBusy(true); setErr(null);
    try { setCheck(await api<Check>(`/api/admin/periods/${p.id}/validate`)); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const action = async (a: "open" | "close" | "pause" | "resume" | "finalize" | "publish", q: string, askReason?: string) => {
    let reason: string | undefined;
    if (askReason) { const r = await uiPrompt(`${q}\n\n${askReason}`); if (r === null) return; if (!r.trim()) { await uiAlert("Cần nhập lý do."); return; } reason = r.trim(); }
    else if (!await uiConfirm(q)) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await api<{ siteKpi?: number; bchKpi?: number; essay?: number; nominationLists?: number }>(`/api/admin/periods/${p.id}/action`, { body: { action: a, reason } });
      setMsg(a === "finalize" && r ? `Đã chốt đợt: ${r.siteKpi ?? 0} phiếu KPI cụm, ${r.bchKpi ?? 0} phiếu KPI chức danh, ${r.essay ?? 0} phiếu tự luận, ${r.nominationLists ?? 0} danh sách đề xuất. Có thể Công bố.` : "Đã thực hiện");
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const unfinished = Object.entries(props.counts).filter(([s]) => s !== "FINALIZED").reduce((a, [, n]) => a + n, 0);
  const total = Object.values(props.counts).reduce((a, b) => a + b, 0);
  const go = (k: StepKey) => { setStep(k); if (k === "check" && draft && !check) void runCheck(); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const idx = STEPS.findIndex((s) => s.key === step);
  const bchTpl = useMemo(() => props.templates.bch.find((t) => t.id === c.bch), [props.templates.bch, c.bch]);
  const blockTpl = useMemo(() => props.templates.block.find((t) => t.id === c.block), [props.templates.block, c.block]);

  return (
    <div className="space-y-4 pb-20">
      <div><Link href="/quan-tri/dot-xet" className="text-sm no-underline">← Danh sách đợt</Link></div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="!mb-0">{p.name}</h1>
        <span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span>
        {p.isDemo && <span className="badge bg-amber-100 text-amber-800">MINH HỌA</span>}
      </div>
      {!draft && <p className="muted text-sm">Đợt đã mở: chỉ sửa được tên, ngày kết thúc, hạn nộp (cần nhập lý do). Mẫu phiếu đã chụp vào từng phiếu nên không đổi được.</p>}
      {total > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{total} phiếu:</span>
          {Object.entries(props.counts).map(([s, n]) => <span key={s} className={`badge ${EVAL_STATUS[s as keyof typeof EVAL_STATUS].cls}`}>{EVAL_STATUS[s as keyof typeof EVAL_STATUS].label}: {n}</span>)}
          <Link href={`/bao-cao?periodId=${p.id}`}>Xem báo cáo →</Link>
        </div>
      )}
      {live && (
        <section className={`card space-y-2 ${p.paused ? "border-amber-400" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="!mb-0">Vận hành đợt</h2>
            {p.paused && <span className="badge bg-amber-100 text-amber-800">⏸ Đang tạm dừng</span>}
          </div>
          {p.paused && <div className="warn text-sm">Tạm dừng từ {p.pausedAt ? new Date(p.pausedAt).toLocaleString("vi-VN") : ""}{p.pausedReason ? ` — ${p.pausedReason}` : ""}. Mọi người chỉ xem được, không lưu/gửi/duyệt/chốt.</div>}
          <div className="flex flex-wrap gap-2">
            {p.status === "OPEN" && <button type="button" className="btn" disabled={busy} onClick={() => action("close", "Đóng đề xuất?\n\nĐại diện không đề xuất thêm người được nữa; các cấp vẫn chấm, duyệt, chốt tiếp.")}>⏹ Đóng đề xuất</button>}
            {!p.paused && <button type="button" className="btn" disabled={busy} onClick={() => action("pause", "Tạm dừng đợt? Mọi thao tác chấm, duyệt, chốt, bình chọn bị chặn cho tới khi bấm Tiếp tục.", "Lý do tạm dừng (ghi nhật ký):")}>⏸ Tạm dừng</button>}
            {p.paused && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => action("resume", "Tiếp tục đợt? Mọi người thao tác lại bình thường.")}>▶ Tiếp tục</button>}
            <button type="button" className="btn border-red-200 text-red-700 hover:bg-red-50" disabled={busy}
              onClick={() => action("finalize", `CHỐT ĐỢT — quản trị chốt thay ${unfinished} phiếu chưa chốt?\n\n• Phiếu chốt theo số liệu của cấp gần nhất.\n• Đợt chuyển sang Đã đóng. Không hoàn tác được.`, "Lý do chốt đợt (bắt buộc, ghi nhật ký):")}>🔒 Chốt đợt{unfinished ? ` (${unfinished} chưa chốt)` : ""}</button>
            {p.status === "CLOSED" && <button type="button" className="btn btn-primary" disabled={busy || unfinished > 0} title={unfinished ? "Còn phiếu chưa chốt — dùng Chốt đợt hoặc chờ Lãnh đạo chốt" : undefined} onClick={() => action("publish", "Công bố kết quả?")}>📣 Công bố kết quả</button>}
          </div>
          <Help label="Các nút trạng thái" items={[<><b>Đóng đề xuất:</b> các cấp vẫn chấm / duyệt / chốt.</>, <><b>Tạm dừng:</b> chặn mọi thao tác.</>, <><b>Chốt đợt:</b> quản trị chốt thay phần còn lại.</>, <><b>Công bố:</b> khi mọi phiếu đã chốt.</>]} />
        </section>
      )}

      <nav className="cfg-steps" aria-label="Các bước cấu hình">
        {STEPS.map((s, i) => (
          <button key={s.key} type="button" onClick={() => go(s.key)} aria-current={step === s.key ? "step" : undefined}
            className={`cfg-step cfg-step--${status[s.key]} ${step === s.key ? "cfg-step--on" : ""}`}>
            <span className="cfg-step-num" aria-hidden>{status[s.key] === "ok" ? "✓" : status[s.key] === "error" ? "!" : i + 1}</span>
            <span className="min-w-0 text-left"><span className="block truncate font-semibold">{s.title}</span><span className="block truncate text-xs opacity-70">{s.hint}</span></span>
          </button>
        ))}
      </nav>

      <ErrorBox error={err} />
      {msg && !err && <div className="ok">{msg}</div>}

      {step === "info" && (
        <section className="card space-y-4">
          <StepHead n={1} title="Thông tin đợt" desc="Đặt tên và thời gian. Đại diện đề xuất & chấm đến hết ngày Hạn nộp; BKS, Lãnh đạo duyệt, chốt đến hết ngày Kết thúc." />
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Mã đợt" hint="Viết liền, không dấu"><input className="input" disabled={!draft} value={g.code} onChange={(e) => setG({ ...g, code: e.target.value.toUpperCase() })} /></Field>
            <div className="sm:col-span-3"><Field label="Tên đợt" hint="VD: Đợt xét thi đua năm 2026"><input className="input" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} /></Field></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="① Bắt đầu"><DateInput disabled={!draft} value={g.startDate} onChange={(v) => setG({ ...g, startDate: v })} /></Field>
            <Field label="② Hạn đề xuất & chấm cấp 1 (quá hạn chỉ cảnh báo)"><DateInput value={g.submitDeadline} onChange={(v) => setG({ ...g, submitDeadline: v })} /></Field>
            <Field label="③ Kết thúc (hết hạn duyệt/chốt)"><DateInput value={g.endDate} onChange={(v) => setG({ ...g, endDate: v })} /></Field>
          </div>
          <p className={`text-sm ${dateErr ? "text-amber-700" : "text-emerald-700"}`}>{dateErr ?? "Thứ tự hợp lệ: Bắt đầu → Hạn nộp → Kết thúc."}</p>
        </section>
      )}

      {step === "content" && (
        <section className="card space-y-5">
          <StepHead n={2} title="Nội dung đánh giá" desc="Chọn mẫu phiếu dùng trong đợt. Mẫu được chụp vào từng phiếu khi tạo nên sửa mẫu sau này không ảnh hưởng đợt đã mở." />
          {live && !p.paused && <div className="warn text-sm">Đợt đang chạy — muốn đổi mẫu / kế hoạch năm, bấm <b>⏸ Tạm dừng</b> ở trên rồi sửa và Lưu.</div>}
          {live && p.paused && <div className="ok text-sm">Đợt đang tạm dừng — sửa được nội dung. Khi Lưu, phiếu <b>chưa chốt</b> chuyển sang mẫu / kế hoạch mới (giữ số liệu đã nhập); phiếu đã chốt giữ nguyên. Xong bấm <b>▶ Tiếp tục</b>.</div>}
          <div className="space-y-2 rounded-xl border border-[var(--shell-line)] p-3">
            <h3 className="!mb-0">Quy trình 3 cấp</h3>
            <Help label="Quy trình 3 cấp" items={[<><b>Cấp 1</b> – đại diện cụm / Khối-Ban (chọn ở <Link href="/quan-tri/to-chuc">Tổ chức</Link>): đề xuất và chấm trong đơn vị mình.</>, <><b>Cấp 2</b> – Ban Kiểm soát: giữ nguyên / điều chỉnh, mọi khu vực.</>, <><b>Cấp 3</b> – Ban Lãnh đạo: xác nhận và chốt. Cấp 2, Cấp 3 theo <b>vai trò</b> tài khoản.</>]} />
            <div className="grid gap-3 sm:grid-cols-2">
              {([["Cấp 2 – Ban Kiểm soát", props.holders.level2], ["Cấp 3 – Ban Lãnh đạo", props.holders.level3]] as const).map(([t, list]) => (
                <div key={t}>
                  <span className="label">{t}</span>
                  {list.length ? <div className="flex flex-wrap gap-1">{list.map((u) => <span key={u.id} className="badge bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100">{u.name}{u.login ? ` · ${u.login}` : ""}</span>)}</div>
                    : <div className="warn !py-1 text-xs">Chưa có ai — gán ở <Link href="/quan-tri/tai-khoan">Tài khoản → Vai trò</Link></div>}
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-[var(--shell-line)] p-3">
              <h3 className="!mb-0">Công trình</h3>
              <Pick label="KPI tập thể cụm công trình" hint="Mỗi cụm có đại diện → 1 phiếu, tạo khi mở đợt." none="— Không chấm KPI cụm —" opts={props.templates.site} value={c.site} disabled={!editC} onChange={(v) => setC({ ...c, site: v })} />
              {!draft && props.sheets.site > 0 && <p className="text-xs text-slate-500">Đã tạo {props.sheets.site} phiếu KPI cụm.</p>}
              <Pick label="KPI cá nhân theo chức danh (33 bộ)" hint="Đại diện cụm đề xuất người và chấm theo bộ KPI của chức danh người đó." none="— Không dùng —" opts={props.templates.bch} value={c.bch} disabled={!editC} onChange={(v) => setC({ ...c, bch: v })} />
              {bchTpl && bchTpl.unmapped > 0 && <div className="warn !py-1 text-xs">{bchTpl.unmapped} chức danh chưa gắn chức vụ — <Link href={`/quan-tri/tieu-chi/kpi-bch/${bchTpl.id}`}>gắn ở Hệ quy chiếu →</Link></div>}
              {!draft && props.sheets.bch > 0 && <p className="text-xs text-slate-500">Đã có {props.sheets.bch} phiếu KPI chức danh.</p>}
            </div>
            <div className="space-y-2 rounded-xl border border-[var(--shell-line)] p-3">
              <h3 className="!mb-0">Văn phòng</h3>
              <Pick label="KPI tập thể Khối / Phòng / Ban" hint="Mỗi Khối có trong mẫu (khớp theo mã Khối) và có đại diện → 1 phiếu, tạo khi mở đợt: Khối tự đánh giá → BKS → Ban lãnh đạo." none="— Không chấm KPI Khối —" opts={props.templates.block} value={c.block} disabled={!editC} onChange={(v) => setC({ ...c, block: v })} />
              {blockTpl && blockTpl.plans.length > 0 && (
                <div className="space-y-1 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/40">
                  <span className="label">Kế hoạch năm (Tiêu chí 1 theo kế hoạch, tỷ đồng)</span>
                  {blockTpl.plans.map((x) => (
                    <label key={x.blockCode} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1">{x.name} — {x.label}</span>
                      <input className="input !w-32 text-right" inputMode="decimal" disabled={!editC} placeholder={x.example ? `vd ${x.example}` : ""} value={c.plans[x.blockCode] ?? ""}
                        onChange={(e) => { const n = Number(e.target.value.replace(",", ".")); const plans = { ...c.plans }; if (e.target.value.trim() && Number.isFinite(n) && n > 0) plans[x.blockCode] = n; else delete plans[x.blockCode]; setC({ ...c, plans }); }} />
                    </label>
                  ))}
                  <p className="text-xs text-slate-500">Chưa nhập: Tiêu chí 1 của Khối đó 0 điểm. Dưới 70% kế hoạch: 0 điểm; từ 100%: đủ điểm; ở giữa tăng đều.</p>
                </div>
              )}
              {!draft && props.sheets.block > 0 && <p className="text-xs text-slate-500">Đã tạo {props.sheets.block} phiếu KPI Khối.</p>}
              <Pick label="Phiếu tự luận tập thể phòng ban" hint="Đại diện Khối/Ban lập cho từng phòng ban." none="— Không dùng —" opts={props.templates.essayUnit} value={c.essayUnit} disabled={!editC} onChange={(v) => setC({ ...c, essayUnit: v })} />
              <Pick label="Phiếu tự luận cá nhân văn phòng" hint="Đại diện Khối/Ban đề xuất người và điền phiếu." none="— Không dùng —" opts={props.templates.essayInd} value={c.essayInd} disabled={!editC} onChange={(v) => setC({ ...c, essayInd: v })} />
              {!draft && props.sheets.essay > 0 && <p className="text-xs text-slate-500">Đã có {props.sheets.essay} phiếu tự luận.</p>}
              <p className="text-xs text-slate-500">Tạo / sửa mẫu ở <Link href="/quan-tri/tieu-chi">Hệ quy chiếu</Link>.</p>
            </div>
          </div>
        </section>
      )}

      {step === "check" && (
        <section className="card space-y-4">
          <StepHead n={3} title="Kiểm tra & mở đợt" desc="Hệ thống rà: mẫu phiếu hợp lệ, có người giữ vai trò Cấp 2 / Cấp 3, đơn vị đã có đại diện." />
          <div className="flex flex-wrap gap-2">
            {draft && <button type="button" className="btn" disabled={busy} onClick={runCheck}>{busy ? "Đang kiểm tra…" : "Kiểm tra lại"}</button>}
            {draft && (
              <button type="button" className="btn btn-primary" disabled={busy || !check?.ok || anyDirty} title={!check?.ok ? "Cần kiểm tra không còn lỗi trước khi mở" : undefined}
                onClick={() => action("open", "Mở đợt?\n\nHệ thống tạo phiếu KPI cụm cho các cụm có đại diện. Đại diện bắt đầu đề xuất & chấm cá nhân.")}>Mở đợt</button>
            )}
          </div>
          {draft && blockers.length > 0 && (
            <div className="space-y-1.5">
              <div className="err">Còn {blockers.length} việc cần hoàn thành trước khi kiểm tra:</div>
              <ul className="space-y-1 text-sm">
                {blockers.map((b, i) => <li key={i}><button type="button" className="text-left underline decoration-dotted underline-offset-2" onClick={() => go(b.step)}>{b.text} →</button></li>)}
              </ul>
            </div>
          )}
          {draft && !blockers.length && check && <CheckResult check={check} />}
          {!draft && <p className="muted text-sm">Đợt {PERIOD_STATUS[p.status].label.toLowerCase()}.</p>}
        </section>
      )}

      <div className="shell-actionbar sticky bottom-3 z-20 flex flex-wrap items-center gap-2">
        <button type="button" className="btn" disabled={idx === 0} onClick={() => go(STEPS[idx - 1].key)}>← Bước trước</button>
        <span className={`text-sm ${anyDirty ? "font-semibold text-amber-700" : "text-slate-500"}`}>{anyDirty ? "● Có thay đổi chưa lưu" : "Đã lưu"}</span>
        <span className="ml-auto flex gap-2">
          {anyDirty && <button type="button" className="btn btn-primary" disabled={busy} onClick={saveAll}>{busy ? "Đang lưu…" : "Lưu"}</button>}
          {idx < STEPS.length - 1 && <button type="button" className="btn" onClick={() => go(STEPS[idx + 1].key)}>Bước tiếp →</button>}
        </span>
      </div>
    </div>
  );
}

function StepHead({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <div>
      <h2 className="!mb-1">Bước {n} · {title}</h2>
      <p className="text-sm text-slate-500">{desc}</p>
    </div>
  );
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block"><span className="label">{label}{hint && <span className="ml-1 font-normal text-slate-400">· {hint}</span>}</span>{children}</label>;
}
function Pick({ label, hint, none, opts, value, disabled, onChange }: { label: string; hint: string; none: string; opts: Opt[]; value: string | null; disabled: boolean; onChange: (v: string | null) => void }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select className="input" disabled={disabled} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{none}</option>
        {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>
    </label>
  );
}
function CheckResult({ check }: { check: Check }) {
  const errors = check.issues.filter((x) => x.severity === "error").length;
  const warns = check.issues.length - errors;
  return (
    <div className="space-y-2">
      <div className={check.ok ? "ok" : "err"}>{errors} lỗi · {warns} cảnh báo — {check.ok ? "có thể mở đợt" : "cần xử lý lỗi trước khi mở"}</div>
      {check.issues.map((x, i) => (
        <details key={i} className="rounded-lg border border-[var(--shell-line)] px-3 py-2 text-sm">
          <summary className={`cursor-pointer ${x.severity === "error" ? "text-red-700" : "text-amber-700"}`}>{x.severity === "error" ? "✖" : "⚠"} {x.message}</summary>
          {x.ref && <div className="mt-1 max-h-48 overflow-auto text-xs text-slate-600">{x.ref}</div>}
        </details>
      ))}
    </div>
  );
}
