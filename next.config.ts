import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Chỉ truy cập qua HTTPS (trình duyệt nhớ 1 năm) — chỉ bật ở production
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
      { source: "/theme/:path*", headers: assetCache },
      { source: "/brand/:path*", headers: assetCache },
    ];
  },
};

export default nextConfig;
