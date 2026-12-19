/**
 * Header tải file an toàn cho tên có dấu tiếng Việt / ký tự đặc biệt (mã đợt nhập tự do, ví dụ "ĐGTĐ-2026").
 * Header HTTP chỉ nhận ký tự ≤ 255 → tên gốc gửi qua filename* (UTF-8), kèm tên không dấu cho trình duyệt cũ.
 */
export function attachment(name: string) {
  const ascii = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, (c) => (c === "đ" ? "d" : "D")).replace(/[^A-Za-z0-9._-]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
