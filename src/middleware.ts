import { NextResponse, type NextRequest } from "next/server";
import { clientIp, hit, IP_CEILING, sessionOf } from "./lib/ratelimit";

/**
 * Chưa có cookie phiên → chuyển tới trang đăng nhập, nhớ trang đang mở (?next=).
 * Chỉ là lối tắt điều hướng; kiểm tra phiên thật vẫn ở máy chủ (layout / API).
 */
export function middleware(req: NextRequest) {
  // Gắn đường dẫn thật (ghi đè mọi header giả mạo) để kiểm tra quyền theo từng mục Quản trị
  const h = new Headers(req.headers);
  h.set("x-tdkt-path", req.nextUrl.pathname);
  const pass = () => NextResponse.next({ request: { headers: h } });
  if (req.nextUrl.pathname.startsWith("/api/")) return pass(); // API tự trả 401/403 và tự giới hạn tần suất
  // Giới hạn tải trang theo IP (không tính lượt tải trước tự động của trình duyệt)
  if (!req.headers.get("next-router-prefetch") && req.headers.get("purpose") !== "prefetch") {
    const ip = clientIp(req.headers) ?? "unknown";
    const sid = sessionOf(req.headers.get("cookie"));
    const wait = hit(`page:${sid ? `s:${sid}` : `ip:${ip}`}`, 300) || hit(`pageall:${ip}`, IP_CEILING);
    if (wait) return new NextResponse("Bạn tải trang quá nhanh. Vui lòng thử lại sau ít giây.", { status: 429, headers: { "Retry-After": String(wait), "Content-Type": "text/plain; charset=utf-8" } });
  }
  if (req.cookies.get("tdkt_session")) return pass();
  const url = req.nextUrl.clone();
  url.pathname = "/dang-nhap";
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/tong-quan/:path*", "/binh-chon/:path*", "/de-xuat/:path*", "/kpi-cum/:path*", "/kpi-khoi/:path*", "/kpi-bch/:path*", "/phieu-tu-luan/:path*", "/ban-lanh-dao/:path*", "/huong-dan/:path*", "/khong-co-tinh-nang", "/yeu-cau-dang-nhap", "/bao-cao/:path*", "/quan-tri/:path*", "/api/admin/:path*"],
};
