import { BRAND } from "@/lib/brand";

/** Dòng ghi nhận 2 hàng: "Hệ thống xây dựng bởi Ban Kiểm soát" / "Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân" */
export function Credit() {
  return (
    <>
      {BRAND.creditLines.map((l) => (
        <span key={l} className="block">{l}</span>
      ))}
    </>
  );
}
