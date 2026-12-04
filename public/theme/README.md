# Tài sản nhận diện

| File | Dùng ở | Ghi chú |
|---|---|---|
| `logo.png` (hoặc `.svg`) | Welcome (slot 1), trang đăng nhập, thanh tiêu đề | Logo **TMN** |
| `logo-15nam.png` (hoặc `.svg`) | Welcome (slot 2) | Logo **15 năm (2011–2026)** |
| `logo-trang.png` | (tuỳ chọn) thanh tiêu đề nền tối | |

Slot logo trên Welcome lấy **đúng tỷ lệ nội tại** của file (PNG: kích thước ảnh; SVG: `viewBox`), cao 40px — không kéo giãn, không crop, không filter.

`logo.png` (2000×1310) và `logo-15nam.png` (2000×1890): file gốc PNG nền trong suốt do công ty cung cấp, đưa vào nguyên vẹn. Thay logo: ghi đè file **cùng tên** — không cần sửa code.

Chữ trên Welcome: `src/config/welcome.ts`.
