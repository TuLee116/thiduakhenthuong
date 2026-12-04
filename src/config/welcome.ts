/**
 * Chữ cố định của trang Welcome (route "/"). Nội dung chính chỉnh tại Quản trị → Giao diện.
 */
export const welcomeCopy = {
  // Nội dung chỉnh được nằm ở Quản trị → Giao diện (bảng SiteSetting, mặc định: ui-settings.ts)
  overview: "Tổng quan",
  greeting: "Xin chào",
  // Tên thương hiệu liền kề đã truyền tải nội dung → logo TMN để alt rỗng; logo 15 năm mang thông tin riêng
  logoAlt: { primary: "", secondary: "Kỷ niệm 15 năm Tân Minh Nhân (2011–2026)" },
} as const;

/** Đích của 2 thẻ chọn nhánh và nút Đăng nhập — route hiện hữu, không thêm params */
export const welcomeTargets = {
  office: "/danhgia/vp",
  site: "/danhgia/ct",
  login: "/dang-nhap",
  overview: "/tong-quan",
} as const;
