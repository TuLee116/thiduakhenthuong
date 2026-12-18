"use client";
import { uiConfirm, uiAlert } from "@/components/dialog";
import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import type { SiteKpiConfig, SiteKpiCriterion } from "@/server/kpi/site-kpi";
import type { BlockKpiConfig, BlockCriterion } from "@/server/kpi/block-kpi";

type Issue = { severity: "error" | "warning"; message: string };
type Check = { ok: boolean; issues: Issue[]; changes: string[] };
type Props = {
  kind: "site" | "block"; baseId: string; baseName: string; initial: SiteKpiConfig | BlockKpiConfig;
  siteMethods: Record<string, string>; blockMethods: Record<string, string>; blockGroups: Record<string, string>;
  blockParams: [string, string][]; pctParams: string[];
};

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Ô số: pct = lưu dạng tỷ lệ (0,9), hiển thị 90 kèm % */
function Num({ v, set, pct, w = "w-20", allowNull }: { v: number | null | undefined; set: (n: number | null) => void; pct?: boolean; w?: string; allowNull?: boolean }) {
  const shown = v === null || v === undefined ? "" : String(r6(pct ? v * 100 : v));
  const [txt, setTxt] = useState(shown);
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(shown); }, [shown]);
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
      <input className={`input !px-1.5 !py-1 text-right ${w}`} inputMode="decimal" value={txt}
        onFocus={() => { focused.current = true; }}
        onBlur={() => { focused.current = false; setTxt(shown); }}
        onChange={(e) => {
          const s = e.target.value.replace(",", ".");
          setTxt(e.target.value);
          if (s.trim() === "") { set(allowNull ? null : (null as unknown as number)); return; }
          const n = Number(s);
          if (!Number.isNaN(n)) set(pct ? r6(n / 100) : n);
        }} />
      {pct && <span className="text-xs text-slate-500">%</span>}
    </span>
  );
}
const Txt = ({ v, set, w = "w-full", area }: { v: string | null | undefined; set: (s: string) => void; w?: string; area?: boolean }) =>
  area
    ? <textarea className={`input !px-1.5 !py-1 text-sm ${w}`} rows={3} value={v ?? ""} onChange={(e) => set(e.target.value)} />
    : <input className={`input !px-1.5 !py-1 ${w}`} value={v ?? ""} onChange={(e) => set(e.target.value)} />;
