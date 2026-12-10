"use client";
import { useEffect, useRef, useState } from "react";

/** ISO yyyy-mm-dd ⇄ dd/mm/yyyy */
const toVn = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
function toIso(vn: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(vn.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null; // 31/02 → sai
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
/** Tự thêm dấu "/" khi gõ: 10122026 → 10/12/2026; vẫn nhận gõ tay 1/2/2026 */
function mask(raw: string) {
  const max = [2, 2, 4];
  const seg = ["", "", ""];
  let i = 0;
  for (const ch of raw) {
    if (i > 2) break;
    if (ch === "/") { if (seg[i]) i++; continue; }
    if (!/\d/.test(ch)) continue;
    if (seg[i].length >= max[i]) { if (i === 2) break; i++; }
    seg[i] += ch;
  }
  const out = seg[0] + (seg[1] || raw.trimEnd().endsWith("/") && seg[0].length && !seg[1] ? "/" + seg[1] : "") + (seg[2] || (seg[1] && raw.trimEnd().endsWith("/") && !seg[2]) ? "/" + seg[2] : "");
  return out;
}

/**
 * Ô ngày LUÔN hiện dd/mm/yyyy (không phụ thuộc ngôn ngữ trình duyệt/máy).
 * Giá trị trao đổi vẫn là yyyy-mm-dd. Gõ tay (tự thêm “/”) hoặc bấm biểu tượng lịch để chọn.
 */
export function DateInput({ value, onChange, disabled, required, id, className = "" }: { value: string; onChange: (iso: string) => void; disabled?: boolean; required?: boolean; id?: string; className?: string }) {
  const [text, setText] = useState(toVn(value));
  const [bad, setBad] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => { setText(toVn(value)); setBad(false); }, [value]);
  const commit = (t: string) => {
    if (!t.trim()) { setBad(false); onChange(""); return; }
    const iso = toIso(t);
    setBad(!iso && t.length >= 10);
    if (iso) onChange(iso);
  };
  return (
    <div className={`relative flex items-center ${className}`}>
      <input id={id} className={`input pr-10 tabular-nums ${bad ? "!border-red-400" : ""}`} inputMode="numeric" placeholder="dd/mm/yyyy" value={text} disabled={disabled} required={required}
        aria-invalid={bad || undefined} title={bad ? "Ngày không hợp lệ — nhập dạng dd/mm/yyyy" : undefined}
        onChange={(e) => { const t = mask(e.target.value); setText(t); commit(t); }}
        onBlur={() => { if (text && !toIso(text)) { setBad(true); } }} />
      <button type="button" className="absolute right-1.5 rounded-md p-1.5 text-slate-500 hover:bg-[var(--shell-hover)] disabled:opacity-40" disabled={disabled} aria-label="Chọn ngày trên lịch" tabIndex={-1}
        onClick={() => { const el = pick.current; if (!el) return; try { el.showPicker(); } catch { el.focus(); el.click(); } }}>
        <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><rect x="3" y="4.5" width="18" height="16" rx="2" /><path d="M3 9.5h18M8 3v3M16 3v3" /></svg>
      </button>
      {/* lịch chọn ngày của trình duyệt (ẩn) — chỉ dùng để mở bảng lịch */}
      <input ref={pick} type="date" tabIndex={-1} aria-hidden className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
