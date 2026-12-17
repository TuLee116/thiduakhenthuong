/** Ghi chú CBNV: đoạn “NĐG: …” (người đánh giá) do hệ thống giữ theo phân công — không hiện trùng với dòng Người đánh giá */
const NDG = /\s*N[ĐD]G\s*:\s*[^;\n]*;?/i;

/** Ghi chú bỏ đoạn “NĐG: …” (để hiển thị / sửa) */
export function noteWithoutNdg(note: string | null | undefined) {
  return (note ?? "").normalize("NFC").replace(NDG, "").replace(/^\s*;\s*/, "").trim();
}

/** Ghi chú có đoạn “NĐG: tên, tên” đúng theo phân công (đặt đầu ghi chú); không có người = bỏ đoạn */
export function noteWithNdg(note: string | null | undefined, names: string[]) {
  const rest = noteWithoutNdg(note);
  const head = names.length ? `NĐG: ${names.join(", ")}` : "";
  return [head, rest].filter(Boolean).join("; ") || null;
}
