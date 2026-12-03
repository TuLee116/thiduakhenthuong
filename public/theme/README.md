# Tài sản nhận diện

| File | Dùng ở | Ghi chú |
|---|---|---|
| `logo.png` (hoặc `.svg`) | Welcome (slot 1), trang đăng nhập, thanh tiêu đề | Logo **TMN** |
| `logo-15nam.png` (hoặc `.svg`) | Welcome (slot 2) | Logo **15 năm (2011–2026)** |
| `logo-trang.png` | (tuỳ chọn) thanh tiêu đề nền tối | |

Slot logo trên Welcome lấy **đúng tỷ lệ nội tại** của file (PNG: kích thước ảnh; SVG: `viewBox`), cao 40px — không kéo giãn, không crop, không filter.

> ⚠️ `logo.png` và `logo-15nam.png` hiện tại được cắt từ ảnh chụp màn hình gửi qua chat (độ phân giải thấp), **không phải file gốc**. Thay bằng file gốc (PNG nền trong suốt hoặc SVG) với **cùng tên** — không cần sửa code.

Chữ trên Welcome: `src/config/welcome.ts`.
