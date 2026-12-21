"use client";
import { SampleGuide, type SampleRow } from "@/components/sample-guide";

/** Bảng mẫu phiếu đề xuất khen thưởng (Cấp 1) — nội dung GIẢ ĐỊNH để tham khảo cách viết từng mục */
const ROWS: SampleRow[] = [
  { code: "I", name: "Thâm niên", who: "Cấp 1", value: "3 năm 6 tháng", note: "Tính đến ngày lập phiếu, theo ngày vào công ty trong hồ sơ CBNV." },
  { code: "I", name: "Nội dung khen thưởng đề xuất", who: "Cấp 1", value: "Chọn 1 danh hiệu", note: "Bắt buộc chọn; danh hiệu “Khác” thì ghi rõ tên danh hiệu." },
  { code: "II", name: "Vì sao xứng đáng được khen thưởng", who: "Cấp 1", value: "2–3 câu", note: "Vd: Phụ trách QS cụm Downtown, quyết toán 4 HĐ trước hạn 20 ngày, thu hồi công nợ 12,5 tỷ; không để phát sinh biên bản phạt về hồ sơ thanh toán trong năm." },
  { code: "III.1", name: "Nội dung công việc", who: "Cấp 1", value: "Quyết toán HĐ", note: "Vd: Lập và bảo vệ hồ sơ quyết toán 4 HĐ (tổng 186 tỷ) với CĐT." },
  { code: "III.1", name: "Kết quả", who: "Cấp 1", value: "Có số liệu", note: "Vd: CĐT ký quyết toán 4/4 HĐ, trước hạn 20 ngày; giá trị được duyệt 99,2% giá trị đề nghị." },
  { code: "III.1", name: "Minh chứng", who: "Cấp 1", value: "Số văn bản", note: "Vd: Biên bản quyết toán số 15/BBQT ngày 28/10; email xác nhận của CĐT ngày 30/10." },
  { code: "III.1", name: "Ghi chú", who: "Cấp 1", value: "Nếu có", note: "Vd: Làm việc với 2 đơn vị tư vấn trong 3 tuần cao điểm." },
  { code: "IV", name: "Ưu điểm", who: "Cấp 1", value: "2–3 ý", note: "Vd: Chủ động, nắm chắc hợp đồng; phối hợp tốt với CĐT và tư vấn; hướng dẫn 2 nhân viên mới." },
  { code: "IV", name: "Nhược điểm", who: "Cấp 1", value: "1–2 ý", note: "Vd: Báo cáo tuần đôi khi nộp trễ 1 ngày trong giai đoạn cao điểm." },
  { code: "V", name: "Điều kiện đề cử", who: "Cấp 1", value: "Tích đủ ô", note: "Chỉ tích ô đúng thực tế; thiếu điều kiện nào thì không đề xuất." },
  { code: "VI", name: "Ý kiến người đứng đầu", who: "Cấp 1", value: "Nhận xét + ưu tiên", note: "Vd: Đồng ý đề xuất; xếp Ưu tiên 1 trong cụm vì kết quả quyết toán vượt kế hoạch." },
];

export function NominationSample() {
  return <SampleGuide title="Phiếu đề xuất khen thưởng" rows={ROWS} eyebrow="Bảng nhập mẫu · Cấp 1 – Đại diện đề xuất" warn="Nội dung giả định để tham khảo cách viết — không phải hồ sơ thật. Ghi ngắn gọn, có số liệu và văn bản minh chứng." />;
}
