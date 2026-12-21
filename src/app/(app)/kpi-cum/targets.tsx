"use client";
/**
 * THÔNG TIN CỤM CÔNG TRÌNH (BKS thiết lập) — như sheet "4. Thông tin cụm công trình" của file KPI cụm:
 * số công trình, giá trị HĐ, kế hoạch SL cam kết / không ký, SL hoàn thành, DT theo SL hồ sơ, biên bản phạt, giải trình, nhận xét.
 * Phiếu cụm tự lấy và khoá các ô này; Cấp 1 chỉ nhập 2.6, Tiêu chí 03 và diễn giải.
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorBox, type ApiError } from "@/components/client";
import { TargetsSample } from "./targets-sample";

const NUMS = [
  ["contractCount", "Số CT", "A.4"], ["contractValue", "Giá trị HĐ", "A.5"], ["plan", "KH cam kết", "1.1"],
  ["actualSL", "SL hoàn thành", "1.2"], ["docValue", "DT SL hồ sơ", "IV.5"], ["penalty", "Tổng phạt", "2.2"], ["unresolved", "Phạt chưa KP", "2.3"],
] as const;
type NumKey = (typeof NUMS)[number][0];
type Target = { [K in NumKey]: number | null } & { noCommit: boolean; explain: string | null; note: string | null };
type Row = { sheetId: string; code: string; name: string; status: string; locked: boolean; target: Target | null; bch: unknown };
type Form = { [K in NumKey]: string } & { noCommit: boolean; explain: string; note: string };

const toTxt = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v).replace(".", ","));
/** Có dấu phẩy: phẩy = thập phân, chấm = phân nghìn (1.950,5); không có phẩy: chấm = thập phân */
const toNum = (s: string) => { let t = s.trim().replace(/\s/g, ""); if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : NaN; };
const formOf = (t: Target | null): Form => ({
  ...(Object.fromEntries(NUMS.map(([k]) => [k, toTxt(t?.[k])])) as { [K in NumKey]: string }),
  noCommit: !!t?.noCommit, explain: t?.explain ?? "", note: t?.note ?? "",
});

