"use client";
import { useEffect } from "react";
import { reloadOnceForChunk } from "@/lib/chunk-reload";

/** Trang lỗi cuối cùng (lỗi ở layout gốc hoặc trang ngoài khu vực đã đăng nhập) */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reloadOnceForChunk(error); }, [error]); // vừa cập nhật bản mới → tự tải lại 1 lần
  return (
    <html lang="vi">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f8fafc", margin: 0 }}>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ maxWidth: 440, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, padding: 24 }}>
            <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Hệ thống đang gặp sự cố</h1>
            <p style={{ color: "#475569", fontSize: 14 }}>Vui lòng thử lại sau ít phút. Nếu lỗi lặp lại, gửi mã lỗi dưới đây cho quản trị hệ thống.</p>
            {error.digest && <p style={{ fontSize: 13 }}>Mã lỗi: <code>{error.digest}</code></p>}
            <button onClick={reset} style={{ marginTop: 8, padding: "6px 14px", border: "1px solid #184e9c", background: "#184e9c", color: "#fff", borderRadius: 6, cursor: "pointer" }}>Thử lại</button>
          </div>
        </main>
      </body>
    </html>
  );
}
