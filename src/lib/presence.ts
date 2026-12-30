import { createHash } from "crypto";
/**
 * ĐANG MỞ HỆ THỐNG: mỗi trang đang hiện trên màn hình gửi nhịp /api/me/pulse vài giây 1 lần → ghi giờ thấy phiên đó gần nhất.
 * Chỉ trong bộ nhớ tiến trình (không ghi CSDL). Khởi động lại máy chủ: mất vài giây là có lại.
 */
const g = globalThis as unknown as { __tdktSeen?: Map<string, number> };
const seen = () => (g.__tdktSeen ??= new Map());
const KEEP_MS = 10 * 60_000, MAX = 5000;
const key = (token: string) => createHash("sha256").update(token).digest("hex"); // = Session.tokenHash

export function markSeen(token: string, now = Date.now()) {
  const m = seen(), k = key(token);
  if (!m.has(k) && m.size >= MAX) {
    for (const [x, t] of m) if (now - t > KEEP_MS) m.delete(x);
    if (m.size >= MAX) return; // chặn phình bộ nhớ khi bị gửi cookie rác
  }
  m.set(k, now);
}
export const seenAt = (tokenHash: string) => seen().get(tokenHash) ?? null;
/** Chỉ dùng cho kiểm thử */
export const _resetSeen = () => seen().clear();
