/**
 * Độ rộng cột cố định cho bảng `.tbl-fixed` — dùng chung cho các bảng cùng loại xếp chồng để thẳng hàng.
 * null = cột co giãn lấy phần còn lại.
 */
export function Cols({ w }: { w: (string | null | false | undefined)[] }) {
  return <colgroup>{w.filter((x) => x !== false && x !== undefined).map((x, i) => <col key={i} style={x ? { width: x } : undefined} />)}</colgroup>;
}

/** Tổng bề rộng tối thiểu (rem) để bảng cuộn ngang thay vì bóp cột trên màn hình hẹp */
export const minWidthRem = (w: (string | null | false | undefined)[], flex = 16) =>
  `${w.reduce<number>((s, x) => s + (typeof x === "string" && x.endsWith("rem") ? parseFloat(x) : x === null ? flex : 0), 0)}rem`;
