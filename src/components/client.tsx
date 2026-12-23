"use client";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import { clearLocalDrafts } from "@/components/local-draft";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * true khi trang đã sẵn sàng xử lý (JS đã chạy). Dùng để khoá nút gửi form trước lúc đó:
 * mạng chậm mà bấm Enter sớm, trình duyệt sẽ gửi form kiểu thường → tải lại trang, mất dữ liệu vừa nhập.
 */
export function useHydrated() {
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(true), []);
  return ok;
}

export class ApiError extends Error {
  constructor(message: string, public code?: string, public details?: unknown) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body || opts.form ? "POST" : "GET"),
    headers: opts.form ? undefined : { "Content-Type": "application/json" },
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Hết phiên → về trang đăng nhập (trừ chính các yêu cầu đăng nhập/xác thực: để hiện thông báo lỗi)
    if (res.status === 401 && !url.startsWith("/api/auth/")) {
      window.location.href = `/dang-nhap?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    }
    throw new ApiError(data.error ?? `Lỗi ${res.status}`, data.code, data.details);
  }
  // Báo cho khung ứng dụng biết mình vừa ghi số liệu (components/live)
  const v = res.headers.get("x-tdkt-pulse");
  if (v) window.dispatchEvent(new CustomEvent("tdkt-wrote", { detail: v }));
  return data as T;
}

export function ErrorBox({ error }: { error: ApiError | Error | string | null }) {
  if (!error) return null;
  const e = typeof error === "string" ? new ApiError(error) : error;
  const details = (e as ApiError).details;
  return (
    <div className="err" role="alert">
      {e.message}
      {Array.isArray(details) && details.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-xs">
          {details.slice(0, 20).map((d, i) => (
            <li key={i}>{typeof d === "string" ? d : d.ref ? `${d.ref}: ${d.message}` : d.message ?? JSON.stringify(d)}</li>
          ))}
          {details.length > 20 && <li>… và {details.length - 20} lỗi khác</li>}
        </ul>
      )}
    </div>
  );
}

/** Nút gọi API; tùy chọn hỏi xác nhận hoặc yêu cầu nhập lý do */
export function ActionButton(props: {
  url: string;
  method?: string;
  body?: Record<string, unknown>;
  label: string;
  className?: string;
  confirm?: string;
  askReason?: string;
  reasonField?: string;
  reasonRequired?: boolean;
  onDone?: (data: unknown) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Error | null>(null);
  async function run() {
    setErr(null);
    let body = props.body ?? {};
    if (props.askReason) {
      const r = await uiPrompt(props.askReason);
      if (r === null) return;
      if (props.reasonRequired !== false && !r.trim()) return setErr(new Error("Cần nhập lý do"));
      body = { ...body, [props.reasonField ?? "reason"]: r };
    } else if (props.confirm && !await uiConfirm(props.confirm)) return;
    setBusy(true);
    try {
      const d = await api(props.url, { method: props.method ?? "POST", body });
      props.onDone?.(d);
      router.refresh();
    } catch (e) {
      setErr(e as Error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" className={props.className ?? "btn btn-sm"} onClick={run} disabled={busy}>
        {busy ? "Đang xử lý…" : props.label}
      </button>
      {err && <span className="text-xs text-red-600">{err.message}</span>}
    </span>
  );
}

export function LogoutButton() {
  return (
    <button
      className="btn btn-sm"
      onClick={async () => {
        await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        clearLocalDrafts();
        window.location.href = "/dang-nhap";
      }}
    >
      Đăng xuất
    </button>
  );
}

/** Tìm & chọn người dùng (chỉ quản trị) */
export function UserPicker({ value, label, onChange, placeholder }: { value: string | null; label?: string | null; onChange: (id: string | null, label: string | null) => void; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState<{ id: string; label: string }[]>([]);
  const [open, setOpen] = useState(false);
  async function search(v: string) {
    setQ(v);
    if (v.trim().length < 2) return setOpts([]);
    setOpts(await api<{ id: string; label: string }[]>(`/api/admin/users?q=${encodeURIComponent(v)}`).catch(() => []));
    setOpen(true);
  }
  if (value)
    return (
      <span className="inline-flex items-center gap-1 rounded bg-brand-50 px-2 py-1 text-xs">
        {label ?? value}
        <button type="button" className="text-red-600" onClick={() => onChange(null, null)} aria-label="Bỏ chọn">✕</button>
      </span>
    );
  return (
    <div className="relative">
      <input className="input" value={q} placeholder={placeholder ?? "Gõ họ tên hoặc ID (≥2 ký tự)"} onChange={(e) => search(e.target.value)} onFocus={() => setOpen(true)} />
      {open && opts.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border border-slate-200 bg-white text-sm shadow">
          {opts.map((o) => (
            <li key={o.id}>
              <button type="button" className="block w-full px-2 py-1 text-left hover:bg-brand-50" onClick={() => { onChange(o.id, o.label); setQ(""); setOpts([]); setOpen(false); }}>
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
