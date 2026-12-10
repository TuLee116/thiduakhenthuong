/**
 * Các mục Quản trị và đường dẫn (trang + API) thuộc mỗi mục.
 * Chủ hệ thống mở tất cả; người khác cần được cấp từng mục (Quản trị → Phân quyền quản trị).
 */
export const ADMIN_MODULES = [
  { key: "tong-quan", label: "Tổng quan", href: "/quan-tri", paths: [] as string[] },
  { key: "tai-khoan", label: "Tài khoản", href: "/quan-tri/tai-khoan", paths: ["/api/admin/accounts"] },
  { key: "nhap-excel", label: "Nhập Excel", href: "/quan-tri/nhap-excel", paths: ["/api/admin/import"] },
  { key: "to-chuc", label: "Tổ chức", href: "/quan-tri/to-chuc", paths: ["/api/admin/org"] },
  { key: "tieu-chi", label: "Hệ quy chiếu", href: "/quan-tri/tieu-chi", paths: ["/api/admin/criteria", "/api/admin/criteria-sets", "/api/admin/bch-titles"] },
  { key: "dot-xet", label: "Đợt xét", href: "/quan-tri/dot-xet", paths: ["/api/admin/periods", "/api/admin/evaluations"] },
  { key: "binh-chon", label: "Bình chọn", href: "/quan-tri/binh-chon", paths: ["/api/admin/votes"] },
  { key: "bks", label: "Phân quyền xem", href: "/quan-tri/bks", paths: ["/api/admin/access-policy"] },
  { key: "giao-dien", label: "Giao diện", href: "/quan-tri/giao-dien", paths: ["/api/admin/ui-settings"] },
  { key: "nhat-ky", label: "Nhật ký", href: "/quan-tri/nhat-ky", paths: [] as string[] },
] as const;
export type AdminModule = (typeof ADMIN_MODULES)[number]["key"];
export const ADMIN_MODULE_KEYS = ADMIN_MODULES.map((m) => m.key) as AdminModule[];

/** Trang chỉ chủ hệ thống mở được */
export const OWNER_ONLY = { href: "/quan-tri/phan-quyen", api: "/api/admin/permissions", label: "Phân quyền quản trị" };

/**
 * Đường dẫn → yêu cầu quyền:
 *  - mục cụ thể; "any" = có ít nhất 1 mục (vd tìm người dùng); "owner" = chỉ chủ hệ thống.
 *  Không nhận diện được → "owner" (mặc định an toàn).
 */
export function moduleForPath(path: string | null | undefined): AdminModule | "any" | "owner" {
  if (!path) return "owner";
  const p = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (p === OWNER_ONLY.href || p.startsWith(OWNER_ONLY.href + "/") || p.startsWith(OWNER_ONLY.api)) return "owner";
  if (p === "/api/admin/users") return "any";
  if (p === "/quan-tri") return "tong-quan";
  for (const m of ADMIN_MODULES) {
    if (m.href !== "/quan-tri" && (p === m.href || p.startsWith(m.href + "/"))) return m.key;
    if (m.paths.some((x) => p === x || p.startsWith(x + "/"))) return m.key;
  }
  return "owner";
}
