import { BRAND } from "@/lib/brand";

/**
 * Toàn bộ chữ của trang Welcome (route "/").
 * Đổi nội dung tại đây — giao diện cập nhật, hành động điều hướng giữ nguyên.
 */
export const welcomeCopy = {
  brand: BRAND.company,
  pageTitle: "Thi đua – Khen thưởng | Tân Minh Nhân",
  heading: "Thi đua – Khen thưởng",
  intro: "Chọn khối làm việc để tiếp tục đánh giá.",
  login: "Đăng nhập",
  overview: "Tổng quan",
  greeting: "Xin chào",
  office: "Văn phòng",
  officeDesc: "Ban Kiểm soát và các Khối chức năng",
  site: "Công trình",
  siteDesc: "Các Khu vực và Cụm công trình",
  creditLines: BRAND.creditLines,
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

/** Logo theo thứ tự đã xác nhận: TMN trước, 15 năm sau (file trong public/theme/) */
export const welcomeLogos = [
  { key: "primary", file: "logo" },
  { key: "secondary", file: "logo-15nam" },
] as const;
