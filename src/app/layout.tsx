import type { Metadata, Viewport } from "next";
import "@fontsource-variable/montserrat/wght.css";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./globals.css";

export const metadata: Metadata = { title: "Thi đua – Khen thưởng | Tân Minh Nhân", description: "Hệ thống Thi đua – Khen thưởng – Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân. Xây dựng bởi Ban Kiểm soát." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        {/* Nền tối có ngay từ HTML (trước khi tải CSS) → không chớp trắng khi chuyển/tải lại trang ở chế độ tối */}
        <style dangerouslySetInnerHTML={{ __html: "html[data-theme=dark]{background:#0b1220;color-scheme:dark}html[data-theme=dark] body{background:#0b1220}" }} />
        {/* Áp chế độ sáng/tối đã chọn trước khi vẽ trang (tránh nháy màu) */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('tdkt-theme');if(t!=='light'&&t!=='dark')t='system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark';if(localStorage.getItem('tdkt-side')==='hidden')document.documentElement.dataset.side='hidden'}catch(e){}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
