/**
 * Trang Welcome (route "/"). Nội dung chính (tên công ty, tiêu đề, khẩu hiệu, nhãn 2 lựa chọn, nút Đăng nhập, dòng ghi nhận)
 * chỉnh tại Quản trị → Giao diện. Phần chữ phụ của thiết kế cấu hình tại đây.
 */
export const welcomeCopy = {
  overview: "Tổng quan",
  greeting: "Xin chào",
  eyebrow: "Hệ thống quản trị nội bộ",
  selection: "Chọn khối làm việc",
  skip: "Đến nội dung chính",
  // Tên thương hiệu liền kề đã truyền tải nội dung → logo TMN để alt rỗng; logo 15 năm mang thông tin riêng
  logoAlt: { primary: "", secondary: "Kỷ niệm 15 năm Tân Minh Nhân (2011–2026)" },
} as const;

/** Đích của 2 lựa chọn và nút Đăng nhập — route hiện hữu, không thêm params. Quyền vẫn kiểm tra ở máy chủ. */
export const welcomeTargets = {
  office: "/danhgia/vp",
  site: "/danhgia/ct",
  login: "/dang-nhap",
  overview: "/tong-quan",
} as const;
