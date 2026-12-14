/**
 * Bộ tiêu chí KPI 7 Khối văn phòng — trích NGUYÊN VĂN từ file "KPI_Phong_ban_7_Khoi_v03.xlsx" (sheet 3, 5, 6, 7, 8.01–8.07):
 * câu chữ, đơn vị, định mức, trọng số, cách quy đổi, tham số, điều kiện khống chế, ghi chú ô nhập. Sửa ở đây = sửa mẫu "PB7".
 */
import type { BlockKpiConfig } from "./block-kpi";

export const BLOCK_KPI_PB7: BlockKpiConfig = {
  "code": "PB7",
  "name": "KPI 7 Khối văn phòng (v03)",
  "params": {
    "stepDeduct": 5,
    "bac1": 0.7,
    "bac2": 0.4,
    "khSan": 0.7,
    "khDu": 1,
    "gangSo": 2,
    "gangTru": 0.2,
    "bcSan": 0.7,
    "threshold": 85
  },
  "labels": {
    "self": "Khối tự đánh giá",
    "bks": "BKS đánh giá",
    "lead": "Ban lãnh đạo",
    "fail": "Không được xét thi đua",
    "dkkc": "Không xét thi đua tập thể",
    "pass": "Được xét thi đua"
  },
  "parts": [
    {
      "no": 1,
      "name": "Tiêu chí 1 – Tiêu chí trọng tâm",
      "weight": 25
    },
    {
      "no": 2,
      "name": "Tiêu chí 2 – An toàn, Chất lượng, Tiến độ, Hiệu quả",
      "weight": 65
    },
    {
      "no": 3,
      "name": "Tiêu chí 3 – Đánh giá của cán bộ điều hành",
      "weight": 10
    }
  ],
  "units": [
    {
      "key": "8.01",
      "blockCode": "BKS",
      "name": "Ban Kiểm soát",
      "criteria": [
        {
          "code": "1",
          "part": 1,
          "group": "TT",
          "name": "Tỷ lệ việc Ban lãnh đạo giao cho BKS có ghi hạn (biên bản họp, văn bản, email, nhóm Viber lãnh đạo) được hoàn thành đúng hạn, đạt yêu cầu",
          "unit": "%",
          "normText": "≥ 95%",
          "norm": 0.95,
          "weight": 25,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số việc hoàn thành đúng hạn, đạt yêu cầu ÷ tổng số việc được giao có ghi hạn trong năm. Từ 95%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số việc hoàn thành đúng hạn, đạt yêu cầu ÷ tổng số việc được giao có ghi hạn trong năm. Ghi tử số, mẫu số ở cột Diễn giải. Để trống: 0 điểm."
        },
        {
          "code": "2.1",
          "part": 2,
          "group": "AT",
          "name": "Số vụ vi phạm quy định Công ty bị Ban lãnh đạo nhắc nhở bằng văn bản hoặc kỷ luật",
          "unit": "Vụ",
          "normText": "0 vụ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 vụ: 100%; từ 1 vụ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.2",
          "part": 2,
          "group": "CL",
          "name": "Số văn bản BKS ban hành (quyết định, TBCVKPH, thông báo, nhắc nhở, biên bản phạt) phải hủy hoặc điều chỉnh vì áp sai căn cứ, sai quy định",
          "unit": "Văn bản",
          "normText": "Tối đa 3 văn bản/năm",
          "norm": 3,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 3 văn bản: 100%; 4: 70%; 5: 40%; từ 6: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.3",
          "part": 2,
          "group": "CL",
          "name": "Tỷ lệ sự cố trọng yếu tại công trình đã được BKS cảnh báo bằng văn bản trước khi xảy ra (sự cố trọng yếu = lỗi I.1, II.1, IV.3, IV.5 của KPI công trình)",
          "unit": "%",
          "normText": "≥ 90%",
          "norm": 0.9,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số sự cố trọng yếu đã có văn bản cảnh báo trước ÷ tổng số sự cố trọng yếu phát sinh trong năm. Từ 90%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số sự cố trọng yếu đã có văn bản cảnh báo trước ÷ tổng số sự cố trọng yếu phát sinh trong năm. Ghi tử số, mẫu số ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.4",
          "part": 2,
          "group": "TD",
          "name": "Tỷ lệ hồ sơ thuộc diện phải hậu kiểm (theo danh mục BKS trình Ban lãnh đạo duyệt) được BKS hậu kiểm, có kết luận đúng hạn",
          "unit": "%",
          "normText": "≥ 90%",
          "norm": 0.9,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số hồ sơ hậu kiểm có kết luận đúng hạn ÷ tổng số hồ sơ thuộc diện phải hậu kiểm. Từ 90%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số hồ sơ hậu kiểm có kết luận đúng hạn ÷ tổng số hồ sơ thuộc diện phải hậu kiểm. Ghi tử số, mẫu số ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.5",
          "part": 2,
          "group": "TD",
          "name": "Số kỳ báo cáo BKS không gởi hoặc gởi trễ so với quy định",
          "unit": "Kỳ",
          "normText": "Tối đa 2 kỳ/năm",
          "norm": 2,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 2 kỳ: 100%; 3: 70%; 4: 40%; từ 5: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.6",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ quy định, quy trình do BKS ban hành được áp dụng",
          "unit": "%",
          "normText": "100%",
          "norm": 1,
          "weight": 5,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số quy định, quy trình BKS ban hành đang được áp dụng ÷ tổng số quy định, quy trình BKS ban hành. Từ 100%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số quy định, quy trình BKS ban hành đang được áp dụng ÷ tổng số quy định, quy trình BKS ban hành. Ghi tử số, mẫu số ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.7",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ tồn tại, sai phạm trọng yếu sau kiểm tra của BKS được đơn vị khắc phục, không tái diễn",
          "unit": "%",
          "normText": "≥ 90%",
          "norm": 0.9,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số tồn tại, sai phạm trọng yếu đã khắc phục, không tái diễn ÷ tổng số tồn tại, sai phạm trọng yếu BKS phát hiện trong năm. Từ 90%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số tồn tại, sai phạm trọng yếu đã khắc phục, không tái diễn ÷ tổng số tồn tại, sai phạm trọng yếu BKS phát hiện trong năm. Ghi tử số, mẫu số ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.8",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ đợt kiểm tra việc thực hiện quy trình, quy định tại các BCH được làm đúng kế hoạch đã duyệt",
          "unit": "%",
          "normText": "≥ 95%",
          "norm": 0.95,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số đợt kiểm tra làm đúng kế hoạch, có biên bản ÷ tổng số đợt trong kế hoạch đã duyệt. Từ 95%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số đợt kiểm tra làm đúng kế hoạch, có biên bản ÷ tổng số đợt trong kế hoạch đã duyệt. Ghi tử số, mẫu số ở cột Diễn giải. Ban không tự ghi N/A; Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "3",
          "part": 3,
          "group": "BC",
          "name": "Kết quả đánh giá bình chọn của cán bộ điều hành công trình đối với Ban",
          "unit": "Điểm quy đổi",
          "normText": "Tỷ lệ phiếu Xuất sắc + Tốt ≥ 70%",
          "norm": null,
          "weight": 10,
          "method": "BC",
          "pct": true,
          "rule": "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu. Dưới 70%: 0 điểm; từ 70%: điểm = trọng số × tỷ lệ",
          "hint": "Tự tính từ số phiếu bình chọn: (Xuất sắc + Tốt) ÷ tổng phiếu (N/A khi chưa có phiếu). Gõ đè được. Để trống: 0 điểm."
        }
      ],
      "dkkc": [
        {
          "code": "C1",
          "text": "Vi phạm liêm chính: tham ô, nhận hối lộ, tiết lộ đơn giá, hồ sơ thầu; khai khống, ký khống, che giấu sai phạm. Khối tự phát hiện, báo Ban lãnh đạo trước khi bị thanh tra, kiểm tra thì chỉ xử lý cá nhân",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        },
        {
          "code": "C2",
          "text": "Hồ sơ đã qua BKS kiểm soát nhưng sau đó xác định khối lượng, hợp đồng không có thật",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        }
      ],
      "skipBks": true
    },
    {
      "key": "8.02",
      "blockCode": "KTKH",
      "name": "Khối Kinh tế - Kế hoạch",
      "criteria": [
        {
          "code": "1",
          "part": 1,
          "group": "TT",
          "name": "Giá trị hợp đồng trúng thầu trong năm",
          "unit": "Tỷ đồng",
          "normText": null,
          "norm": null,
          "weight": 25,
          "method": "KH",
          "pct": false,
          "rule": "Thực hiện ÷ kế hoạch: từ 100%: 100%; dưới 70%: 0; ở giữa tăng đều",
          "hint": "Nhập giá trị thực hiện trong năm (tỷ đồng, chưa VAT). Kế hoạch năm do quản trị nhập khi cấu hình đợt. Để trống: 0 điểm."
        },
        {
          "code": "2.1",
          "part": 2,
          "group": "AT",
          "name": "Số vụ vi phạm quy định Công ty bị Ban lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
          "unit": "Vụ",
          "normText": "0 vụ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 vụ: 100%; từ 1 vụ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.2",
          "part": 2,
          "group": "CL",
          "name": "Số lần trình thanh toán thầu phụ, bill HKD sai khối lượng, đơn giá hoặc điều khoản hợp đồng, dẫn đến đã chi sai",
          "unit": "Lần",
          "normText": "Tối đa 2 lần/năm",
          "norm": 2,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 2 lần: 100%; 3: 70%; 4: 40%; từ 5: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.3",
          "part": 2,
          "group": "CL",
          "name": "Số hợp đồng có DT–CP TĐ5 cao hơn TĐ2",
          "unit": "Hợp đồng",
          "normText": "0 hợp đồng/năm",
          "norm": 0,
          "weight": 10,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 hợp đồng: 100%; từ 1 hợp đồng: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.4",
          "part": 2,
          "group": "TD",
          "name": "Số đợt báo cáo sản lượng, thực chi trễ hạn hoặc thiếu chính xác",
          "unit": "Đợt",
          "normText": "Tối đa 1 đợt/năm",
          "norm": 1,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 đợt: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.5",
          "part": 2,
          "group": "TD",
          "name": "Tỷ lệ hợp đồng đã hoàn thành nhưng chưa quyết toán do vướng PLĐC, trên số hợp đồng tồn đọng chốt tại cuộc họp ngày 30/5/2026",
          "unit": "%",
          "normText": "≤ 10%",
          "norm": 0.1,
          "weight": 5,
          "method": "TN",
          "pct": true,
          "rule": "Tỷ lệ nghịch. Tỷ lệ = số hợp đồng trong danh sách còn chưa quyết toán do vướng PLĐC ÷ tổng số hợp đồng tồn đọng chốt ngày 30/5/2026. Đến 10%: 100%; mỗi 1% vượt trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số hợp đồng trong danh sách còn chưa quyết toán do vướng PLĐC ÷ tổng số hợp đồng tồn đọng chốt ngày 30/5/2026. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.6",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ hợp đồng, PLHĐ đang thi công chưa có DT–CP TĐ2 được phê duyệt",
          "unit": "%",
          "normText": "≤ 5%",
          "norm": 0.05,
          "weight": 10,
          "method": "TN",
          "pct": true,
          "rule": "Tỷ lệ nghịch. Tỷ lệ = số hợp đồng, PLHĐ đang thi công chưa có TĐ2 được duyệt ÷ tổng số hợp đồng, PLHĐ đang thi công. Đến 5%: 100%; mỗi 1% vượt trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số hợp đồng, PLHĐ đang thi công chưa có TĐ2 được duyệt ÷ tổng số hợp đồng, PLHĐ đang thi công. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.7",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ sản lượng hồ sơ so với sản lượng thực hiện của công trình trong năm",
          "unit": "%",
          "normText": "≥ 90%",
          "norm": 0.9,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = sản lượng hồ sơ ÷ sản lượng thực hiện của công trình trong năm. Từ 90%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = sản lượng hồ sơ ÷ sản lượng thực hiện của công trình trong năm. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.8",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ đề xuất vật tư, MMTB đã duyệt của BCH được Khối đáp ứng",
          "unit": "%",
          "normText": "≥ 90%",
          "norm": 0.9,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số đề xuất được đáp ứng ÷ tổng số đề xuất đã duyệt. Từ 90%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số đề xuất được đáp ứng ÷ tổng số đề xuất đã duyệt. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "3",
          "part": 3,
          "group": "BC",
          "name": "Kết quả đánh giá bình chọn của cán bộ điều hành công trình đối với Khối",
          "unit": "Điểm quy đổi",
          "normText": "Tỷ lệ phiếu Xuất sắc + Tốt ≥ 70%",
          "norm": null,
          "weight": 10,
          "method": "BC",
          "pct": true,
          "rule": "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu. Dưới 70%: 0 điểm; từ 70%: điểm = trọng số × tỷ lệ",
          "hint": "Tự tính từ số phiếu bình chọn: (Xuất sắc + Tốt) ÷ tổng phiếu (N/A khi chưa có phiếu). Gõ đè được. Để trống: 0 điểm."
        }
      ],
      "dkkc": [
        {
          "code": "C1",
          "text": "Vi phạm liêm chính: tham ô, nhận hối lộ, tiết lộ đơn giá, hồ sơ thầu; khai khống, ký khống, che giấu sai phạm. Khối tự phát hiện, báo Ban lãnh đạo trước khi bị thanh tra, kiểm tra thì chỉ xử lý cá nhân",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        },
        {
          "code": "C2",
          "text": "Ký, cam kết hợp đồng vượt thẩm quyền hoặc chưa có phê duyệt của Ban lãnh đạo",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        }
      ],
      "plan": {
        "label": "Kế hoạch đấu thầu năm",
        "example": 1200
      }
    },
    {
      "key": "8.03",
      "blockCode": "TCKT",
      "name": "Khối Tài chính - Kế toán",
      "criteria": [
        {
          "code": "1",
          "part": 1,
          "group": "TT",
          "name": "Tỷ lệ chi phí tài chính thực chi so với định mức được giao",
          "unit": "%",
          "normText": "≤ 100%",
          "norm": 1,
          "weight": 25,
          "method": "TN",
          "pct": true,
          "rule": "Tỷ lệ nghịch. Tỷ lệ = chi phí tài chính thực chi ÷ định mức chi phí tài chính được giao. Đến 100%: 100%; mỗi 1% vượt trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = chi phí tài chính thực chi ÷ định mức chi phí tài chính được giao. Ghi tử số, mẫu số ở cột Diễn giải. Để trống: 0 điểm."
        },
        {
          "code": "2.1",
          "part": 2,
          "group": "AT",
          "name": "Số vụ vi phạm quy định Công ty bị Ban lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
          "unit": "Vụ",
          "normText": "0 vụ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 vụ: 100%; từ 1 vụ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.2",
          "part": 2,
          "group": "CL",
          "name": "Số lần phát hành, gia hạn, giải tỏa chứng thư bảo lãnh, bảo hành sai nội dung hoặc trễ hạn",
          "unit": "Lần",
          "normText": "Tối đa 2 lần/năm",
          "norm": 2,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 2 lần: 100%; 3: 70%; 4: 40%; từ 5: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.3",
          "part": 2,
          "group": "CL",
          "name": "Số khoản chi trùng, chi sai đối tượng, sai số tiền so với hồ sơ được duyệt",
          "unit": "Khoản chi",
          "normText": "0 khoản chi/năm",
          "norm": 0,
          "weight": 10,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 khoản chi: 100%; từ 1 khoản chi: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.4",
          "part": 2,
          "group": "CL",
          "name": "Số vụ công nợ đã duyệt bị chậm chi trả hoặc vướng mắc mà Khối không báo cáo Ban lãnh đạo, gây ảnh hưởng đến Công ty",
          "unit": "Vụ",
          "normText": "Tối đa 1 vụ/năm",
          "norm": 1,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 vụ: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.5",
          "part": 2,
          "group": "TD",
          "name": "Số lần thất lạc, hư hỏng hồ sơ, chứng từ gốc do Khối quản lý, lưu trữ (HĐ, PLHĐ, hóa đơn, chứng từ thanh toán, HĐLĐ, bảng lương, chứng từ ký nhận…), dẫn đến không xuất trình được đúng hạn khi cơ quan thuế, kiểm toán, Ban lãnh đạo yêu cầu",
          "unit": "Lần",
          "normText": "Tối đa 1 lần/năm",
          "norm": 1,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 lần: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.6",
          "part": 2,
          "group": "TD",
          "name": "Số lần Công ty bị cơ quan thuế phạt, truy thu do Khối kê khai trễ, sai hoặc xuất hóa đơn sai",
          "unit": "Lần",
          "normText": "Tối đa 1 lần/năm",
          "norm": 1,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 lần: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.7",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ giá trị hồ sơ thanh toán CĐT đã duyệt, đến hạn, được thu về đúng hạn hoặc đã có văn bản đôn đốc, báo cáo Ban lãnh đạo khi quá hạn",
          "unit": "%",
          "normText": "≥ 95%",
          "norm": 0.95,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = (giá trị thu về đúng hạn + giá trị quá hạn đã có văn bản đôn đốc, báo cáo) ÷ tổng giá trị hồ sơ thanh toán CĐT đã duyệt, đến hạn. Từ 95%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = (giá trị thu về đúng hạn + giá trị quá hạn đã có văn bản đôn đốc, báo cáo) ÷ tổng giá trị hồ sơ thanh toán CĐT đã duyệt, đến hạn. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.8",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ chênh lệch giữa thu, chi thực tế và kế hoạch dòng tiền trong kỳ",
          "unit": "%",
          "normText": "≤ 10%",
          "norm": 0.1,
          "weight": 5,
          "method": "TN",
          "pct": true,
          "rule": "Tỷ lệ nghịch. Tỷ lệ = chênh lệch giữa thu, chi thực tế và kế hoạch ÷ kế hoạch dòng tiền trong kỳ. Đến 10%: 100%; mỗi 1% vượt trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = chênh lệch giữa thu, chi thực tế và kế hoạch ÷ kế hoạch dòng tiền trong kỳ. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "3",
          "part": 3,
          "group": "BC",
          "name": "Kết quả đánh giá bình chọn của cán bộ điều hành công trình đối với Khối",
          "unit": "Điểm quy đổi",
          "normText": "Tỷ lệ phiếu Xuất sắc + Tốt ≥ 70%",
          "norm": null,
          "weight": 10,
          "method": "BC",
          "pct": true,
          "rule": "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu. Dưới 70%: 0 điểm; từ 70%: điểm = trọng số × tỷ lệ",
          "hint": "Tự tính từ số phiếu bình chọn: (Xuất sắc + Tốt) ÷ tổng phiếu (N/A khi chưa có phiếu). Gõ đè được. Để trống: 0 điểm."
        }
      ],
      "dkkc": [
        {
          "code": "C1",
          "text": "Vi phạm liêm chính: tham ô, nhận hối lộ, tiết lộ đơn giá, hồ sơ thầu; khai khống, ký khống, che giấu sai phạm. Khối tự phát hiện, báo Ban lãnh đạo trước khi bị thanh tra, kiểm tra thì chỉ xử lý cá nhân",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        },
        {
          "code": "C2",
          "text": "Báo cáo tài chính năm bị kiểm toán độc lập đưa ý kiến ngoại trừ, từ chối hoặc trái ngược do lỗi kế toán của Khối",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        }
      ]
    },
    {
      "key": "8.04",
      "blockCode": "HCNS",
      "name": "Khối Hành chính Nhân sự - TH",
      "criteria": [
        {
          "code": "1",
          "part": 1,
          "group": "TT",
          "name": "Tỷ lệ nhân sự (tuyển mới, điều động) được đáp ứng đúng hạn theo kế hoạch, đề xuất đã duyệt",
          "unit": "%",
          "normText": "≥ 95%",
          "norm": 0.95,
          "weight": 25,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số vị trí được đáp ứng đúng hạn ÷ tổng số vị trí theo kế hoạch, đề xuất đã duyệt. Từ 95%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số vị trí được đáp ứng đúng hạn ÷ tổng số vị trí theo kế hoạch, đề xuất đã duyệt. Ghi tử số, mẫu số ở cột Diễn giải. Để trống: 0 điểm."
        },
        {
          "code": "2.1",
          "part": 2,
          "group": "AT",
          "name": "Số vụ vi phạm quy định Công ty bị Ban lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
          "unit": "Vụ",
          "normText": "0 vụ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 vụ: 100%; từ 1 vụ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.2",
          "part": 2,
          "group": "AT",
          "name": "Số vụ lộ thông tin lương, thưởng, hồ sơ nhân sự ra ngoài phạm vi được phép",
          "unit": "Vụ",
          "normText": "0 vụ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 vụ: 100%; từ 1 vụ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.3",
          "part": 2,
          "group": "CL",
          "name": "Tỷ lệ hoàn thành đúng hạn kế hoạch rà soát, cập nhật chính sách lương, thưởng, phụ cấp (văn phòng, công trường)",
          "unit": "%",
          "normText": "≥ 95%",
          "norm": 0.95,
          "weight": 5,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số hạng mục rà soát, cập nhật xong đúng hạn ÷ tổng số hạng mục trong kế hoạch năm. Từ 95%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số hạng mục rà soát, cập nhật xong đúng hạn ÷ tổng số hạng mục trong kế hoạch năm. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.4",
          "part": 2,
          "group": "CL",
          "name": "Số kỳ khảo sát mức độ hài lòng của CBNV không làm, làm trễ hoặc thiếu báo cáo",
          "unit": "Kỳ",
          "normText": "0 kỳ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 kỳ: 100%; từ 1 kỳ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.5",
          "part": 2,
          "group": "CL",
          "name": "Tỷ lệ mốc lưu trữ tư liệu hình ảnh công trình và sự kiện nội bộ, dự án hoàn thành đúng kế hoạch, đạt danh mục kiểm tra",
          "unit": "%",
          "normText": "≥ 95%",
          "norm": 0.95,
          "weight": 15,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số mốc, sự kiện đạt danh mục kiểm tra, đúng hạn ÷ tổng số mốc, sự kiện trong kế hoạch năm. Từ 95%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số mốc, sự kiện đạt danh mục kiểm tra, đúng hạn ÷ tổng số mốc, sự kiện trong kế hoạch năm. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.6",
          "part": 2,
          "group": "CL",
          "name": "Số quyết định xử phạt, truy thu của cơ quan nhà nước về lao động, BHXH",
          "unit": "Quyết định",
          "normText": "Tối đa 1 quyết định/năm",
          "norm": 1,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 quyết định: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.7",
          "part": 2,
          "group": "TD",
          "name": "Tỷ lệ quy trình, quy định hành chính – nhân sự trong kế hoạch năm được ban hành, cập nhật đúng hạn và có biên bản phổ biến",
          "unit": "%",
          "normText": "≥ 90%",
          "norm": 0.9,
          "weight": 5,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số quy trình, quy định ban hành đúng hạn, có biên bản phổ biến ÷ tổng số trong kế hoạch năm. Từ 90%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số quy trình, quy định ban hành đúng hạn, có biên bản phổ biến ÷ tổng số trong kế hoạch năm. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.8",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ chi phí hành chính thực chi (tiện ích, văn phòng phẩm, vé máy bay, công tác phí, hành chính công trình) so với ngân sách được duyệt",
          "unit": "%",
          "normText": "≤ 100%",
          "norm": 1,
          "weight": 10,
          "method": "TN",
          "pct": true,
          "rule": "Tỷ lệ nghịch. Tỷ lệ = chi phí hành chính thực chi ÷ ngân sách được duyệt. Đến 100%: 100%; mỗi 1% vượt trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = chi phí hành chính thực chi ÷ ngân sách được duyệt. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.9",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ nhân sự nghỉ việc trong năm",
          "unit": "%",
          "normText": "≤ 10%",
          "norm": 0.1,
          "weight": 5,
          "method": "TN",
          "pct": true,
          "rule": "Tỷ lệ nghịch. Tỷ lệ = số nhân sự nghỉ việc trong năm ÷ quân số bình quân năm. Đến 10%: 100%; mỗi 1% vượt trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số nhân sự nghỉ việc trong năm ÷ quân số bình quân năm. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "3",
          "part": 3,
          "group": "BC",
          "name": "Kết quả đánh giá bình chọn của cán bộ điều hành công trình đối với Khối",
          "unit": "Điểm quy đổi",
          "normText": "Tỷ lệ phiếu Xuất sắc + Tốt ≥ 70%",
          "norm": null,
          "weight": 10,
          "method": "BC",
          "pct": true,
          "rule": "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu. Dưới 70%: 0 điểm; từ 70%: điểm = trọng số × tỷ lệ",
          "hint": "Tự tính từ số phiếu bình chọn: (Xuất sắc + Tốt) ÷ tổng phiếu (N/A khi chưa có phiếu). Gõ đè được. Để trống: 0 điểm."
        }
      ],
      "dkkc": [
        {
          "code": "C1",
          "text": "Vi phạm liêm chính: tham ô, nhận hối lộ, tiết lộ đơn giá, hồ sơ thầu; khai khống, ký khống, che giấu sai phạm. Khối tự phát hiện, báo Ban lãnh đạo trước khi bị thanh tra, kiểm tra thì chỉ xử lý cá nhân",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        },
        {
          "code": "C2",
          "text": "Để xảy ra tranh chấp lao động tập thể, đình công do sai phạm chính sách lao động thuộc lỗi của Khối; hoặc gian lận hồ sơ lương, BHXH",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        }
      ]
    },
    {
      "key": "8.05",
      "blockCode": "KYTH",
      "name": "Khối Kỹ thuật",
      "criteria": [
        {
          "code": "1",
          "part": 1,
          "group": "TT",
          "name": "Mức độ hoàn thành đúng hạn hồ sơ BPTC, bản vẽ, giải pháp kỹ thuật trọng yếu theo danh sách hồ sơ phải cấp trong năm (Khối lập, Ban Kiểm soát xác nhận)",
          "unit": "%",
          "normText": "≥ 95%",
          "norm": 0.95,
          "weight": 25,
          "method": "KT1",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số hồ sơ hoàn thành đúng hạn ÷ tổng số hồ sơ trong danh sách năm. Từ 95%: 100%; mỗi 1% thiếu trừ 5% điểm. Trễ quá 2 mốc đường găng: trừ thêm 20% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số hồ sơ hoàn thành đúng hạn ÷ tổng số hồ sơ trong danh sách năm. Ghi tử số, mẫu số ở cột Diễn giải. Để trống: 0 điểm.",
          "gang": {
            "name": "Số mốc đường găng bị trễ do Khối (dùng tính trừ thêm ở Tiêu chí 1)",
            "unit": "Mốc",
            "hint": "Đếm số mốc đường găng của các dự án bị trễ do hồ sơ của Khối. Vượt số mốc cho phép thì Tiêu chí 1 trừ thêm."
          }
        },
        {
          "code": "2.1",
          "part": 2,
          "group": "AT",
          "name": "Số vụ vi phạm quy định Công ty bị Ban lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
          "unit": "Vụ",
          "normText": "0 vụ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 vụ: 100%; từ 1 vụ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.2",
          "part": 2,
          "group": "CL",
          "name": "Số vụ BPTC, bản vẽ, giải pháp của Khối sai, không phù hợp thực tế, dẫn đến phát sinh chi phí sửa chữa, mất an toàn hoặc gián đoạn thi công",
          "unit": "Vụ",
          "normText": "Tối đa 2 vụ/năm",
          "norm": 2,
          "weight": 15,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 2 vụ: 100%; 3: 70%; 4: 40%; từ 5: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.3",
          "part": 2,
          "group": "CL",
          "name": "Số bộ hồ sơ thiết kế (dự án Khối chủ trì quản lý thiết kế), shop drawing do Khối lập bị CĐT, TVGS, đơn vị thẩm tra trả lại từ lần thứ 2 (mỗi bộ tính 1 lần)",
          "unit": "Bộ hồ sơ",
          "normText": "Tối đa 4 bộ hồ sơ/năm",
          "norm": 4,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 4 bộ hồ sơ: 100%; 5: 70%; 6: 40%; từ 7: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.4",
          "part": 2,
          "group": "TD",
          "name": "Số hồ sơ kỹ thuật dự thầu (BPTC, tiến độ, tổ chức mặt bằng) giao Khối Kinh tế - Kế hoạch trễ hạn yêu cầu",
          "unit": "Hồ sơ",
          "normText": "Tối đa 1 hồ sơ/năm",
          "norm": 1,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 hồ sơ: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.5",
          "part": 2,
          "group": "TD",
          "name": "Số lần Khối không tham gia nghiệm thu cấu kiện đặc biệt (tầng hầm, dầm, sàn chuyển, sàn cao, bê tông khối lớn, nhà mẫu, tầng mẫu…) khi BCH đã báo lịch trước qua email hoặc nhóm Viber lãnh đạo",
          "unit": "Lần",
          "normText": "Tối đa 1 lần/năm",
          "norm": 1,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 lần: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.6",
          "part": 2,
          "group": "HQ",
          "name": "Số buổi đào tạo kỹ thuật thi công tại dự án do Khối tổ chức, có tài liệu, điểm danh, đánh giá sau đào tạo",
          "unit": "Buổi",
          "normText": "Tối thiểu 8 buổi/năm",
          "norm": 8,
          "weight": 5,
          "method": "TMIN",
          "pct": false,
          "rule": "Tỷ lệ thuận. Điểm = số đạt ÷ 8 (tối đa 100%)",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.7",
          "part": 2,
          "group": "HQ",
          "name": "Tỷ lệ hoàn thành việc chủ trì quản lý kiến trúc, kết cấu, nhận diện thương hiệu tại các dự án được giao hoặc dự án đặc thù theo yêu cầu của Ban lãnh đạo",
          "unit": "%",
          "normText": "≥ 90%",
          "norm": 0.9,
          "weight": 10,
          "method": "TT",
          "pct": true,
          "rule": "Tỷ lệ thuận. Tỷ lệ = số việc hoàn thành ÷ tổng số việc được giao. Từ 90%: 100%; mỗi 1% thiếu trừ 5% điểm",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số việc hoàn thành ÷ tổng số việc được giao. Ghi tử số, mẫu số ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.8",
          "part": 2,
          "group": "HQ",
          "name": "Số giải pháp tối ưu thiết kế, BPTC được Ban lãnh đạo duyệt áp dụng, triển khai, có bảng tính hiệu quả được Khối Kinh tế - Kế hoạch xác nhận",
          "unit": "Giải pháp",
          "normText": "Tối thiểu 2 giải pháp/năm",
          "norm": 2,
          "weight": 10,
          "method": "TMIN",
          "pct": false,
          "rule": "Tỷ lệ thuận. Điểm = số đạt ÷ 2 (tối đa 100%)",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "3",
          "part": 3,
          "group": "BC",
          "name": "Kết quả đánh giá bình chọn của cán bộ điều hành công trình đối với Khối",
          "unit": "Điểm quy đổi",
          "normText": "Tỷ lệ phiếu Xuất sắc + Tốt ≥ 70%",
          "norm": null,
          "weight": 10,
          "method": "BC",
          "pct": true,
          "rule": "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu. Dưới 70%: 0 điểm; từ 70%: điểm = trọng số × tỷ lệ",
          "hint": "Tự tính từ số phiếu bình chọn: (Xuất sắc + Tốt) ÷ tổng phiếu (N/A khi chưa có phiếu). Gõ đè được. Để trống: 0 điểm."
        }
      ],
      "dkkc": [
        {
          "code": "C1",
          "text": "Vi phạm liêm chính: tham ô, nhận hối lộ, tiết lộ đơn giá, hồ sơ thầu; khai khống, ký khống, che giấu sai phạm. Khối tự phát hiện, báo Ban lãnh đạo trước khi bị thanh tra, kiểm tra thì chỉ xử lý cá nhân",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        },
        {
          "code": "C2",
          "text": "Sự cố kết cấu, sập đổ do BPTC, bản vẽ của Khối",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        }
      ]
    },
    {
      "key": "8.06",
      "blockCode": "HTNT",
      "name": "Khối Hoàn thiện - Nội thất",
      "criteria": [
        {
          "code": "1",
          "part": 1,
          "group": "TT",
          "name": "Giá trị sản lượng hoàn thiện – nội thất do Khối thực hiện, đã bàn giao trong năm (chưa VAT)",
          "unit": "Tỷ đồng",
          "normText": null,
          "norm": null,
          "weight": 25,
          "method": "KH",
          "pct": false,
          "rule": "Thực hiện ÷ kế hoạch: từ 100%: 100%; dưới 70%: 0; ở giữa tăng đều",
          "hint": "Nhập giá trị thực hiện trong năm (tỷ đồng, chưa VAT). Kế hoạch năm do quản trị nhập khi cấu hình đợt. Để trống: 0 điểm."
        },
        {
          "code": "2.1",
          "part": 2,
          "group": "AT",
          "name": "Số lượt người lao động của NTP, tổ đội hoàn thiện do Khối đưa vào công trường bị BCH từ chối hoặc đình chỉ vì chưa đủ điều kiện an toàn (chưa huấn luyện ATLĐ; thiếu hồ sơ, thẻ, BHLĐ; thiết bị không đạt)",
          "unit": "Lượt người",
          "normText": "Tối đa 2 lượt người/năm",
          "norm": 2,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 2 lượt người: 100%; 3: 70%; 4: 40%; từ 5: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.2",
          "part": 2,
          "group": "CL",
          "name": "Số lần CĐT, TVGS từ chối mẫu vật liệu, phòng mẫu, hoặc trả lại shop drawing từ lần thứ 2, vì không đúng hồ sơ thiết kế, chỉ dẫn kỹ thuật",
          "unit": "Lần",
          "normText": "Tối đa 6 lần/năm",
          "norm": 6,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 6 lần: 100%; 7: 70%; 8: 40%; từ 9: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.3",
          "part": 2,
          "group": "CL",
          "name": "Số lô hàng về công trường bị trả về hoặc bị lập TBCVKPH do lỗi sản xuất, sai kích thước, sai chủng loại so với shop drawing đã duyệt",
          "unit": "Lô hàng",
          "normText": "Tối đa 4 lô hàng/năm",
          "norm": 4,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 4 lô hàng: 100%; 5: 70%; 6: 40%; từ 7: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.4",
          "part": 2,
          "group": "CL",
          "name": "Số lần hạng mục, sản phẩm hoàn thiện bị CĐT, TVGS từ chối nghiệm thu do lỗi sản phẩm, vật liệu, shop drawing hoặc do NTP Khối quản lý",
          "unit": "Lần",
          "normText": "Tối đa 4 lần/năm",
          "norm": 4,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 4 lần: 100%; 5: 70%; 6: 40%; từ 7: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.5",
          "part": 2,
          "group": "TD",
          "name": "Số lần hàng hoàn thiện – nội thất về công trường trễ so với kế hoạch Khối đã gởi BCH, hoặc NTP, tổ đội hoàn thiện thiếu nhân lực so với cam kết (có biên bản của BCH), làm ảnh hưởng tiến độ công trình",
          "unit": "Lần",
          "normText": "Tối đa 5 lần/năm",
          "norm": 5,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 5 lần: 100%; 6: 70%; 7: 40%; từ 8: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.6",
          "part": 2,
          "group": "TD",
          "name": "Số mốc tiến độ hoàn thiện, phòng mẫu bị trễ do nguyên nhân thuộc Khối (shop drawing, mẫu, sản xuất, cung ứng, NTP, không đôn đốc BCH…); không đếm lại lần đã tính ở tiêu chí 2.5",
          "unit": "Mốc",
          "normText": "Tối đa 5 mốc/năm",
          "norm": 5,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 5 mốc: 100%; 6: 70%; 7: 40%; từ 8: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.7",
          "part": 2,
          "group": "HQ",
          "name": "Số công trình Khối chậm hoặc không giải trình được với CĐT về chi phí khi đổi mẫu vật liệu làm thay đổi cấu tạo giá; hoặc có đề xuất thầu phụ gởi Khối Kinh tế - Kế hoạch không đạt yêu cầu phê duyệt",
          "unit": "Công trình",
          "normText": "Tối đa 1 công trình/năm",
          "norm": 1,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 công trình: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.8",
          "part": 2,
          "group": "HQ",
          "name": "Số lần CĐT phạt, khấu trừ tiền phần hoàn thiện – nội thất do lỗi chất lượng, tiến độ thuộc Khối",
          "unit": "Lần",
          "normText": "Tối đa 2 lần/năm",
          "norm": 2,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 2 lần: 100%; 3: 70%; 4: 40%; từ 5: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "3",
          "part": 3,
          "group": "BC",
          "name": "Kết quả đánh giá bình chọn của cán bộ điều hành công trình đối với Khối",
          "unit": "Điểm quy đổi",
          "normText": "Tỷ lệ phiếu Xuất sắc + Tốt ≥ 70%",
          "norm": null,
          "weight": 10,
          "method": "BC",
          "pct": true,
          "rule": "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu. Dưới 70%: 0 điểm; từ 70%: điểm = trọng số × tỷ lệ",
          "hint": "Tự tính từ số phiếu bình chọn: (Xuất sắc + Tốt) ÷ tổng phiếu (N/A khi chưa có phiếu). Gõ đè được. Để trống: 0 điểm."
        }
      ],
      "dkkc": [
        {
          "code": "C1",
          "text": "Vi phạm liêm chính: tham ô, nhận hối lộ, tiết lộ đơn giá, hồ sơ thầu; khai khống, ký khống, che giấu sai phạm. Khối tự phát hiện, báo Ban lãnh đạo trước khi bị thanh tra, kiểm tra thì chỉ xử lý cá nhân",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        },
        {
          "code": "C2",
          "text": "Cháy nổ, tai nạn lao động từ mức nặng trở lên tại khu vực Khối trực tiếp tổ chức thi công",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        }
      ],
      "plan": {
        "label": "Kế hoạch kinh doanh năm",
        "example": 150
      }
    },
    {
      "key": "8.07",
      "blockCode": "CNCDS",
      "name": "Khối Công nghệ và Chuyển đổi số",
      "criteria": [
        {
          "code": "1",
          "part": 1,
          "group": "TT",
          "name": "Số dự án chuyển đổi số đưa vào sử dụng đúng thời gian đã cam kết với Ban lãnh đạo",
          "unit": "Dự án",
          "normText": "Bằng số dự án có mốc đưa vào sử dụng trong năm",
          "norm": 1,
          "weight": 25,
          "method": "CN1",
          "pct": true,
          "rule": "Tỷ lệ = số dự án đưa vào sử dụng đúng hạn ÷ số dự án có mốc trong năm. 100%: 100%; mỗi 10% thiếu trừ 15% điểm; dưới 50%: 0",
          "hint": "Nhập tỷ lệ %, ví dụ 92%. Tỷ lệ = số dự án đưa vào sử dụng đúng hạn ÷ số dự án có mốc trong năm. Ghi tử số, mẫu số ở cột Diễn giải. Để trống: 0 điểm."
        },
        {
          "code": "2.1",
          "part": 2,
          "group": "AT",
          "name": "Số vụ vi phạm quy định Công ty bị Ban lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
          "unit": "Vụ",
          "normText": "0 vụ/năm",
          "norm": 0,
          "weight": 5,
          "method": "D2",
          "pct": false,
          "rule": "Đạt/Không đạt: 0 vụ: 100%; từ 1 vụ: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.2",
          "part": 2,
          "group": "AT",
          "name": "Số vụ virus, mã độc, mất hoặc lộ dữ liệu (ảnh hưởng từ 2 máy trở lên hoặc dữ liệu dùng chung), hoặc bị cơ quan chức năng phạt vì vi phạm bản quyền phần mềm",
          "unit": "Vụ",
          "normText": "Tối đa 1 vụ/năm",
          "norm": 1,
          "weight": 15,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 vụ: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.3",
          "part": 2,
          "group": "CL",
          "name": "Số lần hệ thống dùng chung (mạng, email, máy chủ, phần mềm) ngừng quá 04 giờ làm việc do lỗi nội bộ (không tính sự cố nhà mạng, điện lực có xác nhận)",
          "unit": "Lần",
          "normText": "Tối đa 1 lần/năm",
          "norm": 1,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 1 lần: 100%; 2: 70%; 3: 40%; từ 4: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.4",
          "part": 2,
          "group": "CL",
          "name": "Số người nghỉ việc còn tài khoản email, phần mềm, thư mục dữ liệu dùng chung hoạt động quá 01 ngày làm việc kể từ ngày nghỉ trên thông báo của Khối Hành chính Nhân sự - TH",
          "unit": "Người",
          "normText": "Tối đa 2 người/năm",
          "norm": 2,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 2 người: 100%; 3: 70%; 4: 40%; từ 5: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.5",
          "part": 2,
          "group": "TD",
          "name": "Số yêu cầu hỗ trợ CNTT xử lý quá hạn kể từ khi nhận phản ánh (sự cố nghiêm trọng quá 04 giờ, thông thường quá 01 ngày làm việc)",
          "unit": "Yêu cầu",
          "normText": "Tối đa 4 yêu cầu/năm",
          "norm": 4,
          "weight": 10,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 4 yêu cầu: 100%; 5: 70%; 6: 40%; từ 7: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.6",
          "part": 2,
          "group": "TD",
          "name": "Số CBNV mới chưa được cấp đủ máy tính, email, tài khoản theo quy định vào ngày nhận việc (khi Khối Hành chính Nhân sự - TH báo trước tối thiểu 02 ngày làm việc)",
          "unit": "Người",
          "normText": "Tối đa 4 người/năm",
          "norm": 4,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 4 người: 100%; 5: 70%; 6: 40%; từ 7: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.7",
          "part": 2,
          "group": "HQ",
          "name": "Số quy trình được số hóa, dùng chính thức thay giấy, Excel, Word, hoặc sáng kiến được áp dụng mang lại hiệu quả (được Khối sử dụng xác nhận dùng ổn định sau 03 tháng)",
          "unit": "Quy trình, sáng kiến",
          "normText": "Tối thiểu 5 quy trình, sáng kiến/năm",
          "norm": 5,
          "weight": 10,
          "method": "TMIN",
          "pct": false,
          "rule": "Tỷ lệ thuận. Điểm = số đạt ÷ 5 (tối đa 100%)",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "2.8",
          "part": 2,
          "group": "HQ",
          "name": "Số lỗi phần mềm, hệ thống được phản ánh mà quá 02 ngày làm việc chưa khắc phục (không tính lỗi của nhà cung cấp bên ngoài đã báo hãng trong 04 giờ và báo Ban lãnh đạo)",
          "unit": "Lỗi",
          "normText": "Tối đa 4 lỗi/năm",
          "norm": 4,
          "weight": 5,
          "method": "BT",
          "pct": false,
          "rule": "Bậc thang: đến 4 lỗi: 100%; 5: 70%; 6: 40%; từ 7: 0",
          "hint": "Đếm số lần, số vụ trong năm; không phát sinh nhập 0. Ghi số chứng từ ở cột Diễn giải. Khối không tự ghi N/A; BKS, Ban lãnh đạo quyết định N/A. Để trống: 0 điểm."
        },
        {
          "code": "3",
          "part": 3,
          "group": "BC",
          "name": "Kết quả đánh giá bình chọn của cán bộ điều hành công trình đối với Khối",
          "unit": "Điểm quy đổi",
          "normText": "Tỷ lệ phiếu Xuất sắc + Tốt ≥ 70%",
          "norm": null,
          "weight": 10,
          "method": "BC",
          "pct": true,
          "rule": "Tỷ lệ = (phiếu Xuất sắc + phiếu Tốt) ÷ tổng phiếu. Dưới 70%: 0 điểm; từ 70%: điểm = trọng số × tỷ lệ",
          "hint": "Tự tính từ số phiếu bình chọn: (Xuất sắc + Tốt) ÷ tổng phiếu (N/A khi chưa có phiếu). Gõ đè được. Để trống: 0 điểm."
        }
      ],
      "dkkc": [
        {
          "code": "C1",
          "text": "Vi phạm liêm chính: tham ô, nhận hối lộ, tiết lộ đơn giá, hồ sơ thầu; khai khống, ký khống, che giấu sai phạm. Khối tự phát hiện, báo Ban lãnh đạo trước khi bị thanh tra, kiểm tra thì chỉ xử lý cá nhân",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        },
        {
          "code": "C2",
          "text": "Mất dữ liệu lõi của Công ty không khôi phục được, hoặc lộ dữ liệu ra ngoài",
          "hint": "Nhập số vụ có kết luận bằng văn bản; không có nhập 0."
        }
      ]
    }
  ]
};
