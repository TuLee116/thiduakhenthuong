import type { NextConfig } from "next";

/** Chỉ chạy mã / tải dữ liệu từ chính hệ thống; ngoại lệ duy nhất: video ở trang đăng nhập (khung YouTube, tệp .mp4 https do quản trị đặt) */
const csp = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self'", "frame-src https://www.youtube-nocookie.com", "media-src 'self' https:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: csp }] : []), // bản dev cần eval để tải lại nóng
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Chỉ truy cập qua HTTPS (trình duyệt nhớ 1 năm) — chỉ bật ở production
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false, // không phát hành mã nguồn gốc ra trình duyệt
  serverExternalPackages: ["@node-rs/argon2", "exceljs", "nodemailer"],
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
    // Trang tải sẵn dùng lại tối đa 2 phút; trang mở bình thường (phiếu…) luôn lấy mới
    staleTimes: { dynamic: 0, static: 120 },
  },
  async headers() {
    // Ảnh nhận diện (logo, nền): trình duyệt dùng lại 1 ngày, sau đó tải ngầm bản mới — không hỏi lại máy chủ mỗi trang
    const assetCache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      // Tệp PDF mở bằng trình xem của trình duyệt: chính sách riêng (nội dung luôn là application/pdf, không chạy mã trang)
      { source: "/api/dinh-kem/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'none'; form-action 'none'" }] },
      { source: "/theme/:path*", headers: assetCache },
      { source: "/brand/:path*", headers: assetCache },
    ];
  },
};

export default nextConfig;
