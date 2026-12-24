import { NOTICE } from "@/config/notice";

/** Ghi nhận cuối trang: trang trong (2 hàng) · màn hình đăng nhập thêm dòng "Thông tin nội bộ" */
export function Credit({ internal = false }: { internal?: boolean }) {
  return (
    <>
      <span className="block">{NOTICE.builder}</span>
      <span className="block">{NOTICE.copyright}</span>
      {internal && <span className="block font-semibold">{NOTICE.internal}</span>}
    </>
  );
}
