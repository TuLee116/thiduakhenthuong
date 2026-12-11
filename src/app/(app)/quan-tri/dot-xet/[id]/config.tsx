"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { DateInput } from "@/components/date-input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox, UserPicker } from "@/components/client";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";
import BchSetup, { type BchProps } from "./bch-setup";
import FlowSetup, { type FlowProps } from "./flow-setup";

type Opt = { id: string; label: string; group?: string; parent?: string; kind?: string };
type Rule = { name: string; priority: number; employeeId: string | null; departmentId: string | null; locationId: string | null; siteId: string | null; positionId: string | null; reviewerIds: string[]; finalizerId: string };
type Asg = { departmentId: string; evaluatorId: string; finalizerId: string };
type Grade = { label: string; minPercent: number };
type Award = { title: string; kind: "INDIVIDUAL" | "DEPARTMENT"; minPercent: number; classifications?: string[] };
type Audience = { departmentIds?: string[]; locationIds?: string[]; positionIds?: string[] };
type Period = {
  id: string; code: string; name: string; status: keyof typeof PERIOD_STATUS; version: number; isDemo: boolean;
  startDate: string; endDate: string; submitDeadline: string;
  individualVersionIds: string[]; departmentVersionId: string | null; deptFinalizerId: string | null;
  audience: Audience; gradingRules: Grade[]; awardRules: Award[]; deptAggregation: { individualWeight: number };
  routeRules: Rule[]; deptAssignments: Asg[];
  paused?: boolean; pausedAt?: string | null; pausedReason?: string | null;
};
type Issue = { severity: "error" | "warning"; message: string; ref?: string };
type Check = { ok: boolean; employeeCount: number; issues: Issue[] };
type SiteAsg = { siteId: string; preparerId: string; checkerId: string; finalizerId: string };
type SiteKpiProps = { templateId: string | null; assignments: SiteAsg[]; templates: Opt[]; sheetCount: number };
type Props = { period: Period; labels: Record<string, string>; counts: Record<string, number>; versions: Opt[]; depts: Opt[]; locs: Opt[]; sites: Opt[]; positions: Opt[]; siteKpi: SiteKpiProps; bch: BchProps; flow: FlowProps };

const d10 = (s: string) => s.slice(0, 10);
const STEPS = [
  { key: "info", title: "Thông tin đợt", hint: "Tên & thời gian" },
  { key: "aud", title: "Đối tượng", hint: "Ai được đánh giá" },
  { key: "crit", title: "Tiêu chí & xếp loại", hint: "Chấm theo gì, xếp loại ra sao" },
  { key: "route", title: "Tuyến duyệt", hint: "Ai duyệt, ai chốt" },
  { key: "check", title: "Kiểm tra & mở đợt", hint: "Rà lỗi rồi mở" },
] as const;
type StepKey = (typeof STEPS)[number]["key"];
type State = "ok" | "todo" | "error";

const GRADE_PRESET: Grade[] = [
  { label: "Xuất sắc", minPercent: 90 }, { label: "Tốt", minPercent: 80 }, { label: "Khá", minPercent: 65 },
  { label: "Trung bình", minPercent: 50 }, { label: "Chưa đạt", minPercent: 0 },
];
/** Điều kiện "Áp dụng cho" của quy tắc tuyến duyệt — theo thứ tự ưu tiên khớp của hệ thống */
const CONDS = [
  { key: "employeeId", label: "CBNV cụ thể" },
  { key: "siteId", label: "Cụm công trình" },
  { key: "locationId", label: "Văn phòng / Khu vực" },
  { key: "departmentId", label: "Phòng ban" },
  { key: "positionId", label: "Chức danh" },
] as const;
type CondKey = (typeof CONDS)[number]["key"];