const Del = ({ on }: { on: () => void }) => <button type="button" className="btn btn-sm !px-2 text-red-700" title="Bỏ dòng này" onClick={on}>✕</button>;
const Sum = ({ have, need, label }: { have: number; need: number; label: string }) => {
  const ok = Math.abs(have - need) < 1e-9;
  return <span className={`badge ${ok ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{label}: {r6(have)} / {need}{ok ? " ✓" : ""}</span>;
};

export function DirectEditor(p: Props) {
  const router = useRouter();
  const [cfg, setCfg] = useState<SiteKpiConfig | BlockKpiConfig>(() => structuredClone(p.initial));
  const [chk, setChk] = useState<Check | null>(null);
  const [checking, setChecking] = useState(false);
  const [name, setName] = useState(() => `${p.baseName.replace(/ – sửa \d+\/\d+\/\d+$/, "")} – sửa ${new Date().toLocaleDateString("vi-VN")}`);
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [unit, setUnit] = useState(0);

  // Kiểm tra tự động sau mỗi lần sửa (0,6 giây)
  useEffect(() => {
    const t = setTimeout(async () => {
      setChecking(true);
      try { setChk(await api<Check>("/api/admin/criteria/kpi-templates/direct", { body: { kind: p.kind, baseId: p.baseId, config: cfg, dryRun: true } })); setErr(null); }
      catch (e) { setErr(e as ApiError); } finally { setChecking(false); }
    }, 600);
    return () => clearTimeout(t);
  }, [cfg, p.kind, p.baseId]);

  const edit = (f: (c: SiteKpiConfig & BlockKpiConfig) => void) => setCfg((c) => { const n = structuredClone(c) as SiteKpiConfig & BlockKpiConfig; f(n); return n; });

  async function save() {
    if (!chk?.ok || !chk.changes.length) return;
    if (!await uiConfirm(`Lưu ${chk.changes.length} thay đổi thành phiên bản mới “${name}”?`)) return;
    setBusy(true); setErr(null);
    try {
      const r = await api<{ code: string; moved: number }>("/api/admin/criteria/kpi-templates/direct", { body: { kind: p.kind, baseId: p.baseId, config: cfg, name, replace } });
      await uiAlert(`Đã lưu phiên bản ${r.code}.${r.moved ? ` ${r.moved} đợt đang soạn thảo đã chuyển sang bản mới.` : ""}`);
      router.push("/quan-tri/tieu-chi/mau-kpi"); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  const errors = chk?.issues.filter((i) => i.severity === "error") ?? [];
  const warns = chk?.issues.filter((i) => i.severity === "warning") ?? [];

  return (
    <div className="space-y-3">
      <p className="muted text-sm">Sửa thẳng vào ô (tỷ lệ gõ số %, vd 90). Hệ thống tự kiểm tra sau mỗi lần sửa. Lưu tạo phiên bản mới — phiếu đã lập giữ nguyên bản cũ.</p>
      {p.kind === "site" ? <SiteForm c={cfg as SiteKpiConfig} edit={edit} methods={p.siteMethods} /> :
        <BlockForm c={cfg as BlockKpiConfig} edit={edit} methods={p.blockMethods} groups={p.blockGroups} params={p.blockParams} pct={p.pctParams} unit={unit} setUnit={setUnit} />}

      <div className="sticky bottom-0 z-30 -mx-1 rounded-t-lg border bg-[var(--shell-bg,white)] px-3 py-2 shadow-lg">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className={errors.length ? "font-semibold text-red-700" : "font-semibold text-emerald-700"}>
            {checking && !chk ? "Đang kiểm tra…" : errors.length ? `${errors.length} lỗi` : chk?.changes.length ? `Hợp lệ · ${chk.changes.length} thay đổi` : "Chưa có thay đổi"}
          </span>
          <input className="input !w-96 max-w-full" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} title="Tên phiên bản mới" />
          <label className="flex items-center gap-1"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />Thay bản đang dùng</label>
          <button type="button" className="btn btn-primary" disabled={busy || !chk?.ok || !chk.changes.length || !name.trim()} onClick={save}>{busy ? "Đang lưu…" : "Lưu"}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => setCfg(structuredClone(p.initial))}>Hoàn tác</button>
        </div>
        {(errors.length > 0 || warns.length > 0 || (chk?.changes.length ?? 0) > 0) && (
          <details className="mt-1 max-h-40 overflow-auto text-xs">
            <summary className="cursor-pointer">Chi tiết{errors.length ? ` · ${errors.length} lỗi` : ""}{warns.length ? ` · ${warns.length} cảnh báo` : ""}{chk?.changes.length ? ` · ${chk.changes.length} thay đổi` : ""}</summary>
            {errors.length > 0 && <ul className="ml-5 list-disc text-red-700">{errors.map((x, i) => <li key={i}>{x.message}</li>)}</ul>}
            {warns.length > 0 && <ul className="ml-5 list-disc text-amber-700">{warns.map((x, i) => <li key={i}>{x.message}</li>)}</ul>}
            {chk && chk.changes.length > 0 && <ol className="ml-5 list-decimal">{chk.changes.map((x, i) => <li key={i}>{x}</li>)}</ol>}
          </details>
        )}
        <ErrorBox error={err} />
      </div>
    </div>
  );
}

type Edit = (f: (c: SiteKpiConfig & BlockKpiConfig) => void) => void;

function SiteForm({ c, edit, methods }: { c: SiteKpiConfig; edit: Edit; methods: Record<string, string> }) {
  const wsum = c.weights.tc1 + c.weights.tc2 + c.weights.tc3;
  const gsum = c.groups.reduce((s, g) => s + (g.max ?? 0), 0);
  const blank = (group: string): SiteKpiCriterion => ({ code: "", group, name: "", short: "", unit: "Lần", method: "HM", target: 3, maxScore: 1, allowNa: false, resetK: false, naWhen: "", hint: "", source: "" });
  return (
    <>
      <section className="card space-y-2">
        <div className="flex flex-wrap items-center gap-2"><h2 className="!mb-0">Tỷ trọng & thông số</h2><Sum have={wsum} need={100} label="TC1+TC2+TC3" /></div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label>TC1 Sản lượng <Num v={c.weights.tc1} set={(n) => edit((x) => { x.weights.tc1 = n as number; })} /></label>
          <label>TC2 Phạt <Num v={c.weights.tc2} set={(n) => edit((x) => { x.weights.tc2 = n as number; })} /></label>
          <label>TC3 An toàn – CL – TĐ – HQ <Num v={c.weights.tc3} set={(n) => edit((x) => { x.weights.tc3 = n as number; })} /></label>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label>TC2 điểm 2.4 <Num v={c.tc2.max41} set={(n) => edit((x) => { x.tc2.max41 = n as number; })} /></label>
          <label>TC2 điểm 2.5 <Num v={c.tc2.max42} set={(n) => edit((x) => { x.tc2.max42 = n as number; })} /></label>
          <label>Hệ số ngưỡng phạt <Num v={c.tc2.thresholdCoef} set={(n) => edit((x) => { x.tc2.thresholdCoef = n as number; })} /></label>
          <label>Cờ vượt hạn mức (× lần) <Num v={c.hmFlagMultiplier} set={(n) => edit((x) => { x.hmFlagMultiplier = n as number; })} /></label>
        </div>
      </section>

      {c.v18 && <V18Bands c={c} edit={edit} />}

      <section className="card space-y-2">
        <div className="flex flex-wrap items-center gap-2"><h2 className="!mb-0">Tiêu chí TC3</h2><Sum have={gsum} need={100} label="Tổng điểm nhóm" /></div>
        <div className="tbl-wrap">
          <table className="tbl text-sm">
            <thead><tr><th className="min-w-[4.5rem]">Mã</th><th className="min-w-[18rem]">Nội dung tiêu chí</th><th className="min-w-[5rem]">ĐVT</th><th className="min-w-[10rem]">Cách tính</th><th className="w-28">Mục tiêu / Hạn mức</th><th className="w-20">Điểm chuẩn</th><th className="w-12" title="Cho phép N/A">N/A</th><th className="w-12" title="Có lỗi thì hệ số K về 1,00">K→1</th><th className="min-w-[14rem]">Hướng dẫn nhập</th><th className="w-10" /></tr></thead>
            <tbody>
              {c.groups.map((g, gi) => {
                const crit = c.criteria.map((x, i) => ({ x, i })).filter((o) => o.x.group === g.code);
                const s = crit.reduce((a, o) => a + (o.x.maxScore ?? 0), 0);
                return (
                  <Fragment key={gi}>
                    <tr className="grp"><td colSpan={10}>
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <Txt v={g.code} w="w-14" set={(v) => edit((x) => { const old = x.groups[gi].code; x.groups[gi].code = v; x.criteria.forEach((k) => { if (k.group === old) k.group = v; }); })} />
                        <Txt v={g.name} w="w-56" set={(v) => edit((x) => { x.groups[gi].name = v; })} />
                        điểm tối đa <Num v={g.max} set={(n) => edit((x) => { x.groups[gi].max = n as number; })} />
                        <Sum have={s} need={g.max} label="cộng tiêu chí" />
                      </span>
                    </td></tr>
                    {crit.map(({ x: k, i }) => {
                      const pct = k.method === "TL" || k.method === "LZ";
                      const set = (f: (o: SiteKpiCriterion) => void) => edit((x) => f(x.criteria[i]));
                      return (
                        <tr key={i}>
                          <td><Txt v={k.code} set={(v) => set((o) => { o.code = v; })} /></td>
                          <td><Txt area v={k.name} set={(v) => set((o) => { o.name = v; })} /></td>
                          <td><Txt v={k.unit} set={(v) => set((o) => { o.unit = v; })} /></td>
                          <td><select className="input !px-1 !py-1 text-xs" value={k.method} title={methods[k.method]} onChange={(e) => set((o) => {
                            const m = e.target.value as SiteKpiCriterion["method"]; const wasPct = o.method === "TL" || o.method === "LZ", isPct = m === "TL" || m === "LZ";
                            if (wasPct !== isPct) o.target = isPct ? 1 : m === "CL" ? 0 : 3;
                            if (m === "CL") o.target = 0; o.method = m;
                          })}>{Object.entries(methods).map(([m, d]) => <option key={m} value={m}>{m} – {d}</option>)}</select></td>
                          <td><Num v={k.target} pct={pct} set={(n) => set((o) => { o.target = n as number; })} /></td>
                          <td><Num v={k.maxScore} w="w-16" set={(n) => set((o) => { o.maxScore = n as number; })} /></td>
                          <td className="text-center"><input type="checkbox" checked={k.allowNa} onChange={(e) => set((o) => { o.allowNa = e.target.checked; })} /></td>
                          <td className="text-center"><input type="checkbox" checked={k.resetK} onChange={(e) => set((o) => { o.resetK = e.target.checked; })} /></td>
                          <td><Txt area v={k.hint} set={(v) => set((o) => { o.hint = v; })} /></td>
                          <td><Del on={() => edit((x) => { x.criteria.splice(i, 1); })} /></td>
                        </tr>
                      );
                    })}
                    <tr><td colSpan={10}><button type="button" className="btn btn-sm" onClick={() => edit((x) => {
                      const last = x.criteria.map((k, i) => ({ k, i })).filter((o) => o.k.group === g.code).pop();
                      x.criteria.splice(last ? last.i + 1 : x.criteria.length, 0, blank(g.code));
                    })}>+ Thêm tiêu chí nhóm {g.code}</button></td></tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <section className="card space-y-2">
          <h2 className="!mb-0">Xếp loại</h2>
          <table className="tbl text-sm"><thead><tr><th>Xếp loại</th><th>Điểm từ</th><th /></tr></thead>
            <tbody>
              {c.grading.map((g, i) => (
                <tr key={i}><td><Txt v={g.label} set={(v) => edit((x) => { x.grading[i].label = v; })} /></td><td><Num v={g.min} set={(n) => edit((x) => { x.grading[i].min = n as number; })} /></td><td><Del on={() => edit((x) => { x.grading.splice(i, 1); })} /></td></tr>
              ))}
              <tr><td colSpan={3}><button type="button" className="btn btn-sm" onClick={() => edit((x) => { x.grading.push({ label: "", min: 0 }); })}>+ Thêm mức</button> <span className="ml-2 text-xs text-slate-500">Dưới mức thấp nhất: <Txt v={c.fallback} w="w-40" set={(v) => edit((x) => { x.fallback = v; })} /></span></td></tr>
            </tbody>
          </table>
        </section>
        <section className="card space-y-2">
          <h2 className="!mb-0">Hệ số K (quy mô hợp đồng)</h2>
          <table className="tbl text-sm"><thead><tr><th>Quy mô</th><th>Giá trị HĐ từ (tỷ)</th><th>K</th><th /></tr></thead>
            <tbody>
              {c.kTiers.map((k, i) => (
                <tr key={i}><td><Txt v={k.label} set={(v) => edit((x) => { x.kTiers[i].label = v; })} /></td><td><Num v={k.min} w="w-24" set={(n) => edit((x) => { x.kTiers[i].min = n as number; })} /></td><td><Num v={k.k} w="w-16" set={(n) => edit((x) => { x.kTiers[i].k = n as number; })} /></td><td><Del on={() => edit((x) => { x.kTiers.splice(i, 1); })} /></td></tr>
              ))}
              <tr><td colSpan={4}><button type="button" className="btn btn-sm" onClick={() => edit((x) => { x.kTiers.push({ label: "", min: 0, k: 1, exclusive: false }); })}>+ Thêm mức</button></td></tr>
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}

function BlockForm({ c, edit, methods, groups, params, pct, unit, setUnit }: { c: BlockKpiConfig; edit: Edit; methods: Record<string, string>; groups: Record<string, string>; params: [string, string][]; pct: string[]; unit: number; setUnit: (n: number) => void }) {
  const u = c.units[Math.min(unit, c.units.length - 1)];
  const ui = c.units.indexOf(u);
  const psum = c.parts.reduce((s, x) => s + (x.weight ?? 0), 0);
  const wsum = u.criteria.reduce((s, x) => s + (x.weight ?? 0), 0);
  const blank = (): BlockCriterion => ({ code: "", part: 2, group: "AT", name: "", unit: "Lần", normText: null, norm: 0, weight: 1, method: "BT", pct: false, rule: "", hint: null });
  const numParams = params.filter(([k]) => !k.startsWith("label."));
  return (
    <>
      <section className="card space-y-2">
        <h2 className="!mb-0">Thông số chung</h2>
        <div className="grid gap-x-6 gap-y-1 text-sm md:grid-cols-2">
          {numParams.map(([k, d]) => (
            <label key={k} className="flex items-center justify-between gap-2 border-b border-dashed py-0.5"><span>{d}</span>
              <Num v={(c.params as unknown as Record<string, number | undefined>)[k]} pct={pct.includes(k)} allowNull={["version", "khBuoc", "gtHet", "bcTot", "tlMin"].includes(k)}
                set={(n) => edit((x) => { const pp = x.params as unknown as Record<string, number | undefined>; if (n === null) delete pp[k]; else pp[k] = n; })} /></label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1"><b className="text-sm">Phần</b><Sum have={psum} need={100} label="Tổng trọng số" /></div>
        <div className="flex flex-wrap gap-4 text-sm">
          {c.parts.map((x, i) => (
            <span key={i} className="inline-flex items-center gap-1">TC{x.no} <Txt v={x.name} w="w-56" set={(v) => edit((y) => { y.parts[i].name = v; })} /> <Num v={x.weight} w="w-16" set={(n) => edit((y) => { y.parts[i].weight = n as number; })} /></span>
          ))}
        </div>
      </section>

      <section className="card space-y-2">
        <div className="flex flex-wrap gap-1">
          {c.units.map((x, i) => <button key={i} type="button" className={`btn btn-sm ${i === ui ? "btn-primary" : ""}`} onClick={() => setUnit(i)}>{x.name}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="!mb-0">{u.name}</h2><Sum have={wsum} need={100} label="Tổng trọng số" />
          {c.parts.map((pt) => <Sum key={pt.no} have={u.criteria.filter((x) => x.part === pt.no).reduce((s, x) => s + (x.weight ?? 0), 0)} need={pt.weight} label={`TC${pt.no}`} />)}
        </div>
        <div className="tbl-wrap">
          <table className="tbl text-sm">
            <thead><tr><th className="min-w-[4rem]">Mã</th><th className="w-14">Phần</th><th className="w-28">Nhóm</th><th className="min-w-[18rem]">Nội dung tiêu chí</th><th className="min-w-[4.5rem]">ĐVT</th><th className="w-32">Định mức hiển thị</th><th className="w-28">Định mức tính</th><th className="w-16">Trọng số</th><th className="min-w-[10rem]">Cách tính</th><th className="min-w-[14rem]">Hướng dẫn nhập</th><th className="w-10" /></tr></thead>
            <tbody>
              {u.criteria.map((k, i) => {
                const set = (f: (o: BlockCriterion) => void) => edit((x) => f(x.units[ui].criteria[i]));
                return (
                  <tr key={i}>
                    <td><Txt v={k.code} set={(v) => set((o) => { o.code = v; })} /></td>
                    <td><select className="input !px-1 !py-1" value={k.part} onChange={(e) => set((o) => { o.part = Number(e.target.value); })}>{c.parts.map((pt) => <option key={pt.no} value={pt.no}>{pt.no}</option>)}</select></td>
                    <td><select className="input !px-1 !py-1 text-xs" value={k.group} onChange={(e) => set((o) => { o.group = e.target.value as BlockCriterion["group"]; })}>{Object.entries(groups).map(([g, d]) => <option key={g} value={g}>{d}</option>)}</select></td>
                    <td><Txt area v={k.name} set={(v) => set((o) => { o.name = v; })} /></td>
                    <td><Txt v={k.unit} set={(v) => set((o) => { o.unit = v; })} /></td>
                    <td><Txt v={k.normText} set={(v) => set((o) => { o.normText = v || null; })} /></td>
                    <td><Num v={k.norm} pct={k.pct} allowNull set={(n) => set((o) => { o.norm = n; })} /></td>
                    <td><Num v={k.weight} w="w-14" set={(n) => set((o) => { o.weight = n as number; })} /></td>
                    <td><select className="input !px-1 !py-1 text-xs" value={k.method} title={methods[k.method]} onChange={(e) => set((o) => {
                      const m = e.target.value as BlockCriterion["method"]; o.method = m;
                      o.pct = ["TT", "KT1", "TN", "KHT"].includes(m);
                      if (m === "KT1" && !o.gang) o.gang = { name: "Số mốc đường găng bị trễ", unit: "Mốc", hint: null };
                      if (m === "KHT" && !o.kht) o.kht = { a: { name: "Số dự án có mốc kế hoạch", unit: "Dự án", hint: null }, b: { name: "Số dự án đúng hạn", unit: "Dự án", hint: null } };
                      if (m !== "KT1") delete o.gang; if (m !== "KHT") delete o.kht;
                      if (["KH", "BC"].includes(m)) o.norm = null; if (m === "D2") o.norm = 0; if (m === "KHT") o.norm = 1;
                    })}>{Object.entries(methods).map(([m, d]) => <option key={m} value={m}>{m} – {d.length > 40 ? d.slice(0, 40) + "…" : d}</option>)}</select></td>
                    <td><Txt area v={k.hint} set={(v) => set((o) => { o.hint = v || null; })} /></td>
                    <td><Del on={() => edit((x) => { x.units[ui].criteria.splice(i, 1); })} /></td>
                  </tr>
                );
              })}
              <tr><td colSpan={11}><button type="button" className="btn btn-sm" onClick={() => edit((x) => { x.units[ui].criteria.push(blank()); })}>+ Thêm tiêu chí</button></td></tr>
            </tbody>
          </table>
        </div>
        <h3 className="!mb-0 text-sm font-semibold">Điều kiện khống chế {u.dkkc.length ? "" : <span className="font-normal text-slate-500">(không áp dụng)</span>}</h3>
        <table className="tbl text-sm">
          <tbody>
            {u.dkkc.map((d, i) => (
              <tr key={i}><td className="w-20"><Txt v={d.code} set={(v) => edit((x) => { x.units[ui].dkkc[i].code = v; })} /></td><td><Txt v={d.text} set={(v) => edit((x) => { x.units[ui].dkkc[i].text = v; })} /></td><td className="w-10"><Del on={() => edit((x) => { x.units[ui].dkkc.splice(i, 1); })} /></td></tr>
            ))}
            <tr><td colSpan={3}><button type="button" className="btn btn-sm" onClick={() => edit((x) => { x.units[ui].dkkc.push({ code: "", text: "", hint: null }); })}>+ Thêm điều kiện</button></td></tr>
          </tbody>
        </table>
      </section>
    </>
  );
}

/** V18 / V20: thang điểm Tiêu chí 01 (tỷ lệ thực hiện / kế hoạch) và Tiêu chí 02 (biên bản phạt), hệ số K tối đa */
function V18Bands({ c, edit }: { c: SiteKpiConfig; edit: Edit }) {
  const v = c.v18!;
  type V = NonNullable<SiteKpiConfig["v18"]>;
  const ed = (f: (x: V) => void) => edit((x) => { f(x.v18!); });
  const band = <K extends "tc1Bands" | "b24" | "b25">(key: K, edge: "min" | "max", label: string, hint: string) => (
    <div className="space-y-1">
      <div className="text-sm font-semibold">{label}</div>
      <div className="text-xs text-slate-500">{hint}</div>
      <table className="tbl text-sm"><thead><tr><th>{edge === "min" ? "Từ (≥)" : "Đến (≤)"}</th><th>Điểm</th><th className="w-10" /></tr></thead><tbody>
        {(v[key] as { min?: number; max?: number; score: number }[]).map((b, i) => (
          <tr key={i}>
            <td><Num pct w="w-20" v={(b as Record<string, number>)[edge]} set={(n) => ed((x) => { ((x[key] as Record<string, number>[])[i])[edge] = n as number; })} /></td>
            <td><Num w="w-16" v={b.score} set={(n) => ed((x) => { (x[key] as { score: number }[])[i].score = n as number; })} /></td>
            <td>{v[key].length > 1 && <Del on={() => ed((x) => { (x[key] as unknown[]).splice(i, 1); })} />}</td>
          </tr>
        ))}
        <tr><td colSpan={3}><button type="button" className="btn btn-sm" onClick={() => ed((x) => { (x[key] as Record<string, number>[]).push({ [edge]: 0, score: 0 }); })}>+ Thêm mức</button></td></tr>
      </tbody></table>
    </div>
  );
  return (
    <section className="card space-y-3">
      <div><h2 className="!mb-0">Thang điểm Tiêu chí 01 / 02 & hệ số</h2><p className="text-xs text-slate-500">Các mức tự sắp xếp khi tính; tỷ lệ gõ số %, vd 95 = 95%.</p></div>
      <div className="grid gap-4 lg:grid-cols-3">
        {band("tc1Bands", "min", "TC1 – Tỷ lệ sản lượng thực hiện / kế hoạch", v.tc1Points ? `Tỷ lệ đạt mốc nào → điểm mốc đó (điểm thẳng, tối đa ${c.weights.tc1} = tỷ trọng TC1).` : "Tỷ lệ đạt mức nào → điểm mức đó (thang 100).")}
        {band("b24", "max", `TC2 – Mục 2.4 tỷ lệ phạt chưa khắc phục / sản lượng`, `Tỷ lệ ≤ mức → điểm; vượt mức cao nhất → ${v.over24} điểm.`)}
        {band("b25", "min", "TC2 – Mục 2.5 tỷ lệ đã khắc phục", "Tỷ lệ khắc phục ≥ mức → điểm.")}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label>TC1 cộng khi giải trình Phù hợp <Num pct v={v.tc1Bonus} set={(n) => ed((x) => { x.tc1Bonus = n as number; })} /></label>
        <label>2.4 vượt mức cao nhất (điểm) <Num v={v.over24} set={(n) => ed((x) => { x.over24 = n as number; })} /></label>
        <label>2.5 có khắc phục nhưng dưới mức thấp nhất <Num v={v.partial25} set={(n) => ed((x) => { x.partial25 = n as number; })} /></label>
        <label>2.5 chưa khắc phục (điểm) <Num v={v.zero25} set={(n) => ed((x) => { x.zero25 = n as number; })} /></label>
        <label>2.6 giải trình trễ (× điểm TC2) <Num pct v={v.lateFactor} set={(n) => ed((x) => { x.lateFactor = n as number; })} /></label>
        <label>TC3 tỷ lệ dưới mức này = 0 điểm <Num pct v={v.tlMin} set={(n) => ed((x) => { x.tlMin = n as number; })} /></label>
        <label>Hệ số K tối đa <Num v={v.kMax} set={(n) => ed((x) => { x.kMax = n as number; })} /></label>
      </div>
    </section>
  );
}
