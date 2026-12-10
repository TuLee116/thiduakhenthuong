/**
 * Chống DDoS / dồn lệnh ở tầng ứng dụng (bộ nhớ trong tiến trình — đủ cho 1 máy chủ Railway).
 *  - Giới hạn tần suất theo IP và nhóm đường dẫn (đăng nhập, tác vụ nặng, API thường, trang).
 *  - Khoá "đang xử lý": cùng phiên gửi lại đúng thao tác ghi khi lần trước chưa xong → từ chối (bấm dồn, script).
 * Lớp mạng (chặn lưu lượng khổng lồ) nên đặt thêm Cloudflare phía trước — xem hướng dẫn bảo mật.
 */

/** IP thật của người dùng: lấy địa chỉ CÔNG KHAI ở bên phải nhất của X-Forwarded-For (do proxy Railway thêm vào —
 *  người dùng chỉ giả được phần bên trái), dự phòng X-Real-IP. Không tin phần đầu X-Forwarded-For. */
export function clientIp(h: Headers): string | null {
  const xs = (h.get("x-forwarded-for") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  for (let i = xs.length - 1; i >= 0; i--) if (!isPrivate(xs[i])) return xs[i];
  return h.get("x-real-ip")?.trim() || xs[xs.length - 1] || null;
}
function isPrivate(ip: string) {
  const v = ip.replace(/^::ffff:/, "");
  if (/^(10\.|127\.|192\.168\.|169\.254\.)/.test(v)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(v)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(v)) return true; // CGNAT / mạng nội bộ nhà cung cấp
  if (/^(::1$|fc|fd|fe80)/i.test(v)) return true;
  return !/^[\d.]+$|:/.test(v); // không phải IP hợp lệ → bỏ qua
}

type Bucket = { n: number; reset: number };
const buckets = new Map<string, Bucket>();
const inflight = new Set<string>();

/** Đếm theo cửa sổ cố định; trả số giây phải chờ nếu vượt (0 = cho qua) */
export function hit(key: string, limit: number, windowMs = 60_000): number {
  const now = Date.now();
  if (buckets.size > 50_000) for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return 0; }
  b.n++;
  return b.n > limit ? Math.ceil((b.reset - now) / 1000) : 0;
}

/** Nhóm giới hạn theo đường dẫn API (số yêu cầu / phút / người dùng — chưa đăng nhập thì theo IP) */
export function apiLimit(path: string, method: string): [group: string, limit: number] {
  if (path.startsWith("/api/auth/")) return ["auth", 120]; // cả văn phòng chung 1 IP vẫn đăng nhập được giờ cao điểm
  if (/\/(export|import|simulation)(\/|$)|\/tong-hop\/export|nhap-excel|\/bulk/.test(path)) return ["heavy", 20];
  if (method !== "GET") return ["write", 120];
  return ["read", 300];
}

/** Khoá thao tác ghi đang chạy theo phiên + đường dẫn; trả hàm mở khoá, hoặc null nếu đang bận */
export function lockInflight(key: string): (() => void) | null {
  if (inflight.has(key)) return null;
  inflight.add(key);
  let done = false;
  return () => { if (!done) { done = true; inflight.delete(key); } };
}

/** Trần chung theo IP (cả văn phòng dùng chung 1 IP vẫn dư) — chỉ để chặn lũ yêu cầu */
export const IP_CEILING = 6000;

/** Khoá giới hạn: người đã đăng nhập theo phiên (mỗi người 1 hạn mức), chưa đăng nhập theo IP */
export function sessionOf(cookie: string | null) {
  return /(?:^|;\s*)tdkt_session=([^;]+)/.exec(cookie ?? "")?.[1] ?? null;
}

/** Chỉ dùng cho kiểm thử */
export function _resetRateLimits() { buckets.clear(); inflight.clear(); }