export default function PeriodConfig(props: Props) {
  const router = useRouter();
  const p = props.period;
  const draft = p.status === "DRAFT";
  const [step, setStep] = useState<StepKey>(draft ? "info" : "check");
  const [labels, setLabels] = useState(props.labels);
  const [g, setG] = useState({ code: p.code, name: p.name, startDate: d10(p.startDate), endDate: d10(p.endDate), submitDeadline: d10(p.submitDeadline), isDemo: p.isDemo });
  const [aud, setAud] = useState<Audience>(p.audience ?? {});
  const [iv, setIv] = useState<string[]>(p.individualVersionIds);
  const [dv, setDv] = useState<string | null>(p.departmentVersionId);
  const [grading, setGrading] = useState<Grade[]>(p.gradingRules);
  const [awards, setAwards] = useState<Award[]>(p.awardRules);
  const [weightPct, setWeightPct] = useState(Math.round((p.deptAggregation?.individualWeight ?? 0) * 100));
  const [rules, setRules] = useState<Rule[]>(p.routeRules);
  const [asg, setAsg] = useState<Asg[]>(p.deptAssignments);
  const [stpl, setStpl] = useState<string | null>(props.siteKpi.templateId);
  const [sasg, setSasg] = useState<SiteAsg[]>(props.siteKpi.assignments);
  const [audCount, setAudCount] = useState<number | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lab = (id: string | null) => (id ? labels[id] ?? id : null);
  const remember = (id: string | null, l: string | null) => id && l && setLabels((s) => ({ ...s, [id]: l }));

  // ── Thay đổi chưa lưu ──
  const generalNow = JSON.stringify({ g, aud, iv, dv, grading, awards, weightPct });
  const rulesNow = JSON.stringify(rules), asgNow = JSON.stringify(asg), siteNow = JSON.stringify({ stpl, sasg });
  const saved = useRef({ general: generalNow, rules: rulesNow, asg: asgNow, site: siteNow });
  const dirty = { general: generalNow !== saved.current.general, rules: rulesNow !== saved.current.rules, asg: asgNow !== saved.current.asg, site: siteNow !== saved.current.site };
  const [bchDirty, setBchDirty] = useState(false);
  const anyDirty = dirty.general || dirty.rules || dirty.asg || dirty.site || bchDirty;
  useEffect(() => {
    if (!anyDirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [anyDirty]);

  // ── Xem trước số CBNV thuộc đối tượng ──
  const audKey = JSON.stringify(aud);
  useEffect(() => {
    const t = setTimeout(() => {
      api<{ count: number }>(`/api/admin/periods/${p.id}/audience`, { body: JSON.parse(audKey) }).then((r) => setAudCount(r.count)).catch(() => setAudCount(null));
    }, 300);
    return () => clearTimeout(t);
  }, [audKey, p.id]);

  // ── Kiểm tra hợp lệ phía trình duyệt (hiển thị ngay, máy chủ vẫn kiểm tra lại) ──
  const dateErr = !g.startDate || !g.endDate || !g.submitDeadline ? "Nhập đủ 3 ngày"
    : g.endDate < g.startDate ? "Ngày kết thúc phải sau ngày bắt đầu"
    : g.submitDeadline < g.startDate ? "Hạn nộp phải sau ngày bắt đầu"
    : g.submitDeadline > g.endDate ? "Hạn nộp đang sau ngày kết thúc" : null;
  // Quy trình mới: không dùng bộ tiêu chí CBNV / phiếu phòng ban theo bộ tiêu chí (luồng cũ) → không cần đối tượng, tuyến duyệt, ngưỡng xếp loại hồ sơ
  const legacy = iv.length > 0 || !!dv;
  const newContent = !!(props.bch.templateId || stpl || props.flow.essay.individualId || props.flow.essay.unitId);
  const gradeErr = !legacy ? null : grading.length === 0 ? "Chưa có ngưỡng xếp loại"
    : grading.some((x) => !x.label.trim()) ? "Có mức chưa đặt tên"
    : grading.some((x) => x.minPercent < 0 || x.minPercent > 100) ? "Ngưỡng phải từ 0 đến 100%"
    : grading.some((x, i) => i > 0 && x.minPercent >= grading[i - 1].minPercent) ? "Ngưỡng phải giảm dần từ trên xuống"
    : grading[grading.length - 1].minPercent !== 0 ? "Mức cuối nên là 0% để ai cũng có xếp loại" : null;
  const audDepts = props.depts.filter((d) => !aud.departmentIds?.length || aud.departmentIds.includes(d.id));
  const ruleErr = !legacy ? null : rules.length === 0 ? "Chưa có quy tắc nào"
    : rules.some((r) => !r.finalizerId) ? "Có quy tắc chưa chọn người chốt"
    : rules.some((r) => r.reviewerIds.some((x) => !x)) ? "Có cấp duyệt chưa chọn người"
    : rules.some((r) => CONDS.some((c) => r[c.key] === "")) ? "Có điều kiện áp dụng chưa chọn giá trị"
    : dv && audDepts.some((d) => !asg.find((a) => a.departmentId === d.id && a.evaluatorId && a.finalizerId)) ? "Chưa phân công đủ phiếu phòng ban" : null;
  const siteErr = !stpl ? null
    : sasg.length === 0 ? null // tự phân công theo đại diện cụm khi mở đợt
    : sasg.some((a) => !a.preparerId || !a.checkerId || !a.finalizerId) ? "KPI cụm: có cụm chưa phân công đủ người lập / BKS / BLĐ" : null;
  const status: Record<StepKey, State> = {
    info: g.code.trim() && g.name.trim() && !dateErr ? "ok" : "todo",
    aud: !legacy ? "ok" : audCount === 0 ? "error" : audCount ? "ok" : "todo",
    crit: (iv.length || newContent) && !gradeErr ? "ok" : "todo",
    route: ruleErr || siteErr ? "todo" : "ok",
    check: check ? (check.ok ? "ok" : "error") : "todo",
  };

  // Việc còn thiếu theo bước (máy chủ sẽ từ chối nếu lưu khi còn các lỗi chặn này)
  const hardDate = dateErr && dateErr !== "Hạn nộp đang sau ngày kết thúc" ? dateErr : null;
  const hardGrade = gradeErr && gradeErr !== "Mức cuối nên là 0% để ai cũng có xếp loại" && gradeErr !== "Chưa có ngưỡng xếp loại" ? gradeErr : null;
  const hardRule = ruleErr && ruleErr !== "Chưa có quy tắc nào" && ruleErr !== "Chưa phân công đủ phiếu phòng ban" ? ruleErr : null;
  const blockers: { step: StepKey; text: string }[] = [
    ...(!g.code.trim() || !g.name.trim() ? [{ step: "info" as const, text: "Bước 1: nhập mã và tên đợt" }] : []),
    ...(hardDate ? [{ step: "info" as const, text: `Bước 1: ${hardDate}` }] : []),
    ...(legacy && audCount === 0 ? [{ step: "aud" as const, text: "Bước 2: không có CBNV nào thuộc đối tượng" }] : []),
    ...(!iv.length && !newContent ? [{ step: "crit" as const, text: "Bước 3: chọn nội dung đánh giá (KPI cá nhân theo chức danh / KPI cụm / phiếu tự luận văn phòng)" }] : []),
    ...(gradeErr && gradeErr !== "Mức cuối nên là 0% để ai cũng có xếp loại" ? [{ step: "crit" as const, text: `Bước 3: ${gradeErr}` }] : []),
    ...(ruleErr ? [{ step: "route" as const, text: `Bước 4: ${ruleErr}` }] : []),
    ...(siteErr ? [{ step: "route" as const, text: `Bước 4: ${siteErr}` }] : []),
  ];

  // ── Lưu (một nút cho mọi phần đã thay đổi) ──
  async function saveAll() {
    const stop = (dirty.general && (hardDate || hardGrade || !g.code.trim() || !g.name.trim())) ? (hardDate ?? hardGrade ?? "Nhập mã và tên đợt")
      : dirty.rules && draft && hardRule ? hardRule
      : dirty.site && draft && siteErr ? siteErr : null;
    if (stop) { setErr(new Error(`Chưa lưu được: ${stop}.`)); return false; }
    let reason: string | undefined;
    if (dirty.general && !draft) { const r = window.prompt("Đợt đang mở — nhập lý do sửa cấu hình (ghi nhật ký):"); if (!r?.trim()) return false; reason = r; }
    setBusy(true); setErr(null); setMsg(null);
    try {
      if (dirty.general) {
        await api(`/api/admin/periods/${p.id}`, {
          method: "PUT",
          body: {
            version: p.version, reason,
            data: {
              ...g, submitDeadline: `${g.submitDeadline}T23:59:59+07:00`, individualVersionIds: iv, departmentVersionId: dv, audience: aud,
              gradingRules: grading.map((x) => ({ label: x.label.trim(), minPercent: Number(x.minPercent) })),
              awardRules: awards.filter((x) => x.title.trim()).map((x) => ({ ...x, title: x.title.trim(), minPercent: Number(x.minPercent), classifications: x.classifications?.filter(Boolean) })),
              deptAggregation: { individualWeight: Number(weightPct) / 100 }, deptFinalizerId: p.deptFinalizerId,
            },
          },
        });
      }
      if (dirty.rules && draft) {
        await api(`/api/admin/periods/${p.id}/routes`, { method: "PUT", body: rules.map((r) => ({ ...r, reviewerIds: r.reviewerIds.filter(Boolean), ...Object.fromEntries(CONDS.map((c) => [c.key, r[c.key] || null])) })) });
      }
      if (dirty.site && draft) {
        await api(`/api/admin/periods/${p.id}/site-kpi`, { method: "PUT", body: { templateId: stpl, assignments: stpl ? sasg : [] } });
      }
      if (dirty.asg && draft) {
        await api(`/api/admin/periods/${p.id}/dept-assignments`, { method: "PUT", body: asg.filter((a) => a.evaluatorId && a.finalizerId) });
      }
      saved.current = { general: generalNow, rules: rulesNow, asg: asgNow, site: siteNow };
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
    if (askReason) { const r = window.prompt(`${q}\n\n${askReason}`); if (r === null) return; if (!r.trim()) { window.alert("Cần nhập lý do."); return; } reason = r.trim(); }
    else if (!window.confirm(q)) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await api<{ scored?: number; notSubmitted?: number; siteKpi?: number; bchKpi?: number }>(`/api/admin/periods/${p.id}/action`, { body: { action: a, reason } });
      setMsg(a === "finalize" && r ? `Đã chốt đợt: ${r.scored ?? 0} hồ sơ chốt theo điểm cấp gần nhất, ${r.notSubmitted ?? 0} hồ sơ “Không nộp hồ sơ”, ${r.siteKpi ?? 0} phiếu KPI cụm, ${r.bchKpi ?? 0} phiếu KPI chức danh. Có thể Công bố.` : "Đã thực hiện");
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const live = p.status === "OPEN" || p.status === "CLOSED";
  const unfinished = Object.entries(props.counts).filter(([s]) => s !== "FINALIZED").reduce((a, [, n]) => a + n, 0);
  const go = (k: StepKey) => { setStep(k); if (k === "check" && draft && !check) void runCheck(); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const idx = STEPS.findIndex((s) => s.key === step);
  const total = Object.values(props.counts).reduce((a, b) => a + b, 0);
  const indivVersions = props.versions.filter((v) => v.kind === "INDIVIDUAL");
  const deptVersions = props.versions.filter((v) => v.kind === "DEPARTMENT");

  return (
    <div className="space-y-4 pb-20">
      {/* Đầu trang: tên đợt, trạng thái, tiến độ hồ sơ */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/quan-tri/dot-xet" className="text-sm no-underline">← Danh sách đợt</Link>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="!mb-0">{p.name}</h1>
        <span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span>
        {p.isDemo && <span className="badge bg-amber-100 text-amber-800">MINH HỌA</span>}
      </div>
      {!draft && <p className="muted text-sm">Đợt đã mở: chỉ sửa được tên, ngày kết thúc, hạn nộp, ngưỡng xếp loại và danh hiệu (cần nhập lý do). Đối tượng, tiêu chí, tuyến duyệt đã được chụp vào từng hồ sơ nên không đổi được.</p>}
      {total > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{total} hồ sơ/phiếu:</span>
          {Object.entries(props.counts).map(([s, n]) => <span key={s} className={`badge ${EVAL_STATUS[s as keyof typeof EVAL_STATUS].cls}`}>{EVAL_STATUS[s as keyof typeof EVAL_STATUS].label}: {n}</span>)}
          <Link href={`/bao-cao?periodId=${p.id}`}>Xem tiến độ →</Link>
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
            {p.status === "OPEN" && <button type="button" className="btn" disabled={busy} onClick={() => action("close", "Đóng nộp hồ sơ?\n\nCBNV không tự đánh giá / gửi được nữa; các cấp vẫn duyệt, chốt tiếp.")}>⏹ Đóng nộp hồ sơ</button>}
            {!p.paused && <button type="button" className="btn" disabled={busy} onClick={() => action("pause", "Tạm dừng đợt? Mọi thao tác chấm, duyệt, chốt, bình chọn, KPI bị chặn cho tới khi bấm Tiếp tục.", "Lý do tạm dừng (hiện cho quản trị, ghi nhật ký):")}>⏸ Tạm dừng</button>}
            {p.paused && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => action("resume", "Tiếp tục đợt? Mọi người thao tác lại bình thường.")}>▶ Tiếp tục</button>}
            <button type="button" className="btn border-red-200 text-red-700 hover:bg-red-50" disabled={busy}
              onClick={() => action("finalize", `CHỐT ĐỢT — quản trị chốt thay ${unfinished} hồ sơ/phiếu chưa chốt?\n\n• Đã gửi (đang duyệt / chờ chốt): chốt theo điểm của cấp gần nhất.\n• Chưa gửi (nháp / bị trả): ghi “Không nộp hồ sơ”, không xếp loại.\n• Phiếu KPI cụm, KPI chức danh chưa xong: chốt theo số liệu mới nhất.\n• Đợt chuyển sang Đã đóng nộp. Không hoàn tác được.`, "Lý do chốt đợt (bắt buộc, ghi nhật ký từng hồ sơ):")}>🔒 Chốt đợt{unfinished ? ` (${unfinished} chưa chốt)` : ""}</button>
            {p.status === "CLOSED" && <button type="button" className="btn btn-primary" disabled={busy || unfinished > 0} title={unfinished ? "Còn hồ sơ chưa chốt — dùng Chốt đợt hoặc chờ người chốt" : undefined} onClick={() => action("publish", "Công bố kết quả? Người được đánh giá thấy điểm, xếp loại.")}>📣 Công bố kết quả</button>}
          </div>
          <p className="muted text-xs">Đóng nộp: hết hạn tự đánh giá, các cấp vẫn duyệt/chốt · Tạm dừng: chặn mọi thao tác, bấm Tiếp tục để mở lại · Chốt đợt: quản trị chốt thay phần còn lại để công bố đúng hạn · Công bố: khi mọi hồ sơ đã chốt.</p>
        </section>
      )}

      {/* Thanh bước */}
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
          <StepHead n={1} title="Thông tin đợt" desc="Đặt tên và thời gian. CBNV nộp hồ sơ đến hết ngày Hạn nộp; các cấp duyệt, chốt đến hết ngày Kết thúc." />
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Mã đợt" hint="Viết liền, không dấu"><input className="input" disabled={!draft} value={g.code} onChange={(e) => setG({ ...g, code: e.target.value.toUpperCase() })} /></Field>
            <div className="sm:col-span-3"><Field label="Tên đợt" hint="VD: Đợt xét thi đua năm 2026"><input className="input" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} /></Field></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="① Bắt đầu"><DateInput disabled={!draft} value={g.startDate} onChange={(v) => setG({ ...g, startDate: v })} /></Field>
            <Field label="② Hạn nộp hồ sơ"><DateInput value={g.submitDeadline} onChange={(v) => setG({ ...g, submitDeadline: v })} /></Field>
            <Field label="③ Kết thúc (hết hạn duyệt/chốt)"><DateInput value={g.endDate} onChange={(v) => setG({ ...g, endDate: v })} /></Field>
          </div>
          <p className={`text-sm ${dateErr ? "text-amber-700" : "text-emerald-700"}`}>{dateErr ?? "Thứ tự hợp lệ: Bắt đầu → Hạn nộp → Kết thúc."}</p>
        </section>
      )}

      {step === "aud" && (
        <section className="card space-y-4">
          <StepHead n={2} title="Đối tượng đánh giá" desc="Mặc định là toàn bộ CBNV đang hoạt động. Chọn để thu hẹp: trong một nhóm là HOẶC, giữa các nhóm là VÀ." />
          <div className={`rounded-xl border p-3 text-sm ${audCount === 0 ? "border-red-200 bg-red-50 text-red-800" : "border-[var(--shell-line)]"}`}>
            {audCount === null ? "Đang đếm…" : <>→ <b className="text-base">{audCount}</b> CBNV thuộc đối tượng{audCount === 0 && " — hãy nới điều kiện"}</>}
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <PickList title="Phòng ban / đơn vị" opts={props.depts} val={aud.departmentIds ?? []} set={(v) => setAud({ ...aud, departmentIds: v })} disabled={!draft} />
            <PickList title="Văn phòng / Khu vực" opts={props.locs} val={aud.locationIds ?? []} set={(v) => setAud({ ...aud, locationIds: v })} disabled={!draft} />
            <PickList title="Chức danh" opts={props.positions} val={aud.positionIds ?? []} set={(v) => setAud({ ...aud, positionIds: v })} disabled={!draft} />
          </div>
        </section>
      )}

      {step === "crit" && (
        <section className="card space-y-5">
          <StepHead n={3} title="Tiêu chí & xếp loại" desc="Bộ tiêu chí bị khoá khi mở đợt. Ngưỡng xếp loại và danh hiệu vẫn sửa được sau khi mở." />
          <FlowSetup periodId={p.id} draft={draft} open={p.status === "OPEN" || p.status === "CLOSED"} data={props.flow} />
          <details className="rounded-xl border border-dashed border-[var(--shell-line)] p-3" open={iv.length > 0 || !!dv}>
            <summary className="cursor-pointer text-sm font-semibold text-slate-600">Luồng cũ – CBNV tự đánh giá / phiếu phòng ban theo bộ tiêu chí <span className="font-normal">(không dùng trong quy trình mới — để trống)</span></summary>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <div className="space-y-1">
              <div className="label">Bộ tiêu chí cá nhân (CBNV thường)</div>
              <p className="text-xs text-slate-500">Mỗi CBNV làm hồ sơ cá nhân thường phải khớp đúng 1 bộ (theo chức danh/cấp bậc khai báo trong bộ tiêu chí). Người giữ chức vụ thuộc <b>33 chức danh KPI</b> chấm theo bộ KPI của chức danh — chọn ở mục <b>KPI cá nhân theo chức danh</b> ngay bên dưới, không cần bộ này.</p>
              {indivVersions.length === 0
                ? <EmptyNote>Chưa có bộ tiêu chí cá nhân (CBNV thường) nào được ban hành — chỉ cần nếu đợt có CBNV ngoài Ban chỉ huy. <Link href="/quan-tri/tieu-chi">Tạo / ban hành ở Hệ quy chiếu →</Link></EmptyNote>
                : <PickList opts={indivVersions} val={iv} set={setIv} disabled={!draft} allLabel="Chưa chọn" />}
            </div>
            <div className="space-y-1">
              <div className="label">Phiếu tập thể phòng ban</div>
              <p className="text-xs text-slate-500">Không bắt buộc. Có chọn thì cần phân công BĐH chấm ở bước Tuyến duyệt.</p>
              <select className="input" disabled={!draft} value={dv ?? ""} onChange={(e) => setDv(e.target.value || null)}>
                <option value="">— Không chấm phiếu phòng ban —</option>
                {deptVersions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              {dv && (
                <label className="mt-2 flex flex-wrap items-center gap-2 text-sm">Điểm phòng ban gồm
                  <input className="input w-20" type="number" min={0} max={100} step={5} disabled={!draft} value={weightPct} onChange={(e) => setWeightPct(Math.max(0, Math.min(100, Number(e.target.value))))} />
                  <span>% bình quân điểm cá nhân đã chốt (còn {100 - weightPct}% là điểm phiếu tập thể).</span>
                </label>
              )}
            </div>
          </div>

          </details>
          <BchSetup periodId={p.id} draft={draft} data={props.bch} onDirtyChange={setBchDirty} />

          <div className="space-y-1">
            <div className="label">KPI tập thể Cụm công trình</div>
            <p className="text-xs text-slate-500">Mỗi cụm 1 phiếu: Cấp 1 – đại diện cụm lập → Cấp 2 – BKS kiểm tra → Cấp 3 – Lãnh đạo chốt. Tự phân công theo đại diện cụm khi mở đợt (phân công tay ở bước Tuyến duyệt nếu cần).</p>
            <select className="input max-w-xl" disabled={!draft} value={stpl ?? ""} onChange={(e) => setStpl(e.target.value || null)}>
              <option value="">— Không chấm KPI cụm —</option>
              {props.siteKpi.templates.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            {!draft && props.siteKpi.sheetCount > 0 && <p className="text-xs text-slate-500">Đã tạo {props.siteKpi.sheetCount} phiếu KPI cụm khi mở đợt.</p>}
          </div>

          {legacy && (<>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="label !mb-0">Ngưỡng xếp loại (% điểm đạt được) <span className="text-red-600">*</span></div>
              <button type="button" className="btn btn-sm" onClick={() => setGrading(GRADE_PRESET)}>Dùng mẫu 5 mức</button>
            </div>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Xếp loại</th><th className="w-40">Từ (%) trở lên</th><th className="w-12"></th></tr></thead>
                <tbody>
                  {grading.map((r, i) => (
                    <tr key={i}>
                      <td><input className="input" value={r.label} placeholder="VD: Xuất sắc" onChange={(e) => setGrading(grading.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} /></td>
                      <td><input className="input" type="number" min={0} max={100} value={r.minPercent} onChange={(e) => setGrading(grading.map((x, k) => (k === i ? { ...x, minPercent: Number(e.target.value) } : x)))} /></td>
                      <td><button type="button" className="btn btn-sm" aria-label="Xoá mức" onClick={() => setGrading(grading.filter((_, k) => k !== i))}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-sm" onClick={() => setGrading([...grading, { label: "", minPercent: 0 }])}>+ Thêm mức</button>
              <span className={`text-sm ${gradeErr ? "text-amber-700" : "text-emerald-700"}`}>{gradeErr ?? "Hợp lệ: các mức giảm dần, mức cuối 0%."}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="label !mb-0">Danh hiệu đề xuất (không bắt buộc)</div>
            <p className="text-xs text-slate-500">Hệ thống đề xuất danh hiệu khi hồ sơ đạt điểm tối thiểu <b>và</b> thuộc một trong các xếp loại đánh dấu (không đánh dấu = mọi xếp loại).</p>
            {awards.map((r, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-[var(--shell-line)] p-3">
                <div className="grid gap-2 sm:grid-cols-12">
                  <input className="input sm:col-span-6" placeholder="Tên danh hiệu, VD: Lao động tiên tiến" value={r.title} onChange={(e) => setAwards(awards.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />
                  <select className="input sm:col-span-3" value={r.kind} onChange={(e) => setAwards(awards.map((x, k) => (k === i ? { ...x, kind: e.target.value as Award["kind"] } : x)))}>
                    <option value="INDIVIDUAL">Cho cá nhân</option><option value="DEPARTMENT">Cho tập thể</option>
                  </select>
                  <label className="flex items-center gap-1 text-sm sm:col-span-2">≥<input className="input" type="number" min={0} max={100} value={r.minPercent} onChange={(e) => setAwards(awards.map((x, k) => (k === i ? { ...x, minPercent: Number(e.target.value) } : x)))} />%</label>
                  <button type="button" className="btn btn-sm sm:col-span-1" aria-label="Xoá danh hiệu" onClick={() => setAwards(awards.filter((_, k) => k !== i))}>✕</button>
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  <span className="text-slate-500">Xếp loại yêu cầu:</span>
                  {grading.filter((x) => x.label.trim()).map((x) => {
                    const on = r.classifications?.includes(x.label) ?? false;
                    return (
                      <label key={x.label} className={`cfg-chip ${on ? "cfg-chip--on" : ""}`}>
                        <input type="checkbox" className="sr-only" checked={on} onChange={() => setAwards(awards.map((a, k) => (k === i ? { ...a, classifications: on ? (a.classifications ?? []).filter((c) => c !== x.label) : [...(a.classifications ?? []), x.label] } : a)))} />
                        {x.label}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-sm" onClick={() => setAwards([...awards, { title: "", kind: "INDIVIDUAL", minPercent: 80, classifications: [] }])}>+ Thêm danh hiệu</button>
          </div>
          </>)}
        </section>
      )}

      {step === "route" && (
        <section className="card space-y-4">
          <StepHead n={4} title="Tuyến duyệt hồ sơ cá nhân" desc="Mỗi quy tắc: áp dụng cho ai → các cấp duyệt (theo thứ tự) → người chốt. CBNV đi theo quy tắc khớp nhiều điều kiện nhất; nên có 1 quy tắc mặc định để không ai bị sót." />
          {rules.length === 0 && <EmptyNote>Chưa có quy tắc. Bắt đầu bằng <b>quy tắc mặc định</b> (áp dụng cho mọi CBNV), rồi thêm quy tắc riêng cho phòng ban/khu vực khác tuyến.</EmptyNote>}
          <div className="space-y-3">
            {rules.map((r, i) => (
              <RuleCard key={i} r={r} draft={draft} lab={lab} remember={remember} opts={{ depts: props.depts, locs: props.locs, sites: props.sites, positions: props.positions }}
                onChange={(patch) => setRules(rules.map((x, k) => (k === i ? { ...x, ...patch } : x)))}
                onRemove={() => setRules(rules.filter((_, k) => k !== i))} />
            ))}
          </div>
          {draft && (
            <div className="flex flex-wrap gap-2">
              {!rules.some((r) => CONDS.every((c) => !r[c.key])) && (
                <button type="button" className="btn" onClick={() => setRules([...rules, { name: "Mặc định – mọi CBNV", priority: 0, employeeId: null, departmentId: null, locationId: null, siteId: null, positionId: null, reviewerIds: [""], finalizerId: "" }])}>+ Quy tắc mặc định</button>
              )}
              <button type="button" className="btn" onClick={() => setRules([...rules, { name: "Quy tắc mới", priority: 0, employeeId: null, departmentId: "", locationId: null, siteId: null, positionId: null, reviewerIds: [""], finalizerId: "" }])}>+ Quy tắc riêng</button>
            </div>
          )}
          <p className={`text-sm ${ruleErr ? "text-amber-700" : "text-emerald-700"}`}>{ruleErr ?? "Các quy tắc đã đủ thông tin."}</p>

          {dv && (
            <div className="space-y-2 border-t border-[var(--shell-line)] pt-4">
              <h3>Phiếu tập thể phòng ban</h3>
              <p className="text-xs text-slate-500">BĐH chức năng chấm phiếu của phòng ban thuộc phạm vi, sau đó người có thẩm quyền chốt.</p>
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead><tr><th>Phòng ban</th><th>BĐH chấm</th><th>Người chốt</th></tr></thead>
                  <tbody>
                    {audDepts.map((d) => {
                      const a = asg.find((x) => x.departmentId === d.id) ?? { departmentId: d.id, evaluatorId: "", finalizerId: "" };
                      const up = (patch: Partial<Asg>) => setAsg([...asg.filter((x) => x.departmentId !== d.id), { ...a, ...patch }]);
                      return (
                        <tr key={d.id}>
                          <td>{d.label}<div className="text-xs text-slate-500">{d.group}</div></td>
                          <td>{draft ? <UserPicker value={a.evaluatorId || null} label={lab(a.evaluatorId)} onChange={(id, l) => { remember(id, l); up({ evaluatorId: id ?? "" }); }} /> : lab(a.evaluatorId) ?? "—"}</td>
                          <td>{draft ? <UserPicker value={a.finalizerId || null} label={lab(a.finalizerId)} onChange={(id, l) => { remember(id, l); up({ finalizerId: id ?? "" }); }} /> : lab(a.finalizerId) ?? "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {stpl && (
            <SiteKpiAssign draft={draft} sites={props.sites} value={sasg} onChange={setSasg} lab={lab} remember={remember} error={siteErr} />
          )}
        </section>
      )}

      {step === "check" && (
        <section className="card space-y-4">
          <StepHead n={5} title="Kiểm tra & vận hành đợt" desc="Hệ thống rà toàn bộ CBNV thuộc đối tượng: có đúng 1 bộ tiêu chí, có tuyến duyệt, không tự duyệt/tự chốt, người duyệt còn hoạt động." />
          <div className="flex flex-wrap gap-2">
            {draft && <button type="button" className="btn" disabled={busy} onClick={runCheck}>{busy ? "Đang kiểm tra…" : "Kiểm tra lại"}</button>}
            {draft && (
              <button type="button" className="btn btn-primary" disabled={busy || !check?.ok || anyDirty} title={!check?.ok ? "Cần kiểm tra không còn lỗi trước khi mở" : undefined}
                onClick={() => action("open", "Mở đợt?\n\nHệ thống sẽ khoá bộ tiêu chí và chụp lại đơn vị, nơi làm, chức danh, tuyến duyệt của từng hồ sơ. Sau khi mở không đổi được đối tượng, tiêu chí, tuyến duyệt.")}>Mở đợt</button>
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
          {!draft && <p className="muted text-sm">Đợt {PERIOD_STATUS[p.status].label.toLowerCase()}. {p.status === "OPEN" ? "Đóng nộp khi hết hạn để các cấp hoàn tất duyệt/chốt." : p.status === "CLOSED" ? "Công bố khi mọi hồ sơ đã chốt." : ""}</p>}
        </section>
      )}

      {(p.status === "OPEN" || p.status === "CLOSED") && step === "check" && <Reassign periodId={p.id} />}

      {/* Điều hướng bước + lưu (dính đáy) */}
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
      <h2 className="!mb-1">Bước {n}. {title}</h2>
      <p className="muted text-sm">{desc}</p>
    </div>
  );
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block"><span className="label">{label}{hint && <span className="ml-1 font-normal text-slate-400">· {hint}</span>}</span>{children}</label>;
}
function EmptyNote({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-[var(--shell-line)] p-3 text-sm text-slate-600">{children}</div>;
}

/** Danh sách chọn nhiều có ô tìm, nhóm theo Khối/Ban, hiện số đã chọn. Để trống = tất cả. */
function PickList({ title, opts, val, set, disabled, allLabel = "Tất cả" }: { title?: string; opts: Opt[]; val: string[]; set: (v: string[]) => void; disabled?: boolean; allLabel?: string }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? opts.filter((o) => `${o.label} ${o.group ?? ""}`.toLowerCase().includes(k)) : opts;
  }, [q, opts]);
  const groups = useMemo(() => {
    const m = new Map<string, Opt[]>();
    shown.forEach((o) => { const key = o.group ?? ""; if (!m.has(key)) m.set(key, []); m.get(key)!.push(o); });
    return [...m.entries()];
  }, [shown]);
  const toggle = (id: string) => set(val.includes(id) ? val.filter((x) => x !== id) : [...val, id]);
  return (
    <div className="cfg-pick">
      {title && <div className="label">{title}</div>}
      <div className="flex items-center gap-2 text-xs">
        <span className={val.length ? "font-semibold text-[var(--shell-primary)]" : "text-slate-500"}>{val.length ? `Đã chọn ${val.length}/${opts.length}` : `${allLabel} (${opts.length})`}</span>
        {val.length > 0 && !disabled && <button type="button" className="ml-auto text-xs underline" onClick={() => set([])}>Bỏ chọn</button>}
      </div>
      {opts.length > 8 && <input className="input mt-1 h-9 text-sm" placeholder="Tìm…" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="mt-1 max-h-60 overflow-auto rounded-lg border border-[var(--shell-line)] p-1">
        {groups.map(([gname, list]) => (
          <div key={gname}>
            {gname && <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{gname}</div>}
            {list.map((o) => (
              <label key={o.id} className={`cfg-opt ${val.includes(o.id) ? "cfg-opt--on" : ""}`}>
                <input type="checkbox" disabled={disabled} checked={val.includes(o.id)} onChange={() => toggle(o.id)} />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        ))}
        {shown.length === 0 && <div className="p-2 text-xs text-slate-500">Không có mục phù hợp</div>}
      </div>
    </div>
  );
}

function RuleCard({ r, draft, lab, remember, opts, onChange, onRemove }: {
  r: Rule; draft: boolean; lab: (id: string | null) => string | null; remember: (id: string | null, l: string | null) => void;
  opts: { depts: Opt[]; locs: Opt[]; sites: Opt[]; positions: Opt[] }; onChange: (p: Partial<Rule>) => void; onRemove: () => void;
}) {
  const list: Record<Exclude<CondKey, "employeeId">, Opt[]> = { departmentId: opts.depts, locationId: opts.locs, siteId: opts.sites, positionId: opts.positions };
  const active = CONDS.filter((c) => r[c.key] !== null);
  const unused = CONDS.filter((c) => r[c.key] === null);
  const isDefault = active.length === 0;
  const valueLabel = (k: CondKey, v: string | null) => (k === "employeeId" ? lab(v) : list[k].find((o) => o.id === v)?.label) ?? "?";
  return (
    <div className={`cfg-rule ${isDefault ? "cfg-rule--default" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <input className="input max-w-sm font-semibold" disabled={!draft} value={r.name} onChange={(e) => onChange({ name: e.target.value })} aria-label="Tên quy tắc" />
        {isDefault && <span className="badge bg-emerald-100 text-emerald-800">Mặc định</span>}
        {draft && <button type="button" className="btn btn-sm ml-auto text-red-600" onClick={onRemove}>Xoá quy tắc</button>}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="space-y-1.5">
          <div className="label !mb-0">① Áp dụng cho</div>
          {isDefault && <div className="text-sm text-slate-600">Mọi CBNV (khi không khớp quy tắc riêng nào)</div>}
          {active.map((c) => (
            <div key={c.key} className="flex items-center gap-1.5">
              <span className="w-28 shrink-0 text-xs text-slate-500">{c.label}</span>
              {!draft ? <span className="text-sm">{valueLabel(c.key, r[c.key])}</span>
                : c.key === "employeeId"
                  ? <div className="min-w-0 flex-1"><UserPicker value={r.employeeId || null} label={lab(r.employeeId)} onChange={(id, l) => { remember(id, l); onChange({ employeeId: id ?? "" }); }} /></div>
                  : (
                    <select className={`input h-9 min-w-0 flex-1 text-sm ${r[c.key] === "" ? "border-amber-400" : ""}`} value={r[c.key] ?? ""} onChange={(e) => onChange({ [c.key]: e.target.value } as Partial<Rule>)}>
                      <option value="">— Chọn —</option>
                      {list[c.key].map((o) => <option key={o.id} value={o.id}>{o.group ? `${o.label} · ${o.group}` : o.label}</option>)}
                    </select>
                  )}
              {draft && <button type="button" className="btn btn-sm" aria-label={`Bỏ điều kiện ${c.label}`} onClick={() => onChange({ [c.key]: null } as Partial<Rule>)}>✕</button>}
            </div>
          ))}
          {draft && unused.length > 0 && (
            <select className="input h-9 text-sm" value="" onChange={(e) => e.target.value && onChange({ [e.target.value]: "" } as Partial<Rule>)}>
              <option value="">+ Thêm điều kiện…</option>
              {unused.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="label !mb-0">② Các cấp duyệt (theo thứ tự)</div>
          {r.reviewerIds.length === 0 && <div className="text-sm text-slate-600">Không qua cấp duyệt — chuyển thẳng người chốt</div>}
          {r.reviewerIds.map((rid, k) => (
            <div key={k} className="flex items-center gap-1.5 text-sm">
              <span className="w-14 shrink-0 text-xs text-slate-500">Cấp {k + 1}</span>
              {draft ? <div className="min-w-0 flex-1"><UserPicker value={rid || null} label={lab(rid)} onChange={(id, l) => { remember(id, l); onChange({ reviewerIds: r.reviewerIds.map((x, j) => (j === k ? id ?? "" : x)) }); }} /></div> : <span>{lab(rid)}</span>}
              {draft && <button type="button" className="btn btn-sm" aria-label="Bỏ cấp duyệt" onClick={() => onChange({ reviewerIds: r.reviewerIds.filter((_, j) => j !== k) })}>✕</button>}
            </div>
          ))}
          {draft && r.reviewerIds.length < 5 && <button type="button" className="btn btn-sm" onClick={() => onChange({ reviewerIds: [...r.reviewerIds, ""] })}>+ Cấp duyệt</button>}
        </div>

        <div className="space-y-1.5">
          <div className="label !mb-0">③ Người chốt <span className="text-red-600">*</span></div>
          {draft ? <UserPicker value={r.finalizerId || null} label={lab(r.finalizerId)} onChange={(id, l) => { remember(id, l); onChange({ finalizerId: id ?? "" }); }} /> : <div className="text-sm">{lab(r.finalizerId)}</div>}
          {draft && (
            <details className="pt-1 text-xs text-slate-500">
              <summary className="cursor-pointer">Nâng cao</summary>
              <label className="mt-1 flex items-center gap-2">Độ ưu tiên khi 2 quy tắc khớp ngang nhau
                <input className="input h-8 w-20" type="number" value={r.priority} onChange={(e) => onChange({ priority: Number(e.target.value) })} />
              </label>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}

/** Phân công phiếu KPI cụm: chọn cụm tham gia, người lập (GĐDA/GĐĐH) → BKS kiểm tra → BLĐ chốt */
function SiteKpiAssign({ draft, sites, value, onChange, lab, remember, error }: {
  draft: boolean; sites: Opt[]; value: SiteAsg[]; onChange: (v: SiteAsg[]) => void;
  lab: (id: string | null) => string | null; remember: (id: string | null, l: string | null) => void; error: string | null;
}) {
  const [all, setAll] = useState<{ checkerId: string; finalizerId: string }>({ checkerId: "", finalizerId: "" });
  const get = (siteId: string) => value.find((a) => a.siteId === siteId);
  const set = (siteId: string, patch: Partial<SiteAsg>) => onChange(value.map((a) => (a.siteId === siteId ? { ...a, ...patch } : a)));
  const toggle = (siteId: string) => onChange(get(siteId) ? value.filter((a) => a.siteId !== siteId) : [...value, { siteId, preparerId: "", checkerId: all.checkerId, finalizerId: all.finalizerId }]);
  const applyAll = (patch: Partial<SiteAsg>) => onChange(value.map((a) => ({ ...a, ...patch })));
  return (
    <div className="space-y-3 border-t border-[var(--shell-line)] pt-4">
      <h3>Phiếu KPI tập thể Cụm công trình</h3>
      <p className="text-xs text-slate-500">Tick các cụm tham gia đợt, chọn người lập (GĐDA/GĐĐH), người kiểm tra (BKS) và người chốt (BLĐ) cho từng cụm. Mỗi cụm được tạo 1 phiếu khi mở đợt.</p>
      {sites.length === 0 ? (
        <EmptyNote>Chưa có Cụm công trình nào. Tạo cụm trong <Link href="/quan-tri/to-chuc">Quản trị → Tổ chức (tab Cụm công trình)</Link> rồi quay lại.</EmptyNote>
      ) : (
        <>
          {draft && (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-[var(--shell-line)] p-3 text-sm">
              <div className="flex gap-2">
                <button type="button" className="btn btn-sm" onClick={() => onChange(sites.map((s) => get(s.id) ?? { siteId: s.id, preparerId: "", checkerId: all.checkerId, finalizerId: all.finalizerId }))}>Chọn tất cả cụm</button>
                {value.length > 0 && <button type="button" className="btn btn-sm" onClick={() => onChange([])}>Bỏ chọn</button>}
              </div>
              <div className="min-w-56 flex-1"><span className="label">BKS kiểm tra – áp dụng cho mọi cụm đã chọn</span><UserPicker value={all.checkerId || null} label={lab(all.checkerId)} onChange={(id, l) => { remember(id, l); setAll({ ...all, checkerId: id ?? "" }); if (id) applyAll({ checkerId: id }); }} /></div>
              <div className="min-w-56 flex-1"><span className="label">BLĐ chốt – áp dụng cho mọi cụm đã chọn</span><UserPicker value={all.finalizerId || null} label={lab(all.finalizerId)} onChange={(id, l) => { remember(id, l); setAll({ ...all, finalizerId: id ?? "" }); if (id) applyAll({ finalizerId: id }); }} /></div>
            </div>
          )}
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th className="w-10"></th><th>Cụm công trình</th><th>Người lập (GĐDA/GĐĐH)</th><th>BKS kiểm tra</th><th>BLĐ chốt</th></tr></thead>
              <tbody>
                {sites.map((s) => {
                  const a = get(s.id);
                  const pick = (k: "preparerId" | "checkerId" | "finalizerId") => !a ? <span className="text-xs text-slate-400">—</span>
                    : draft ? <UserPicker value={a[k] || null} label={lab(a[k])} onChange={(id, l) => { remember(id, l); set(s.id, { [k]: id ?? "" } as Partial<SiteAsg>); }} />
                    : <span className="text-sm">{lab(a[k]) ?? "—"}</span>;
                  return (
                    <tr key={s.id} className={a ? "" : "opacity-60"}>
                      <td><input type="checkbox" aria-label={`Chấm KPI cụm ${s.label}`} disabled={!draft} checked={!!a} onChange={() => toggle(s.id)} /></td>
                      <td>{s.label}<div className="text-xs text-slate-500">{s.group}</div></td>
                      <td>{pick("preparerId")}</td><td>{pick("checkerId")}</td><td>{pick("finalizerId")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className={`text-sm ${error ? "text-amber-700" : "text-emerald-700"}`}>{error ?? `Đã phân công ${value.length} cụm.`}</p>
    </div>
  );
}

/** Kết quả kiểm tra: gom lỗi theo loại, đếm số CBNV bị ảnh hưởng */
function CheckResult({ check }: { check: Check }) {
  const groups = useMemo(() => {
    const m = new Map<string, { severity: Issue["severity"]; message: string; refs: string[] }>();
    check.issues.forEach((x) => {
      const key = `${x.severity}|${x.message}`;
      if (!m.has(key)) m.set(key, { severity: x.severity, message: x.message, refs: [] });
      if (x.ref) m.get(key)!.refs.push(x.ref);
    });
    return [...m.values()].sort((a, b) => (a.severity === b.severity ? b.refs.length - a.refs.length : a.severity === "error" ? -1 : 1));
  }, [check]);
  const errors = check.issues.filter((x) => x.severity === "error").length;
  const warns = check.issues.length - errors;
  return (
    <div className="space-y-2">
      <div className={check.ok ? "ok" : "err"}>
        {check.employeeCount} CBNV thuộc đối tượng · {errors} lỗi · {warns} cảnh báo — {check.ok ? "có thể mở đợt" : "cần xử lý lỗi trước khi mở"}
      </div>
      {groups.map((gr, i) => (
        <details key={i} className="rounded-lg border border-[var(--shell-line)] px-3 py-2 text-sm">
          <summary className={`cursor-pointer ${gr.severity === "error" ? "text-red-700" : "text-amber-700"}`}>
            {gr.severity === "error" ? "✖" : "⚠"} {gr.message}{gr.refs.length > 0 && <b> · {gr.refs.length} CBNV/đơn vị</b>}
          </summary>
          {gr.refs.length > 0 && <div className="mt-1 max-h-48 overflow-auto text-xs text-slate-600">{gr.refs.slice(0, 200).join(" · ")}{gr.refs.length > 200 && ` … và ${gr.refs.length - 200} mục khác`}</div>}
        </details>
      ))}
    </div>
  );
}

function Reassign({ periodId }: { periodId: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [ev, setEv] = useState<{ id: string; label: string; status: string; steps: { level: number; isFinal: boolean; status: string; approver: string }[] } | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const [to, setTo] = useState<{ id: string; label: string } | null>(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<Error | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  return (
    <section className="card space-y-2">
      <h2>Chuyển người duyệt giữa đợt</h2>
      <p className="muted">Chỉ chuyển được bước chưa thực hiện. Lịch sử và lý do được ghi nhật ký.</p>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); setErr(null); setOk(null); try { setEv(await api(`/api/admin/periods/${periodId}/evaluation?code=${encodeURIComponent(code)}`)); setLevel(null); } catch (e) { setErr(e as Error); setEv(null); } }}>
        <input className="input max-w-60" placeholder="ID đăng nhập hoặc mã phòng ban" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn">Tra cứu</button>
      </form>
      <ErrorBox error={err} />
      {ok && <div className="ok">{ok}</div>}
      {ev && (
        <div className="space-y-2 text-sm">
          <div><b>{ev.label}</b> · {EVAL_STATUS[ev.status as keyof typeof EVAL_STATUS]?.label}</div>
          {ev.steps.map((s) => (
            <label key={s.level} className="flex items-center gap-2">
              <input type="radio" name="lv" disabled={s.status === "APPROVED"} checked={level === s.level} onChange={() => setLevel(s.level)} />
              {s.level === 0 ? "BĐH chấm" : s.isFinal ? "Chốt" : `Cấp ${s.level}`}: {s.approver} <span className="text-xs text-slate-500">({s.status})</span>
            </label>
          ))}
          {level !== null && (
            <div className="grid gap-2 sm:grid-cols-3">
              <UserPicker value={to?.id ?? null} label={to?.label} onChange={(id, l) => setTo(id ? { id, label: l! } : null)} placeholder="Người duyệt mới" />
              <input className="input" placeholder="Lý do (bắt buộc)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button className="btn btn-primary" disabled={!to || !reason.trim()} onClick={async () => {
                setErr(null);
                try { await api(`/api/admin/evaluations/${ev.id}/reassign`, { body: { level, approverId: to!.id, reason } }); setOk("Đã chuyển người duyệt"); setEv(null); setTo(null); setReason(""); router.refresh(); } catch (e) { setErr(e as Error); }
              }}>Chuyển</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
