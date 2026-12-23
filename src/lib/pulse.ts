/**
 * NHỊP DỮ LIỆU: con số tăng lên mỗi khi có thao tác ghi thành công (chấm, gửi, duyệt, cấu hình…).
 * Trình duyệt hỏi con số này vài giây 1 lần (không đụng tới CSDL) → đổi thì mới tải lại số liệu.
 * Lưu trong bộ nhớ tiến trình như lib/ratelimit; `boot` phân biệt các bản chạy / lần khởi động.
 */
const g = globalThis as unknown as { __tdktPulse?: { boot: string; n: number } };
const st = () => (g.__tdktPulse ??= { boot: Math.random().toString(36).slice(2, 10), n: 0 });

export const pulse = () => `${st().boot}.${st().n}`;
export function bumpPulse() { st().n++; return pulse(); }

/** Thao tác không đổi số liệu hiển thị: đăng nhập / đăng xuất, xem trước tệp nhập */
export const isDataWrite = (path: string, method: string) =>
  !["GET", "HEAD", "OPTIONS"].includes(method) && !path.startsWith("/api/auth/") && !/\/(preview|export|validate)(\/|$)/.test(path);
