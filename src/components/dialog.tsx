"use client";
/**
 * Hộp thoại của hệ thống (thay window.confirm / window.prompt / window.alert của trình duyệt):
 * giữa màn hình, đúng giao diện, Enter = đồng ý, Esc = huỷ. Gọi kiểu Promise:
 *   if (!(await uiConfirm("Gửi phiếu?"))) return;
 *   const reason = await uiPrompt("Lý do trả lại:"); // null = huỷ
 */
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

type Opts = { title?: string; ok?: string; cancel?: string; danger?: boolean; placeholder?: string; required?: boolean };
type Kind = "confirm" | "prompt" | "alert";

/** Dòng đầu làm tiêu đề, phần sau là nội dung */
function split(message: string, title?: string) {
  if (title) return { title, body: message };
  const parts = message.split(/\n\s*\n/);
  const head = parts[0].trim();
  if (parts.length > 1 || head.length <= 90) return { title: head, body: parts.slice(1).join("\n\n").trim() };
  return { title: "", body: message };
}
const isDanger = (m: string) => /\b(xo[áa]|khoá|khóa|thu hồi)/i.test(m);

function Box({ kind, message, def, o, done }: { kind: Kind; message: string; def: string; o: Opts; done: (v: string | boolean | null) => void }) {
  const [v, setV] = useState(def);
  const [miss, setMiss] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const { title, body } = split(message, o.title);
  const danger = o.danger ?? isDanger(message);
  const required = o.required ?? (/lý do/i.test(message) && !/bỏ trống|để trống/i.test(message));
  const ok = () => {
    if (kind === "prompt") { if (required && !v.trim()) { setMiss(true); ref.current?.focus(); return; } done(v); }
    else done(true);
  };
  const cancel = () => done(kind === "prompt" ? null : false);
  useEffect(() => {
    (kind === "prompt" ? ref.current : okRef.current)?.focus();
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); cancel(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="ui-dlg-back" onMouseDown={(e) => e.target === e.currentTarget && cancel()}>
      <div className={`ui-dlg ${danger ? "ui-dlg--danger" : ""}`} role="dialog" aria-modal="true" aria-label={title || "Xác nhận"}>
        <div className="ui-dlg-icon" aria-hidden>{danger ? "!" : kind === "prompt" ? "✎" : kind === "alert" ? "i" : "?"}</div>
        <div className="min-w-0 flex-1 space-y-2">
          {title && <h3 className="ui-dlg-title">{title}</h3>}
          {body && <p className="ui-dlg-body">{body}</p>}
          {kind === "prompt" && (
            <>
              <textarea ref={ref} className={`input ui-dlg-input ${miss ? "!border-red-400" : ""}`} rows={3} value={v} placeholder={o.placeholder ?? (required ? "Nhập lý do…" : "")}
                onChange={(e) => { setV(e.target.value); setMiss(false); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ok(); } }} />
              <div className="ui-dlg-hint">{miss ? <span className="text-red-600">Cần nhập nội dung.</span> : "Enter để xác nhận · Shift+Enter xuống dòng"}</div>
            </>
          )}
          <div className="ui-dlg-act">
            {kind !== "alert" && <button type="button" className="btn" onClick={cancel}>{o.cancel ?? "Huỷ"}</button>}
            <button ref={okRef} type="button" className={`btn ${danger ? "ui-dlg-danger" : "btn-primary"}`} onClick={ok}>{o.ok ?? (kind === "alert" ? "Đã hiểu" : "Đồng ý")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function open<T>(kind: Kind, message: string, def: string, o: Opts): Promise<T> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const prev = document.activeElement as HTMLElement | null;
    const done = (v: string | boolean | null) => { root.unmount(); host.remove(); prev?.focus?.(); resolve(v as T); };
    root.render(<Box kind={kind} message={message} def={def} o={o} done={done} />);
  });
}

export const uiConfirm = (message: string, o: Opts = {}) => open<boolean>("confirm", message, "", o);
export const uiPrompt = (message: string, def = "", o: Opts = {}) => open<string | null>("prompt", message, def ?? "", o);
export const uiAlert = (message: string, o: Opts = {}) => open<boolean>("alert", message, "", o).then(() => undefined);
