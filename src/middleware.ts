import { NextResponse, type NextRequest } from "next/server";

/**
 * Chưa có cookie phiên → chuyển tới trang đăng nhập, nhớ trang đang mở (?next=).
 * Chỉ là lối tắt điều hướng; kiểm tra phiên thật vẫn ở máy chủ (layout / API).
 */
export function middleware(req: NextRequest) {
  // Gắn đường dẫn thật (ghi đè mọi header giả mạo) để kiểm tra quyền theo từng mục Quản trị
  const h = new Headers(req.headers);
  h.set("x-tdkt-path", req.nextUrl.pathname);
  const pass = () => NextResponse.next({ request: { headers: h } });
  if (req.nextUrl.pathname.startsWith("/api/")) return pass(); // API tự trả 401/403
  if (req.cookies.get("tdkt_session")) return pass();
  const url = req.nextUrl.clone();
  url.pathname = "/dang-nhap";
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/tong-quan/:path*", "/danhgia/:path*", "/tu-danh-gia/:path*", "/danh-gia-nhan-su/:path*", "/danh-gia-phong-ban/:path*", "/cho-chot/:path*", "/bao-cao/:path*", "/ho-so/:path*", "/quan-tri/:path*", "/bks/:path*", "/api/admin/:path*"],
};
