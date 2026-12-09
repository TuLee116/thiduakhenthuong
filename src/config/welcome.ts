/**
 * Trang Welcome (route "/"). Nội dung chính (tên công ty, tiêu đề, khẩu hiệu, nhãn 2 lựa chọn, nút Đăng nhập, dòng ghi nhận)
 * chỉnh tại Quản trị → Giao diện. Phần chữ phụ của thiết kế cấu hình tại đây.
 */
export const welcomeCopy = {
  overview: "Tổng quan",
  greeting: "Xin chào",
  eyebrow: "Hệ thống quản trị nội bộ",
  loginHint: "Dùng ID và mật khẩu được cấp",
  overviewHint: "Việc của bạn, tiến độ và kết quả thi đua",
  skip: "Đến nội dung chính",
  // Tên thương hiệu liền kề đã truyền tải nội dung → logo TMN để alt rỗng; logo 15 năm mang thông tin riêng
  logoAlt: { primary: "", secondary: "Kỷ niệm 15 năm Tân Minh Nhân (2011–2026)" },
} as const;

/** Đích nút Đăng nhập / Tổng quan. Khối Văn phòng / Công trình tự xác định theo nơi làm việc của tài khoản (menu trái). */
export const welcomeTargets = {
  login: "/dang-nhap",
  overview: "/tong-quan",
} as const;
