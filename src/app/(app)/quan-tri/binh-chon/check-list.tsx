"use client";

type Opt = { id: string; label: string; n: number };

/** Danh sách chọn nhiều (ngạch/chức vụ người bầu) */
export function CheckList({ title, opts, value, onChange, disabled, unit = " người" }: { title: string; opts: Opt[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean; unit?: string }) {
  return (
    <div>
      <div className="label">{title} <span className="text-slate-400">({value.length} đã chọn)</span></div>
      <div className="grid max-h-64 grid-cols-1 gap-0.5 overflow-auto rounded border border-slate-200 p-1 text-sm sm:grid-cols-2">
        {opts.map((o) => (
          <label key={o.id} className="flex items-center gap-1.5 rounded px-1 hover:bg-slate-50">
            <input type="checkbox" disabled={disabled} checked={value.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />
            <span className="flex-1">{o.label}</span>
            {unit && <span className="text-xs text-slate-400">{o.n}{unit}</span>}
          </label>
        ))}
        {!opts.length && <span className="muted p-1">Chưa có danh mục.</span>}
      </div>
    </div>
  );
}
