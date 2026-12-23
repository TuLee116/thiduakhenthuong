/** Hiển thị trọng số kiêm nhiệm: làm tròn số nguyên % (như file Excel 0,42 → 42%) — tính điểm vẫn dùng giá trị chính xác */
export const fmtW = (w: number | null | undefined) => (w === null || w === undefined ? "—" : `${Math.round(Number(w))}%`);
/** Giá trị chính xác (2 số lẻ) cho chú thích khi rê chuột */
export const exactW = (w: number | null | undefined) => (w === null || w === undefined ? "" : `${Number(w).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`);
