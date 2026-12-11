/** Chuẩn hóa để so khớp tên tiếng Việt: bỏ dấu, đ→d, chữ thường, gộp khoảng trắng */
export function fold(s: string | null | undefined) {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Sắp xếp chức vụ theo cấp mặc định (cao → thấp), chưa gắn cấp xếp cuối; cùng cấp theo tên */
export function sortByGrade<T extends { name: string; defaultGrade: { level: number } | null }>(xs: T[]) {
  return [...xs].sort((a, b) => (b.defaultGrade?.level ?? -1e9) - (a.defaultGrade?.level ?? -1e9) || a.name.localeCompare(b.name, "vi"));
}

/** Khóa so khớp HỌ TÊN người: GIỮ dấu tiếng Việt (Vĩnh ≠ Vinh, Thường ≠ Thương), chỉ bỏ hoa/thường và khoảng trắng thừa */
export function nameKey(s: string | null | undefined) {
  return (s ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}
