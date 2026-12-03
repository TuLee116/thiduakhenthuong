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
