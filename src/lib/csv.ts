/** Ô CSV an toàn: bọc nháy kép; ô bắt đầu bằng = + - @ (Excel hiểu là công thức) được thêm dấu ' */
export const csvCell = (v: string | number | null | undefined) => {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** Tải CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt) — chạy ở trình duyệt */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob(["﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