export function TargetPanel({ periodId, periodName, rows }: { periodId: string; periodName: string; rows: Row[] }) {
  const router = useRouter();
  const init = useMemo(() => Object.fromEntries(rows.map((r) => [r.sheetId, formOf(r.target)])), [rows]);
  const [f, setF] = useState<Record<string, Form>>(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | Error | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);
  const set = (id: string, v: Partial<Form>) => { setF((x) => ({ ...x, [id]: { ...x[id], ...v } })); setMsg(null); };
  const bad = (id: string, k: NumKey) => Number.isNaN(toNum(f[id][k]));
  const anyBad = rows.some((r) => NUMS.some(([k]) => bad(r.sheetId, k)));
  const filled = (r: Row) => !!r.target && NUMS.filter(([k]) => k !== "docValue").every(([k]) => k === "plan" ? r.target!.noCommit || r.target!.plan !== null : r.target![k] !== null);
  const done = rows.filter(filled).length;
  const [warn, setWarn] = useState<string[]>([]);
  /** Đọc file Excel đã điền → đổ vào bảng (chưa ghi; xem lại rồi bấm Lưu) */
  async function importFile(file: File) {
    setBusy(true); setErr(null); setMsg(null); setWarn([]);
    try {
      const form = new FormData(); form.append("file", file); form.append("periodId", periodId);
      const res = await api<{ rows: Record<string, Partial<Target>>; read: number; warnings: string[] }>("/api/kpi-cum/muc-tieu/excel", { form });
      setF((x) => {
        const n = { ...x };
        for (const [id, t] of Object.entries(res.rows)) if (n[id]) n[id] = formOf({ ...(Object.fromEntries(NUMS.map(([k]) => [k, null])) as unknown as Target), noCommit: false, explain: null, note: null, ...t } as Target);
        return n;
      });
      setWarn(res.warnings);
      setMsg(`Đã đọc ${res.read} cụm từ file — xem lại các ô vàng rồi bấm “Lưu thông tin cụm”.`);
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function save() {
    if (anyBad) { setErr(new Error("Có ô số không hợp lệ (tô đỏ).")); return; }
    setBusy(true); setErr(null);
    try {
      const body = rows.filter((x) => !x.locked).map((x) => {
        const v = f[x.sheetId];
        const nums = Object.fromEntries(NUMS.map(([k]) => [k, k === "contractCount" ? (toNum(v[k]) === null ? null : Math.round(toNum(v[k])!)) : toNum(v[k])]));
        return { sheetId: x.sheetId, ...nums, plan: v.noCommit ? null : nums.plan, noCommit: v.noCommit, explain: v.explain || null, note: v.note.trim() || null };
      });
      const r = await api<{ changed: number }>("/api/kpi-cum/muc-tieu", { method: "PUT", body: { periodId, rows: body } });
      setMsg(`Đã lưu thông tin ${r.changed} cụm.`); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  return (
    <details className="crit-card lim-card" open={done < rows.length}>
      <summary className="crit-head !mb-0 cursor-pointer">
        <div className="min-w-0">
          <h2 className="crit-title">Thông tin cụm công trình (BKS thiết lập) · {periodName}</h2>
          <span className="crit-sub">Như sheet “4. Thông tin cụm công trình” — phiếu cụm tự lấy và khoá các ô này; Cấp 1 chỉ nhập 2.6, Tiêu chí 03 và diễn giải · đã đủ {done}/{rows.length} cụm</span>
        </div>
      </summary>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[var(--shell-line)] bg-[color-mix(in_srgb,#3b82f6_6%,transparent)] px-3 py-2 text-xs">
        <span><b>Đơn vị tiền: tỷ đồng (VNĐ)</b> — như file mẫu</span>
        <span>Nhập số, dấu phẩy là thập phân: <code>343,12</code> = 343,12 tỷ = 343.120.000.000 đ</span>
        <span>Phạt nhỏ: <code>0,63</code> = 630 triệu đồng</span>
        <span>Ô vàng trống = chưa có số liệu</span>
        <TargetsSample />
      </div>
      <div className="tbl-wrap mt-2"><table className="xl xl-tg">
        <colgroup><col style={{ width: "2.2rem" }} /><col style={{ width: "15rem" }} />{NUMS.map(([k]) => <col key={k} style={{ width: k === "contractCount" ? "4.5rem" : "6.6rem" }} />)}<col style={{ width: "4rem" }} /><col style={{ width: "8.5rem" }} /><col style={{ width: "13rem" }} /></colgroup>
        <thead>
          <tr>
            <th className="xl-n" /><th className="text-left">Cụm công trình</th>
            {NUMS.map(([k, l, c]) => <th key={k} title={`Mục ${c}`}>{l}<span className="th-sub">{c} · {k === "contractCount" ? "công trình" : "tỷ đồng"}</span></th>)}
            <th title="Không ký cam kết sản lượng">Không ký<span className="th-sub">1.1</span></th><th>Giải trình<span className="th-sub">1.4</span></th><th>Nhận xét BKS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const v = f[r.sheetId];
            return (
              <tr key={r.sheetId} className={r.locked ? "xl-lock" : ""}>
                <td className="xl-n">{i + 1}</td>
                <td className="xl-name" title={`${r.code} · ${r.name}`}><b>{r.code}</b> <span>{r.name}</span>{r.locked ? " · đã chốt" : ""}</td>
                {NUMS.map(([k]) => (
                  <td key={k} className="xl-c"><input className={`xl-in ${bad(r.sheetId, k) ? "xl-in--bad" : ""}`} inputMode="decimal" disabled={r.locked || (k === "plan" && v.noCommit)}
                    value={k === "plan" && v.noCommit ? "" : v[k]} placeholder={k === "plan" && v.noCommit ? "Không ký" : ""} onChange={(e) => set(r.sheetId, { [k]: e.target.value } as Partial<Form>)} aria-label={`${k} ${r.code}`} /></td>
                ))}
                <td className="xl-c text-center"><input type="checkbox" disabled={r.locked} checked={v.noCommit} onChange={(e) => set(r.sheetId, { noCommit: e.target.checked })} aria-label={`Không ký cam kết ${r.code}`} /></td>
                <td className="xl-c"><select className="xl-in" disabled={r.locked} value={v.explain} onChange={(e) => set(r.sheetId, { explain: e.target.value })} aria-label={`Giải trình ${r.code}`}>
                  <option value=""></option><option>Phù hợp</option><option>Không phù hợp</option><option>Chưa có</option>
                </select></td>
                <td className="xl-c"><input className="xl-in xl-in--txt" disabled={r.locked} maxLength={500} value={v.note} onChange={(e) => set(r.sheetId, { note: e.target.value })} aria-label={`Nhận xét ${r.code}`} /></td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <p className="mt-2 text-xs text-[var(--shell-muted)]">Đơn vị tỷ đồng (gõ dấu phẩy cho số lẻ, vd 137,95). Ô để trống = chưa có số liệu, phiếu hiện “Chờ BKS nhập”. Giải trình 1.4 chỉ cần khi tỷ lệ thực hiện dưới 100%.</p>
      {warn.length > 0 && <div className="warn mt-2 text-xs">{warn.slice(0, 8).join(" · ")}{warn.length > 8 ? ` … (+${warn.length - 8})` : ""}</div>}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <a className="btn btn-sm no-underline" href={`/api/kpi-cum/muc-tieu/excel?periodId=${periodId}`}>⬇ Xuất Excel</a>
        <label className={`btn btn-sm cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>⬆ Nhập từ Excel
          <input type="file" accept=".xlsx" className="sr-only" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void importFile(file); }} />
        </label>
        <span className="mr-auto text-xs text-[var(--shell-muted)]">Xuất file → điền ô vàng (tỷ đồng) → nhập lại → kiểm tra → Lưu</span>
        <ErrorBox error={err} />
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
        <button type="button" className="btn btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? "Đang lưu…" : "Lưu thông tin cụm"}</button>
      </div>
    </details>
  );
}
