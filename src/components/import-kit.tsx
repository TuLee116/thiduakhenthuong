"use client";
/**
 * Bộ khung dùng chung cho các trang NHẬP DỮ LIỆU (Excel): gọn, cùng một kiểu trên toàn hệ thống.
 *  - Panel: tiêu đề + 1 dòng mô tả + nội dung + "Hướng dẫn chi tiết" thu gọn.
 *  - Steps: các bước đánh số (Tải mẫu → Chọn file → Xem trước → Ghi).
 *  - FilePick: nút chọn file .xlsx (hiện tên file đang dùng; chọn lại cùng file vẫn đọc lại).
 *  - Stats: các ô số liệu kết quả xem trước.
 */
import type { ReactNode } from "react";

export function Panel({ title, lead, children, help, aside }: { title: ReactNode; lead?: ReactNode; children?: ReactNode; help?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="ik-panel">
      <header className="ik-head">
        <div className="min-w-0">
          <h2 className="ik-title">{title}</h2>
          {lead && <p className="ik-lead">{lead}</p>}
        </div>
        {aside && <div className="ik-aside">{aside}</div>}
      </header>
      {children}
      {help && (
        <details className="ik-help">
          <summary>Hướng dẫn chi tiết</summary>
          <div className="ik-help-body">{help}</div>
        </details>
      )}
    </section>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="ik-steps">{children}</ol>;
}
export function Step({ n, title, hint, children, done }: { n: number | string; title: ReactNode; hint?: ReactNode; children?: ReactNode; done?: boolean }) {
  return (
    <li className={`ik-step ${done ? "is-done" : ""}`}>
      <span className="ik-n" aria-hidden>{done ? "✓" : n}</span>
      <div className="min-w-0 flex-1">
        <div className="ik-step-t">{title}</div>
        {hint && <div className="ik-step-h">{hint}</div>}
        {children && <div className="ik-step-c">{children}</div>}
      </div>
    </li>
  );
}

export function FilePick({ onFile, disabled, name, label = "Chọn file Excel (.xlsx)" }: { onFile: (f: File) => void; disabled?: boolean; name?: string | null; label?: string }) {
  return (
    <span className="ik-file">
      <label className={`btn btn-sm btn-primary cursor-pointer ${disabled ? "pointer-events-none opacity-60" : ""}`}>
        ⬆ {label}
        <input type="file" accept=".xlsx" className="sr-only" disabled={disabled} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
      </label>
      <span className={`ik-file-n ${name ? "" : "is-empty"}`}>{name ?? "Chưa chọn file"}</span>
    </span>
  );
}

export type Stat = { l: ReactNode; v: ReactNode; sub?: ReactNode; tone?: "ok" | "warn" | "bad" | "info" };
export function Stats({ items }: { items: Stat[] }) {
  return (
    <div className="ik-stats">
      {items.map((s, i) => (
        <div key={i} className={`ik-stat ${s.tone ? `is-${s.tone}` : ""}`}>
          <div className="ik-stat-v">{s.v}</div>
          <div className="ik-stat-l">{s.l}</div>
          {s.sub && <div className="ik-stat-s">{s.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** Dòng trạng thái kết quả: sẵn sàng ghi / còn lỗi / đã ghi */
export function Status({ tone, children }: { tone: "ok" | "bad" | "warn" | "info"; children: ReactNode }) {
  return <div className={`ik-status is-${tone}`}>{children}</div>;
}

/** Dòng thông tin ngắn có nhãn (vd Nguồn dữ liệu, Trọng số…) */
export function Fact({ k, children, tone }: { k: ReactNode; children: ReactNode; tone?: "warn" }) {
  return <div className={`ik-fact ${tone ? `is-${tone}` : ""}`}><span className="ik-fact-k">{k}</span><span className="ik-fact-v">{children}</span></div>;
}
