"use client";
import { uiConfirm } from "@/components/dialog";

import { useEffect, useRef, useState } from "react";

/**
 * Bản nháp tạm trên máy (localStorage) cho phiếu đang chấm:
 * - Mỗi khi có thay đổi CHƯA LƯU → ghi nháp sau 0,5 giây (mất điện, đóng trình duyệt, thoát đột xuất vẫn còn).
 * - Lưu lên máy chủ thành công / không còn thay đổi → xoá nháp.
 * - Mở lại phiếu mà còn nháp khác dữ liệu đã lưu → hiện thanh "Khôi phục / Bỏ nháp".
 * - Nháp quá 30 ngày tự bỏ; đăng xuất xoá toàn bộ nháp (máy dùng chung).
 * Nháp chỉ nằm trên trình duyệt này, KHÔNG gửi đi đâu cho tới khi người chấm bấm Lưu.
 */
const PREFIX = "tdkt:nhap:";
const TTL = 30 * 24 * 3600 * 1000;

type Stored<T> = { v: T; at: number; ver: number | null };

function read<T>(key: string): Stored<T> | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored<T>;
    if (!s || typeof s.at !== "number" || Date.now() - s.at > TTL) { window.localStorage.removeItem(PREFIX + key); return null; }
    return s;
  } catch { return null; }
}

/** Xoá mọi bản nháp chấm điểm trên máy (gọi khi đăng xuất) */
export function clearLocalDrafts() {
  try {
    const ks: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) { const k = window.localStorage.key(i); if (k?.startsWith(PREFIX)) ks.push(k); }
    ks.forEach((k) => window.localStorage.removeItem(k));
  } catch { /* trình duyệt chặn bộ nhớ – bỏ qua */ }
}

const fmtTime = (t: number) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

/**
 * @param key     khoá duy nhất cho phiếu + bước đang chấm (null = không ở chế độ chấm → tắt)
 * @param value   giá trị đang nhập
 * @param dirty   có thay đổi chưa lưu lên máy chủ
 * @param version phiên bản phiếu trên máy chủ lúc mở (để cảnh báo nếu phiếu đã đổi)
 * @param onRestore áp bản nháp vào form
 */
export function useLocalDraft<T>(key: string | null, value: T, dirty: boolean, version: number | null, onRestore: (v: T) => void) {
  const [pending, setPending] = useState<Stored<T> | null>(null);
  const [ready, setReady] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const restoreRef = useRef(onRestore);
  restoreRef.current = onRestore;

  // Mở phiếu: còn nháp khác dữ liệu hiện tại → hỏi khôi phục
  useEffect(() => {
    if (!key) return;
    const s = read<T>(key);
    if (s && JSON.stringify(s.v) !== JSON.stringify(value)) setPending(s);
    else if (s) window.localStorage.removeItem(PREFIX + key);
    setReady(true);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ghi / xoá nháp theo thay đổi (chờ người dùng chọn xong với nháp cũ)
  useEffect(() => {
    if (!key || !ready || pending) return;
    if (!dirty) {
      try { window.localStorage.removeItem(PREFIX + key); } catch { /* bỏ qua */ }
      setSavedAt(null);
      return;
    }
    const t = window.setTimeout(() => {
      try {
        const at = Date.now();
        window.localStorage.setItem(PREFIX + key, JSON.stringify({ v: value, at, ver: version } satisfies Stored<T>));
        setSavedAt(at);
      } catch { /* hết dung lượng / chặn bộ nhớ – bỏ qua */ }
    }, 500);
    return () => window.clearTimeout(t);
  }, [key, ready, pending, dirty, value, version]);

  const banner = pending ? (
    <div className="card flex flex-wrap items-center gap-3 border-amber-300 bg-amber-50 text-sm text-amber-900 dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-200" role="alert">
      <div className="min-w-0 flex-1">
        <b>Có bản nháp chưa lưu</b> trên máy này (lúc {fmtTime(pending.at)}).
        {pending.ver !== null && version !== null && pending.ver !== version && <> Lưu ý: phiếu đã được cập nhật sau thời điểm đó — kiểm tra lại trước khi lưu.</>}
      </div>
      <button className="btn btn-sm btn-primary" onClick={() => { restoreRef.current(pending.v); setPending(null); }}>Khôi phục nháp</button>
      <button className="btn btn-sm" onClick={async () => { if (!await uiConfirm("Bỏ bản nháp này? Các giá trị đang chấm dở sẽ mất.")) return; try { window.localStorage.removeItem(PREFIX + key); } catch { /* bỏ qua */ } setPending(null); }}>Bỏ nháp</button>
    </div>
  ) : null;

  const status = key && dirty && !pending ? (
    <span className="text-xs text-[var(--shell-muted)]" aria-live="polite">{savedAt ? `Đã ghi nháp trên máy lúc ${fmtTime(savedAt)} · chưa lưu` : "Đang ghi nháp…"}</span>
  ) : null;

  return { banner, status };
}
