/** Chỉ chấp nhận đường dẫn nội bộ (chống chuyển hướng ra trang ngoài) */
export function safeNext(v: string | null | undefined, fallback = "/") {
  if (!v || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\") || v.startsWith("/dang-nhap")) return fallback;
  return v;
}
