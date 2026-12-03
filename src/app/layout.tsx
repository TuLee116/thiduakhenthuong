import type { Metadata, Viewport } from "next";
import "@fontsource/alata/400.css";
import "@fontsource-variable/montserrat/wght.css";
import "./globals.css";

export const metadata: Metadata = { title: "Thi đua – Khen thưởng | Tân Minh Nhân", description: "Hệ thống Thi đua – Khen thưởng – Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân. Xây dựng bởi Ban Kiểm soát." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
