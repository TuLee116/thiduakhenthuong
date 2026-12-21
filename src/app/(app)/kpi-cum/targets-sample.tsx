"use client";
import { SampleGuide, type SampleRow } from "@/components/sample-guide";

/** Bảng mẫu Thông tin cụm công trình (BKS nhập) — số liệu GIẢ ĐỊNH, cùng bộ số với “Mẫu nhập” của phiếu cụm */
const ROWS: SampleRow[] = [
  { code: "A.4", name: "Số công trình đang thi công", who: "BKS", value: "4", note: "Đếm HĐ đang thi công trong cụm theo danh sách mã DTCP của Khối KT-KH." },
  { code: "A.5", name: "Giá trị HĐ đã ký", who: "BKS", value: "900", note: "Tỷ đồng, chưa VAT, kể cả phụ lục — xác định hệ số K (dưới 1.500 tỷ → K = 1,00)." },
  { code: "1.1", name: "Kế hoạch SL cam kết", who: "BKS", value: "500", note: "Tỷ đồng theo bản cam kết; cụm không ký cam kết thì tích “Không ký” (Tiêu chí 01 Không áp dụng)." },
  { code: "1.2", name: "SL hoàn thành", who: "BKS", value: "460", note: "Doanh thu theo sản lượng hoàn thành trong năm → tỷ lệ 92%." },
  { code: "IV.5", name: "DT theo SL hồ sơ", who: "BKS", value: "420", note: "Doanh thu theo sản lượng hồ sơ được CĐT xác nhận → IV.5 = 420 ÷ 460 = 91,3%." },
  { code: "2.2", name: "Tổng phạt", who: "BKS", value: "1,2", note: "Tổng giá trị biên bản phạt của CĐT (tỷ đồng): 1,2 = 1,2 tỷ. Không bị phạt nhập 0." },
  { code: "2.3", name: "Phạt chưa khắc phục", who: "BKS", value: "0,6", note: "Phần chưa được CĐT xóa / giảm (không lớn hơn 2.2) → 2.4 = 0,13%, 2.5 = 50%." },
  { code: "1.4", name: "Giải trình", who: "BKS", value: "Phù hợp", note: "Chỉ chọn khi SL dưới 100% kế hoạch: Phù hợp → +10% điểm Tiêu chí 01." },
  { code: "", name: "Nhận xét BKS", who: "BKS", value: "Nếu có", note: "Vd: Đã đối chiếu biên bản phạt số 03, 07, 11/2026; giải trình chậm SL do CĐT dừng hạng mục B 2 tháng (CV số 21)." },
];

export function TargetsSample() {
  return <SampleGuide title="Thông tin cụm công trình" rows={ROWS} eyebrow="Bảng nhập mẫu · BKS thiết lập" warn="Số liệu giả định để tham khảo cách nhập (đơn vị tỷ đồng, dấu phẩy là thập phân) — không phải số liệu thật." />;
}
