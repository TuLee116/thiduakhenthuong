"use client";
import { uiConfirm, uiAlert } from "@/components/dialog";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import type { BchConfig, BchCriterion } from "@/server/kpi/bch-kpi";

const M_B5: Record<string, string> = { LOI: "Đếm lỗi theo định mức", NT: "Lỗi nghiêm trọng (0 vụ đủ điểm)", TTP: "Tỷ lệ ≥ mục tiêu (dưới 70% = 0)", KH: "Theo kế hoạch / chỉ số giao", DTCP: "DT–CP so với TĐ2", TN: "Tỷ lệ ≤ mục tiêu (về 0 tại mốc 0 điểm)", DAT: "Đạt / Không đạt" };
const M_B4: Record<string, string> = { COUNT: "Đếm lỗi theo định mức", ZERO: "Lỗi nghiêm trọng", RATIO: "Tỷ lệ / sản lượng ≥ mục tiêu", DOWN: "Càng thấp càng tốt", PASS: "Đạt / Không đạt" };
const GROUPS = { I: "An toàn", II: "Chất lượng", III: "Tiến độ", IV: "Hiệu quả" } as const;
type Check = { ok: boolean; issues: string[]; changes: string[] };
const num = (s: string) => { const t = s.trim().replace(",", "."); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };

