/** Chỉ chấp nhận đường dẫn nội bộ (chống chuyển hướng ra trang ngoài) */
export function safeNext(v: string | null | undefined, fallback = "/") {
  if (!v || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\") || v.startsWith("/dang-nhap")) return fallback;
  return v;
}

/** Màn hình mặc định sau đăng nhập */
export const OVERVIEW_HOME = "/tong-quan";
/** Đích sau đăng nhập: từ trang chủ → Tổng quan; đường dẫn cụ thể → giữ nguyên */
export function loginDestination(next: string) {
  return next === "/" ? OVERVIEW_HOME : next;
}
