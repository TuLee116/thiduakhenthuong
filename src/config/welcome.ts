/**
 * Trang Welcome (route "/"). Nội dung chính (tên công ty, tiêu đề, khẩu hiệu, nhãn 2 lựa chọn, nút Đăng nhập, dòng ghi nhận)
 * chỉnh tại Quản trị → Giao diện. Phần chữ phụ của thiết kế và ảnh nhận diện cấu hình tại đây.
 */
export const welcomeCopy = {
  overview: "Tổng quan",
  greeting: "Xin chào",
  eyebrow: "Hệ thống quản trị nội bộ",
  selection: "Chọn khối làm việc",
  visualTag: "Performance & Recognition",
  visualKicker: "Tân Minh Nhân",
  visualTitle: "Kiến tạo giá trị.\nVươn tới tương lai.",
  skip: "Đến nội dung chính",
  // Tên thương hiệu liền kề đã truyền tải nội dung → logo TMN để alt rỗng; logo 15 năm mang thông tin riêng
  logoAlt: { primary: "", secondary: "Kỷ niệm 15 năm Tân Minh Nhân (2011–2026)" },
} as const;

/** Ảnh nhận diện trong public/theme/ (tên file không đuôi). Ảnh tối không có → dùng ảnh sáng + lớp phủ tối. Thiếu/lỗi → nền chuyển màu (không giả ảnh). */
export const welcomeAssets = {
  heroLight: "nen",
  heroDark: "nen-toi",
  photoPosition: "66% 55%",
} as const;

/** Website công ty nhúng vào khung bên phải Welcome (để trống url = chỉ hiện ảnh). Website chặn nhúng → khung là liên kết mở tab mới. */
export const welcomeSite = {
  url: "https://www.tanminhnhan.com.vn/",
  label: "tanminhnhan.com.vn",
} as const;

/** Đích của 2 lựa chọn và nút Đăng nhập — route hiện hữu, không thêm params. Quyền vẫn kiểm tra ở máy chủ. */
export const welcomeTargets = {
  office: "/danhgia/vp",
  site: "/danhgia/ct",
  login: "/dang-nhap",
  overview: "/tong-quan",
} as const;