export function BchEditor({ baseId, baseName, initial }: { baseId: string; baseName: string; initial: BchConfig }) {
  const router = useRouter();
  const [cfg, setCfg] = useState<BchConfig>(initial);
  const [no, setNo] = useState(initial.titles[0]?.no ?? 1);
  const [chk, setChk] = useState<Check | null>(null);
  const [name, setName] = useState(`${baseName} – sửa ${new Date().toLocaleDateString("vi-VN")}`);
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const methods = cfg.formula === "B5" ? M_B5 : M_B4;
  const t = cfg.titles.find((x) => x.no === no)!;
  const edit = (fn: (c: BchConfig) => void) => setCfg((c) => { const x = structuredClone(c); fn(x); return x; });
  const editC = (i: number, patch: Partial<BchCriterion>) => edit((c) => { const tt = c.titles.find((x) => x.no === no)!; tt.criteria[i] = { ...tt.criteria[i], ...patch }; });
  useEffect(() => {
    const h = setTimeout(async () => {
      try { setChk(await api<Check>("/api/admin/criteria/kpi-templates/bch-direct", { body: { baseId, config: cfg, dryRun: true } })); setErr(null); } catch (e) { setErr(e as ApiError); }
    }, 400);
    return () => clearTimeout(h);
  }, [cfg, baseId]);
  const save = async () => {
    if (!await uiConfirm(`Ghi phiên bản mới “${name}” (${chk?.changes.length ?? 0} thay đổi)?`)) return;
    setBusy(true); setErr(null);
    try {
      const r = await api<{ code: string; moved: number }>("/api/admin/criteria/kpi-templates/bch-direct", { body: { baseId, config: cfg, name, replace } });
      await uiAlert(`Đã ghi phiên bản ${r.code}.${r.moved ? ` ${r.moved} đợt đang soạn thảo đã chuyển sang bản mới.` : ""}`);
      router.push("/quan-tri/tieu-chi/mau-kpi");
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const sum = t.criteria.reduce((a, c) => a + c.weight, 0);
  const pct = (c: BchCriterion) => c.unit === "%";
  return (
    <div className="grid gap-4 lg:grid-cols-[250px_1fr]">
      <nav className="card max-h-[75vh] space-y-0.5 self-start overflow-auto p-2 text-sm" aria-label="Chức danh">
        {cfg.titles.map((x) => {
          const w = Math.round(x.criteria.reduce((a, c) => a + c.weight, 0) * 100) / 100;
          return <button key={x.no} type="button" onClick={() => setNo(x.no)} className={`block w-full rounded px-2 py-1 text-left ${x.no === no ? "bg-blue-50 font-semibold text-blue-800" : "hover:bg-slate-50"}`}>
            {String(x.no).padStart(2, "0")}. {x.name} <span className={`text-xs ${w === 100 ? "text-slate-500" : "font-bold text-red-600"}`}>· {w}</span></button>;
        })}
      </nav>
      <section className="card min-w-0 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="!mb-0">{String(t.no).padStart(2, "0")}. {t.name} <span className="text-sm font-normal text-slate-500">· Cấp {t.grade}</span></h2>
          <span className={`text-sm font-semibold ${Math.abs(sum - 100) < 1e-9 ? "text-emerald-700" : "text-red-600"}`}>Tổng trọng số: {Math.round(sum * 100) / 100} / 100</span>
        </div>
        <div className="tbl-wrap"><table className="tbl text-sm" style={{ minWidth: "78rem" }}>
          <thead><tr><th className="w-12">STT</th><th className="w-24">Nhóm</th><th>Nội dung tiêu chí</th><th className="w-24">ĐVT</th><th className="w-28">Định mức / mục tiêu</th><th className="w-20">Trọng số</th><th className="w-48">Cách tính</th><th className="w-24">Mốc 0 điểm / tối đa</th><th className="w-14">N/A</th><th>Hướng dẫn</th><th /></tr></thead>
          <tbody>{t.criteria.map((c, i) => (
            <tr key={i}>
              <td><input className="input !w-12 !px-1 !py-1" value={c.no} onChange={(e) => editC(i, { no: Math.max(1, Math.round(num(e.target.value) ?? c.no)) })} /></td>
              <td><select className="input !py-1" value={c.group} onChange={(e) => editC(i, { group: e.target.value as BchCriterion["group"] })}>{Object.entries(GROUPS).map(([k, v]) => <option key={k} value={k}>{k}. {v}</option>)}</select></td>
              <td><textarea className="input !py-1 text-sm" rows={2} value={c.name} onChange={(e) => editC(i, { name: e.target.value })} /></td>
              <td><input className="input !py-1" value={c.unit ?? ""} onChange={(e) => editC(i, { unit: e.target.value || null })} /></td>
              <td>{c.normPerProject !== undefined
                ? <label className="flex items-center gap-1"><input className="input !w-16 !py-1" value={c.normPerProject} onChange={(e) => editC(i, { normPerProject: num(e.target.value) ?? 0 })} /><span className="text-xs">/dự án</span></label>
                : c.method === "KH" ? <span className="text-xs text-slate-500">nhập trên phiếu</span>
                : c.method === "DAT" || c.method === "PASS" ? <span className="text-xs">Đạt</span>
                : <label className="flex items-center gap-1"><input className="input !w-20 !py-1" value={typeof c.norm === "number" ? (pct(c) ? Math.round(c.norm * 1e6) / 1e4 : c.norm) : ""} onChange={(e) => { const n = num(e.target.value); editC(i, { norm: n === null ? null : pct(c) ? n / 100 : n }); }} />{pct(c) && <span className="text-xs">%</span>}</label>}</td>
              <td><input className="input !w-16 !py-1" value={c.weight} onChange={(e) => editC(i, { weight: num(e.target.value) ?? 0 })} /></td>
              <td><select className="input !py-1 text-xs" value={c.method} onChange={(e) => editC(i, { method: e.target.value as BchCriterion["method"] })}>{Object.entries(methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
              <td>{c.method === "TN" || c.method === "DTCP" || c.method === "DOWN"
                ? <label className="flex items-center gap-1"><input className="input !w-16 !py-1" value={c.zeroAt === undefined ? "" : pct(c) ? Math.round(c.zeroAt * 1e6) / 1e4 : c.zeroAt} onChange={(e) => { const n = num(e.target.value); editC(i, { zeroAt: n === null ? undefined : pct(c) ? n / 100 : n }); }} />{pct(c) && <span className="text-xs">%</span>}</label>
                : <span className="text-xs text-slate-400">—</span>}</td>
              <td className="text-center"><input type="checkbox" checked={c.allowNa} onChange={(e) => editC(i, { allowNa: e.target.checked })} aria-label="Cho phép Không áp dụng" /></td>
              <td><textarea className="input !py-1 text-xs" rows={2} value={c.hint ?? ""} onChange={(e) => editC(i, { hint: e.target.value || undefined })} /></td>
              <td><button type="button" className="btn btn-sm text-red-700" title="Bỏ tiêu chí" onClick={() => edit((x) => { x.titles.find((y) => y.no === no)!.criteria.splice(i, 1); })}>✕</button></td>
            </tr>
          ))}</tbody>
        </table></div>
        <button type="button" className="btn btn-sm" onClick={() => edit((x) => { const tt = x.titles.find((y) => y.no === no)!; tt.criteria.push({ no: Math.max(0, ...tt.criteria.map((c) => c.no)) + 1, group: "IV", name: "", unit: "Lần", norm: 1, weight: 0, method: cfg.formula === "B5" ? "LOI" : "COUNT", allowNa: false }); })}>+ Thêm tiêu chí</button>
        <div className="space-y-2 border-t border-[var(--shell-line)] pt-3">
          {chk && (chk.ok ? <div className="ok text-sm">✓ Hợp lệ · {chk.changes.length} thay đổi so với bản gốc</div> : <div className="err text-sm">Còn lỗi: <ul className="ml-5 list-disc">{chk.issues.map((x, k) => <li key={k}>{x}</li>)}</ul></div>)}
          {chk && chk.changes.length > 0 && <details><summary className="cursor-pointer text-sm font-semibold">Danh sách thay đổi ({chk.changes.length})</summary><ol className="ml-6 list-decimal text-xs">{chk.changes.map((c, k) => <li key={k} className="break-words">{c}</li>)}</ol></details>}
          <ErrorBox error={err} />
          <div className="flex flex-wrap items-center gap-3">
            <input className="input !w-96" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên phiên bản mới" />
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />Thay bản gốc (ẩn bản gốc; đợt soạn thảo đang dùng chuyển sang bản mới; giữ mặc định)</label>
            <button type="button" className="btn btn-primary" disabled={busy || !chk?.ok || !chk.changes.length || !name.trim()} onClick={save}>Lưu phiên bản mới</button>
          </div>
        </div>
      </section>
    </div>
  );
}
