/** Bộ tiêu chí KPI 7 Khối văn phòng — V08, trích từ file "KPI_Phong_ban_7_Khoi_V08.xlsx" (sheet 3.1–3.4, 4.01–4.07). Sinh bằng công cụ trích — không sửa tay. */
import type { BlockKpiConfig } from "./block-kpi";

export const BLOCK_KPI_PB7_V08: BlockKpiConfig = {
 "code": "PB7-V08",
 "name": "KPI 7 Khối văn phòng – V08",
 "params": {
  "version": 8,
  "threshold": 80,
  "khSan": 0.75,
  "khBuoc": 0.05,
  "gtHet": 0.1,
  "gangSo": 2,
  "gangTru": 0.2,
  "bcSan": 0,
  "bcTot": 0.8,
  "stepDeduct": 5,
  "bac1": 0.7,
  "bac2": 0.4,
  "khDu": 1,
  "tlMin": 0.7,
  "tc1Bands": [
   {
    "min": 0,
    "score": 0
   },
   {
    "min": 0.75,
    "score": 15
   },
   {
    "min": 0.8,
    "score": 16
   },
   {
    "min": 0.85,
    "score": 17
   },
   {
    "min": 0.9,
    "score": 18
   },
   {
    "min": 0.95,
    "score": 19
   },
   {
    "min": 1,
    "score": 20
   }
  ],
  "rankScores": [
   {
    "rank": 1,
    "score": 30
   },
   {
    "rank": 2,
    "score": 25
   },
   {
    "rank": 3,
    "score": 20
   },
   {
    "rank": 4,
    "score": 15
   },
   {
    "rank": 5,
    "score": 10
   },
   {
    "rank": 6,
    "score": 5
   },
   {
    "rank": 7,
    "score": 0
   }
  ],
  "grades": [
   {
    "label": "Xuất sắc",
    "min": 90
   },
   {
    "label": "Tốt",
    "min": 80
   }
  ]
 },
 "labels": {
  "self": "Khối tự đánh giá",
  "bks": "BKS đánh giá",
  "lead": "Ban Lãnh đạo",
  "pending": "Chưa đánh giá",
  "pass": "Tốt",
  "fail": "Không được xét",
  "dkkc": "Không được xét"
 },
 "parts": [
  {
   "no": 1,
   "name": "Tiêu chí 01 – Tiêu chí trọng tâm",
   "weight": 20
  },
  {
   "no": 2,
   "name": "Tiêu chí 02 – Đánh giá của cán bộ ban điều hành",
   "weight": 30
  },
  {
   "no": 3,
   "name": "Tiêu chí 03 – An toàn – Chất lượng – Tiến độ – Hiệu quả",
   "weight": 50
  }
 ],
 "units": [
  {
   "key": "4.01",
   "blockCode": "BKS",
   "name": "Ban Kiểm soát",
   "criteria": [
    {
     "code": "1",
     "part": 1,
     "group": "TT",
     "name": "Tỷ lệ việc Ban Lãnh đạo giao cho BKS có ghi hạn (biên bản họp, văn bản, email, nhóm Viber lãnh đạo) được hoàn thành đúng hạn, đạt yêu cầu",
     "unit": "%",
     "normText": "95%",
     "norm": 0.95,
     "weight": 20.0,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 95%, thực tế 85% → 20 × 85% ÷ 95% = 17.89 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 20 điểm."
    },
    {
     "code": "2",
     "part": 2,
     "group": "BC",
     "name": "Kết quả đánh giá bình chọn của cán bộ ban điều hành công trình đối với Ban",
     "unit": "Xếp hạng",
     "normText": "—",
     "norm": null,
     "weight": 30.0,
     "method": "BC",
     "pct": false,
     "rule": "Điểm theo xếp hạng điểm phiếu bình chọn giữa các Khối.",
     "hint": "Tự lấy theo xếp hạng điểm phiếu bình chọn của cán bộ ban điều hành công trình (điểm phiếu = Xuất sắc + 0,8 × Tốt). Hạng 1: 30 điểm, mỗi hạng sau giảm 5 điểm, hạng 7: 0 điểm."
    },
    {
     "code": "3.1",
     "part": 3,
     "group": "AT",
     "name": "Số vụ vi phạm quy định Công ty bị Ban Lãnh đạo nhắc nhở bằng văn bản hoặc kỷ luật",
     "unit": "Vụ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 vụ: 0 điểm.\nVí dụ: Hạn mức 0 vụ, điểm tối đa 4: 0 vụ → 4 điểm; 1 vụ → 0 điểm."
    },
    {
     "code": "3.2",
     "part": 3,
     "group": "CL",
     "name": "Số văn bản BKS ban hành (quyết định, TBCVKPH, thông báo, nhắc nhở, biên bản phạt) phải hủy hoặc điều chỉnh vì áp sai căn cứ, sai quy định",
     "unit": "Văn bản",
     "normText": "3",
     "norm": 3.0,
     "weight": 8.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số văn bản phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 3 văn bản, điểm tối đa 8: 0 văn bản → 8; 1 văn bản → 6.00; 3 văn bản → 2.00; từ 4 văn bản → 0 điểm."
    },
    {
     "code": "3.3",
     "part": 3,
     "group": "CL",
     "name": "Tỷ lệ sự cố trọng yếu tại công trình đã được BKS cảnh báo bằng văn bản trước khi xảy ra (sự cố trọng yếu = lỗi I.1, II.1, IV.2, IV.4 của KPI công trình)",
     "unit": "%",
     "normText": "90%",
     "norm": 0.9,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 90%, thực tế 80% → 7.5 × 80% ÷ 90% = 6.67 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    },
    {
     "code": "3.4",
     "part": 3,
     "group": "TD",
     "name": "Tỷ lệ hồ sơ thuộc diện phải hậu kiểm (theo danh mục BKS trình Ban Lãnh đạo duyệt) được BKS hậu kiểm, có kết luận đúng hạn",
     "unit": "%",
     "normText": "90%",
     "norm": 0.9,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 90%, thực tế 80% → 7.5 × 80% ÷ 90% = 6.67 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    },
    {
     "code": "3.5",
     "part": 3,
     "group": "TD",
     "name": "Số kỳ báo cáo BKS không gởi hoặc gởi trễ so với quy định",
     "unit": "Kỳ",
     "normText": "2",
     "norm": 2.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số kỳ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 2 kỳ, điểm tối đa 4: 0 kỳ → 4; 1 kỳ → 2.67; 2 kỳ → 1.33; từ 3 kỳ → 0 điểm."
    },
    {
     "code": "3.6",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ quy định, quy trình do BKS ban hành được áp dụng",
     "unit": "%",
     "normText": "100%",
     "norm": 1.0,
     "weight": 4.0,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 100%, thực tế 90% → 4 × 90% ÷ 100% = 3.60 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 4 điểm."
    },
    {
     "code": "3.7",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ tồn tại, sai phạm trọng yếu sau kiểm tra của BKS được đơn vị khắc phục, không tái diễn",
     "unit": "%",
     "normText": "90%",
     "norm": 0.9,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 90%, thực tế 80% → 7.5 × 80% ÷ 90% = 6.67 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    },
    {
     "code": "3.8",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ đợt kiểm tra việc thực hiện quy trình, quy định tại các BCH được làm đúng kế hoạch đã duyệt",
     "unit": "%",
     "normText": "95%",
     "norm": 0.95,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 95%, thực tế 85% → 7.5 × 85% ÷ 95% = 6.71 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    }
   ],
   "dkkc": [],
   "skipBks": true
  },
  {
   "key": "4.02",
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
     "weight": 20.0,
     "method": "KH",
     "pct": false,
     "rule": "Tỷ lệ = thực hiện ÷ kế hoạch, chấm theo bậc (75% → 15 … từ 100% → 20 điểm).",
     "hint": "Cách nhập: Nhập giá trị thực hiện trong năm, tỷ đồng và Kế hoạch năm.\nTính điểm: Tỷ lệ = thực hiện ÷ kế hoạch, chấm theo bậc; từ 100%: điểm cao nhất.\nVí dụ: Kế hoạch 1.200 tỷ, thực hiện 1.020 tỷ = 85% → 17.00 điểm."
    },
    {
     "code": "2",
     "part": 2,
     "group": "BC",
     "name": "Kết quả đánh giá bình chọn của cán bộ ban điều hành công trình đối với Khối",
     "unit": "Xếp hạng",
     "normText": "—",
     "norm": null,
     "weight": 30.0,
     "method": "BC",
     "pct": false,
     "rule": "Điểm theo xếp hạng điểm phiếu bình chọn giữa các Khối.",
     "hint": "Tự lấy theo xếp hạng điểm phiếu bình chọn của cán bộ ban điều hành công trình (điểm phiếu = Xuất sắc + 0,8 × Tốt). Hạng 1: 30 điểm, mỗi hạng sau giảm 5 điểm, hạng 7: 0 điểm."
    },
    {
     "code": "3.1",
     "part": 3,
     "group": "AT",
     "name": "Số vụ vi phạm quy định Công ty bị Ban Lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
     "unit": "Vụ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 vụ: 0 điểm.\nVí dụ: Hạn mức 0 vụ, điểm tối đa 4: 0 vụ → 4 điểm; 1 vụ → 0 điểm."
    },
    {
     "code": "3.2",
     "part": 3,
     "group": "CL",
     "name": "Số lần trình thanh toán thầu phụ, bill HKD sai khối lượng, đơn giá hoặc điều khoản hợp đồng, dẫn đến đã chi sai",
     "unit": "Lần",
     "normText": "2",
     "norm": 2.0,
     "weight": 8.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 2 lần, điểm tối đa 8: 0 lần → 8; 1 lần → 5.33; 2 lần → 2.67; từ 3 lần → 0 điểm."
    },
    {
     "code": "3.3",
     "part": 3,
     "group": "CL",
     "name": "Số vụ sai sót trong lập dự toán, DT–CP TĐ2 hoặc giao thầu (tính thiếu khối lượng, sai đơn giá, giao trùng phạm vi công việc giữa các thầu phụ/tổ đội) làm phát sinh tăng chi phí",
     "unit": "Vụ",
     "normText": "1",
     "norm": 1.0,
     "weight": 7.5,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Từ 0 đến 1 vụ: đủ điểm; từ 2 vụ: 0 điểm.\nVí dụ: Hạn mức 1 vụ, điểm tối đa 7.5: 1 vụ → 7.5 điểm; 2 vụ → 0 điểm."
    },
    {
     "code": "3.4",
     "part": 3,
     "group": "TD",
     "name": "Số đợt báo cáo sản lượng, thực chi trễ hạn hoặc thiếu chính xác",
     "unit": "Đợt",
     "normText": "1",
     "norm": 1.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số đợt phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 đợt, điểm tối đa 4: 0 đợt → 4; 1 đợt → 2.00; từ 2 đợt → 0 điểm."
    },
    {
     "code": "3.5",
     "part": 3,
     "group": "TD",
     "name": "Tỷ lệ hợp đồng đã hoàn thành nhưng chưa quyết toán do vướng PLĐC, trên số hợp đồng tồn đọng chốt tại cuộc họp ngày 30/5/2026",
     "unit": "%",
     "normText": "10%",
     "norm": 0.1,
     "weight": 4.0,
     "method": "TN",
     "pct": true,
     "rule": "Trong mục tiêu: đủ điểm; vượt 5 điểm %: còn 50%; vượt từ 10 điểm %: 0 điểm.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải.\nTính điểm: Trong mục tiêu: đủ điểm. Vượt 5 điểm %: còn 50% điểm; vượt từ 10 điểm %: 0 điểm.\nVí dụ: Mục tiêu ≤ 10%, điểm tối đa 4: thực tế 12% → 3.20; 15% → 2.00; từ 20% → 0 điểm."
    },
    {
     "code": "3.6",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ hợp đồng, PLHĐ đang thi công chưa có DT–CP TĐ2 được phê duyệt",
     "unit": "%",
     "normText": "5%",
     "norm": 0.05,
     "weight": 7.5,
     "method": "TN",
     "pct": true,
     "rule": "Trong mục tiêu: đủ điểm; vượt 5 điểm %: còn 50%; vượt từ 10 điểm %: 0 điểm.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải.\nTính điểm: Trong mục tiêu: đủ điểm. Vượt 5 điểm %: còn 50% điểm; vượt từ 10 điểm %: 0 điểm.\nVí dụ: Mục tiêu ≤ 5%, điểm tối đa 7.5: thực tế 7% → 6.00; 10% → 3.75; từ 15% → 0 điểm."
    },
    {
     "code": "3.7",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ sản lượng hồ sơ so với sản lượng thực hiện của công trình trong năm",
     "unit": "%",
     "normText": "90%",
     "norm": 0.9,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 90%, thực tế 80% → 7.5 × 80% ÷ 90% = 6.67 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    },
    {
     "code": "3.8",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ đề xuất vật tư, MMTB đã duyệt của BCH được Khối đáp ứng",
     "unit": "%",
     "normText": "90%",
     "norm": 0.9,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 90%, thực tế 80% → 7.5 × 80% ÷ 90% = 6.67 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    }
   ],
   "dkkc": [],
   "plan": {
    "label": "Kế hoạch đấu thầu năm",
    "example": 1200
   }
  },
  {
   "key": "4.03",
   "blockCode": "TCKT",
   "name": "Khối Tài chính - Kế toán",
   "criteria": [
    {
     "code": "1",
     "part": 1,
     "group": "TT",
     "name": "Tỷ lệ chi phí tài chính thực chi so với định mức được giao",
     "unit": "%",
     "normText": "100%",
     "norm": 1.0,
     "weight": 20.0,
     "method": "TN",
     "pct": true,
     "rule": "Trong mục tiêu: đủ điểm; vượt 5 điểm %: còn 50%; vượt từ 10 điểm %: 0 điểm.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải.\nTính điểm: Trong mục tiêu: đủ điểm. Vượt 5 điểm %: còn 50% điểm; vượt từ 10 điểm %: 0 điểm.\nVí dụ: Mục tiêu ≤ 100%, điểm tối đa 20: thực tế 102% → 16.00; 105% → 10.00; từ 110% → 0 điểm."
    },
    {
     "code": "2",
     "part": 2,
     "group": "BC",
     "name": "Kết quả đánh giá bình chọn của cán bộ ban điều hành công trình đối với Khối",
     "unit": "Xếp hạng",
     "normText": "—",
     "norm": null,
     "weight": 30.0,
     "method": "BC",
     "pct": false,
     "rule": "Điểm theo xếp hạng điểm phiếu bình chọn giữa các Khối.",
     "hint": "Tự lấy theo xếp hạng điểm phiếu bình chọn của cán bộ ban điều hành công trình (điểm phiếu = Xuất sắc + 0,8 × Tốt). Hạng 1: 30 điểm, mỗi hạng sau giảm 5 điểm, hạng 7: 0 điểm."
    },
    {
     "code": "3.1",
     "part": 3,
     "group": "AT",
     "name": "Số vụ vi phạm quy định Công ty bị Ban Lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
     "unit": "Vụ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 vụ: 0 điểm.\nVí dụ: Hạn mức 0 vụ, điểm tối đa 4: 0 vụ → 4 điểm; 1 vụ → 0 điểm."
    },
    {
     "code": "3.2",
     "part": 3,
     "group": "CL",
     "name": "Số lần phát hành, gia hạn, giải tỏa chứng thư bảo lãnh, bảo hành sai nội dung hoặc trễ hạn",
     "unit": "Lần",
     "normText": "2",
     "norm": 2.0,
     "weight": 8.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 2 lần, điểm tối đa 8: 0 lần → 8; 1 lần → 5.33; 2 lần → 2.67; từ 3 lần → 0 điểm."
    },
    {
     "code": "3.3",
     "part": 3,
     "group": "CL",
     "name": "Số khoản chi trùng, chi sai đối tượng, sai số tiền so với hồ sơ được duyệt",
     "unit": "Khoản chi",
     "normText": "0",
     "norm": 0.0,
     "weight": 7.5,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số khoản chi phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 khoản chi: 0 điểm.\nVí dụ: Hạn mức 0 khoản chi, điểm tối đa 7.5: 0 khoản chi → 7.5 điểm; 1 khoản chi → 0 điểm."
    },
    {
     "code": "3.4",
     "part": 3,
     "group": "CL",
     "name": "Số vụ công nợ đã duyệt bị chậm chi trả hoặc vướng mắc mà Khối không báo cáo Ban Lãnh đạo, gây ảnh hưởng đến Công ty",
     "unit": "Vụ",
     "normText": "1",
     "norm": 1.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 vụ, điểm tối đa 7.5: 0 vụ → 7.5; 1 vụ → 3.75; từ 2 vụ → 0 điểm."
    },
    {
     "code": "3.5",
     "part": 3,
     "group": "TD",
     "name": "Số lần thất lạc, hư hỏng hồ sơ, chứng từ gốc do Khối quản lý, lưu trữ (HĐ, PLHĐ, hóa đơn, chứng từ thanh toán, HĐLĐ, bảng lương, chứng từ ký nhận…), dẫn đến không xuất trình được đúng hạn khi cơ quan thuế, kiểm toán, Ban Lãnh đạo yêu cầu",
     "unit": "Lần",
     "normText": "1",
     "norm": 1.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 2.00; từ 2 lần → 0 điểm."
    },
    {
     "code": "3.6",
     "part": 3,
     "group": "TD",
     "name": "Số lần Công ty bị cơ quan thuế phạt, truy thu do Khối kê khai trễ, sai hoặc xuất hóa đơn sai",
     "unit": "Lần",
     "normText": "1",
     "norm": 1.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 lần, điểm tối đa 7.5: 0 lần → 7.5; 1 lần → 3.75; từ 2 lần → 0 điểm."
    },
    {
     "code": "3.7",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ giá trị hồ sơ thanh toán CĐT đã duyệt, đến hạn, được thu về đúng hạn hoặc đã có văn bản đôn đốc, báo cáo Ban Lãnh đạo khi quá hạn",
     "unit": "%",
     "normText": "95%",
     "norm": 0.95,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 95%, thực tế 85% → 7.5 × 85% ÷ 95% = 6.71 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    },
    {
     "code": "3.8",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ chênh lệch giữa thu, chi thực tế và kế hoạch dòng tiền trong kỳ",
     "unit": "%",
     "normText": "10%",
     "norm": 0.1,
     "weight": 4.0,
     "method": "TN",
     "pct": true,
     "rule": "Trong mục tiêu: đủ điểm; vượt 5 điểm %: còn 50%; vượt từ 10 điểm %: 0 điểm.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải.\nTính điểm: Trong mục tiêu: đủ điểm. Vượt 5 điểm %: còn 50% điểm; vượt từ 10 điểm %: 0 điểm.\nVí dụ: Mục tiêu ≤ 10%, điểm tối đa 4: thực tế 12% → 3.20; 15% → 2.00; từ 20% → 0 điểm."
    }
   ],
   "dkkc": []
  },
  {
   "key": "4.04",
   "blockCode": "HCNS",
   "name": "Khối Hành chính Nhân sự - TH",
   "criteria": [
    {
     "code": "1",
     "part": 1,
     "group": "TT",
     "name": "Tỷ lệ nhân sự (tuyển mới, điều động) được đáp ứng đúng hạn theo kế hoạch, đề xuất đã duyệt",
     "unit": "%",
     "normText": "95%",
     "norm": 0.95,
     "weight": 20.0,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 95%, thực tế 85% → 20 × 85% ÷ 95% = 17.89 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 20 điểm."
    },
    {
     "code": "2",
     "part": 2,
     "group": "BC",
     "name": "Kết quả đánh giá bình chọn của cán bộ ban điều hành công trình đối với Khối",
     "unit": "Xếp hạng",
     "normText": "—",
     "norm": null,
     "weight": 30.0,
     "method": "BC",
     "pct": false,
     "rule": "Điểm theo xếp hạng điểm phiếu bình chọn giữa các Khối.",
     "hint": "Tự lấy theo xếp hạng điểm phiếu bình chọn của cán bộ ban điều hành công trình (điểm phiếu = Xuất sắc + 0,8 × Tốt). Hạng 1: 30 điểm, mỗi hạng sau giảm 5 điểm, hạng 7: 0 điểm."
    },
    {
     "code": "3.1",
     "part": 3,
     "group": "AT",
     "name": "Số vụ vi phạm quy định Công ty bị Ban Lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
     "unit": "Vụ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 vụ: 0 điểm.\nVí dụ: Hạn mức 0 vụ, điểm tối đa 4: 0 vụ → 4 điểm; 1 vụ → 0 điểm."
    },
    {
     "code": "3.2",
     "part": 3,
     "group": "AT",
     "name": "Số vụ lộ thông tin lương, thưởng, hồ sơ nhân sự ra ngoài phạm vi được phép",
     "unit": "Vụ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 vụ: 0 điểm.\nVí dụ: Hạn mức 0 vụ, điểm tối đa 4: 0 vụ → 4 điểm; 1 vụ → 0 điểm."
    },
    {
     "code": "3.3",
     "part": 3,
     "group": "CL",
     "name": "Tỷ lệ hoàn thành đúng hạn kế hoạch rà soát, cập nhật chính sách lương, thưởng, phụ cấp (văn phòng, công trường)",
     "unit": "%",
     "normText": "95%",
     "norm": 0.95,
     "weight": 4.0,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 95%, thực tế 85% → 4 × 85% ÷ 95% = 3.58 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 4 điểm."
    },
    {
     "code": "3.4",
     "part": 3,
     "group": "CL",
     "name": "Số kỳ khảo sát mức độ hài lòng của CBNV không làm, làm trễ hoặc thiếu báo cáo",
     "unit": "Kỳ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số kỳ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 kỳ: 0 điểm.\nVí dụ: Hạn mức 0 kỳ, điểm tối đa 4: 0 kỳ → 4 điểm; 1 kỳ → 0 điểm."
    },
    {
     "code": "3.5",
     "part": 3,
     "group": "CL",
     "name": "Tỷ lệ mốc lưu trữ tư liệu hình ảnh công trình và sự kiện nội bộ, dự án hoàn thành đúng kế hoạch, đạt danh mục kiểm tra",
     "unit": "%",
     "normText": "95%",
     "norm": 0.95,
     "weight": 11.0,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 95%, thực tế 85% → 11 × 85% ÷ 95% = 9.84 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 11 điểm."
    },
    {
     "code": "3.6",
     "part": 3,
     "group": "CL",
     "name": "Số quyết định xử phạt, truy thu của cơ quan nhà nước về lao động, BHXH",
     "unit": "Quyết định",
     "normText": "1",
     "norm": 1.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số quyết định phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 quyết định, điểm tối đa 7.5: 0 quyết định → 7.5; 1 quyết định → 3.75; từ 2 quyết định → 0 điểm."
    },
    {
     "code": "3.7",
     "part": 3,
     "group": "TD",
     "name": "Tỷ lệ quy trình, quy định hành chính – nhân sự trong kế hoạch năm được ban hành, cập nhật đúng hạn và có biên bản phổ biến",
     "unit": "%",
     "normText": "90%",
     "norm": 0.9,
     "weight": 4.0,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 90%, thực tế 80% → 4 × 80% ÷ 90% = 3.56 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 4 điểm."
    },
    {
     "code": "3.8",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ chi phí hành chính thực chi (tiện ích, văn phòng phẩm, vé máy bay, công tác phí, hành chính công trình) so với ngân sách được duyệt",
     "unit": "%",
     "normText": "100%",
     "norm": 1.0,
     "weight": 7.5,
     "method": "TN",
     "pct": true,
     "rule": "Trong mục tiêu: đủ điểm; vượt 5 điểm %: còn 50%; vượt từ 10 điểm %: 0 điểm.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải.\nTính điểm: Trong mục tiêu: đủ điểm. Vượt 5 điểm %: còn 50% điểm; vượt từ 10 điểm %: 0 điểm.\nVí dụ: Mục tiêu ≤ 100%, điểm tối đa 7.5: thực tế 102% → 6.00; 105% → 3.75; từ 110% → 0 điểm."
    },
    {
     "code": "3.9",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ nhân sự nghỉ việc trong năm",
     "unit": "%",
     "normText": "10%",
     "norm": 0.1,
     "weight": 4.0,
     "method": "TN",
     "pct": true,
     "rule": "Trong mục tiêu: đủ điểm; vượt 5 điểm %: còn 50%; vượt từ 10 điểm %: 0 điểm.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải.\nTính điểm: Trong mục tiêu: đủ điểm. Vượt 5 điểm %: còn 50% điểm; vượt từ 10 điểm %: 0 điểm.\nVí dụ: Mục tiêu ≤ 10%, điểm tối đa 4: thực tế 12% → 3.20; 15% → 2.00; từ 20% → 0 điểm."
    }
   ],
   "dkkc": []
  },
  {
   "key": "4.05",
   "blockCode": "KYTH",
   "name": "Khối Kỹ thuật",
   "criteria": [
    {
     "code": "1",
     "part": 1,
     "group": "TT",
     "name": "Mức độ hoàn thành đúng hạn hồ sơ BPTC, bản vẽ, giải pháp kỹ thuật trọng yếu theo danh sách hồ sơ phải cấp trong năm (Khối lập, Ban Kiểm soát xác nhận)",
     "unit": "%",
     "normText": "95%",
     "norm": 0.95,
     "weight": 20.0,
     "method": "KT1",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm tối đa × thực tế ÷ mục tiêu; vượt 2 mốc đường găng trễ: trừ thêm 20% điểm tối đa.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế; nhập số mốc đường găng bị trễ do Khối ở dòng 1a. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Dòng 1a vượt 2 mốc: trừ thêm 20% điểm tối đa.\nVí dụ: Mục tiêu 95%, thực tế 85%, trễ 3 mốc → 20 × (85% ÷ 95% − 20%) = 13.89 điểm.",
     "gang": {
      "name": "Số mốc đường găng bị trễ do Khối (dùng tính trừ thêm ở Tiêu chí 01)",
      "unit": "Mốc",
      "hint": "Cách nhập: đếm số mốc đường găng của các dự án bị trễ do hồ sơ của Khối (không tính trễ do CĐT thay đổi thiết kế muộn); không có nhập 0.\nVượt 2 mốc: Tiêu chí 01 trừ thêm 20% điểm chuẩn.\nĐể trống: không trừ thêm, nhưng Khối chưa nhập đủ dữ liệu."
     }
    },
    {
     "code": "2",
     "part": 2,
     "group": "BC",
     "name": "Kết quả đánh giá bình chọn của cán bộ ban điều hành công trình đối với Khối",
     "unit": "Xếp hạng",
     "normText": "—",
     "norm": null,
     "weight": 30.0,
     "method": "BC",
     "pct": false,
     "rule": "Điểm theo xếp hạng điểm phiếu bình chọn giữa các Khối.",
     "hint": "Tự lấy theo xếp hạng điểm phiếu bình chọn của cán bộ ban điều hành công trình (điểm phiếu = Xuất sắc + 0,8 × Tốt). Hạng 1: 30 điểm, mỗi hạng sau giảm 5 điểm, hạng 7: 0 điểm."
    },
    {
     "code": "3.1",
     "part": 3,
     "group": "AT",
     "name": "Số vụ vi phạm quy định Công ty bị Ban Lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
     "unit": "Vụ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 vụ: 0 điểm.\nVí dụ: Hạn mức 0 vụ, điểm tối đa 4: 0 vụ → 4 điểm; 1 vụ → 0 điểm."
    },
    {
     "code": "3.2",
     "part": 3,
     "group": "CL",
     "name": "Số vụ BPTC, bản vẽ, giải pháp của Khối sai, không phù hợp thực tế, dẫn đến phát sinh chi phí sửa chữa, mất an toàn hoặc gián đoạn thi công",
     "unit": "Vụ",
     "normText": "2",
     "norm": 2.0,
     "weight": 11.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 2 vụ, điểm tối đa 11.5: 0 vụ → 11.5; 1 vụ → 7.67; 2 vụ → 3.83; từ 3 vụ → 0 điểm."
    },
    {
     "code": "3.3",
     "part": 3,
     "group": "CL",
     "name": "Số bộ hồ sơ thiết kế (dự án Khối chủ trì quản lý thiết kế), shop drawing do Khối lập bị CĐT, TVGS, đơn vị thẩm tra trả lại từ lần thứ 2 (mỗi bộ tính 1 lần)",
     "unit": "Bộ hồ sơ",
     "normText": "4",
     "norm": 4.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số bộ hồ sơ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 4 bộ hồ sơ, điểm tối đa 7.5: 0 bộ hồ sơ → 7.5; 1 bộ hồ sơ → 6.00; 4 bộ hồ sơ → 1.50; từ 5 bộ hồ sơ → 0 điểm."
    },
    {
     "code": "3.4",
     "part": 3,
     "group": "TD",
     "name": "Số hồ sơ kỹ thuật dự thầu (BPTC, tiến độ, tổ chức mặt bằng) giao Khối Kinh tế - Kế hoạch trễ hạn yêu cầu",
     "unit": "Hồ sơ",
     "normText": "1",
     "norm": 1.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số hồ sơ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 hồ sơ, điểm tối đa 4: 0 hồ sơ → 4; 1 hồ sơ → 2.00; từ 2 hồ sơ → 0 điểm."
    },
    {
     "code": "3.5",
     "part": 3,
     "group": "TD",
     "name": "Số lần Khối không tham gia nghiệm thu cấu kiện đặc biệt (tầng hầm, dầm, sàn chuyển, sàn cao, bê tông khối lớn, nhà mẫu, tầng mẫu…) khi BCH đã báo lịch trước qua email hoặc nhóm Viber lãnh đạo",
     "unit": "Lần",
     "normText": "1",
     "norm": 1.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 2.00; từ 2 lần → 0 điểm."
    },
    {
     "code": "3.6",
     "part": 3,
     "group": "HQ",
     "name": "Số buổi đào tạo kỹ thuật thi công tại dự án do Khối tổ chức, có tài liệu, điểm danh, đánh giá sau đào tạo",
     "unit": "Buổi",
     "normText": "8",
     "norm": 8.0,
     "weight": 4.0,
     "method": "TMIN",
     "pct": false,
     "rule": "Điểm = điểm tối đa × thực tế ÷ mục tiêu (tối đa 100%).",
     "hint": "Cách nhập: Nhập số buổi đạt yêu cầu trong năm. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Điểm = điểm tối đa × số đạt ÷ mục tiêu; đạt từ mục tiêu: đủ điểm.\nVí dụ: Mục tiêu 8 buổi, điểm tối đa 4: đạt 7 → 3.50 điểm; đạt 8 → 4 điểm."
    },
    {
     "code": "3.7",
     "part": 3,
     "group": "HQ",
     "name": "Tỷ lệ hoàn thành việc chủ trì quản lý kiến trúc, kết cấu, nhận diện thương hiệu tại các dự án được giao hoặc dự án đặc thù theo yêu cầu của Ban Lãnh đạo",
     "unit": "%",
     "normText": "90%",
     "norm": 0.9,
     "weight": 7.5,
     "method": "TT",
     "pct": true,
     "rule": "Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.",
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu.\nVí dụ: Mục tiêu 90%, thực tế 80% → 7.5 × 80% ÷ 90% = 6.67 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 7.5 điểm."
    },
    {
     "code": "3.8",
     "part": 3,
     "group": "HQ",
     "name": "Số giải pháp tối ưu thiết kế, BPTC được Ban Lãnh đạo duyệt áp dụng, triển khai, có bảng tính hiệu quả được Khối Kinh tế - Kế hoạch xác nhận",
     "unit": "Giải pháp",
     "normText": "2",
     "norm": 2.0,
     "weight": 7.5,
     "method": "TMIN",
     "pct": false,
     "rule": "Điểm = điểm tối đa × thực tế ÷ mục tiêu (tối đa 100%).",
     "hint": "Cách nhập: Nhập số giải pháp đạt yêu cầu trong năm. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Điểm = điểm tối đa × số đạt ÷ mục tiêu; đạt từ mục tiêu: đủ điểm.\nVí dụ: Mục tiêu 2 giải pháp, điểm tối đa 7.5: đạt 1 → 3.75 điểm; đạt 2 → 7.5 điểm."
    }
   ],
   "dkkc": []
  },
  {
   "key": "4.06",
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
     "weight": 20.0,
     "method": "KH",
     "pct": false,
     "rule": "Tỷ lệ = thực hiện ÷ kế hoạch, chấm theo bậc (75% → 15 … từ 100% → 20 điểm).",
     "hint": "Cách nhập: Nhập giá trị thực hiện trong năm và Kế hoạch năm.\nTính điểm: Tỷ lệ = thực hiện ÷ kế hoạch, chấm theo bậc; từ 100%: điểm cao nhất.\nVí dụ: Kế hoạch 1.200 tỷ, thực hiện 1.020 tỷ = 85% → 17.00 điểm."
    },
    {
     "code": "2",
     "part": 2,
     "group": "BC",
     "name": "Kết quả đánh giá bình chọn của cán bộ ban điều hành công trình đối với Khối",
     "unit": "Xếp hạng",
     "normText": "—",
     "norm": null,
     "weight": 30.0,
     "method": "BC",
     "pct": false,
     "rule": "Điểm theo xếp hạng điểm phiếu bình chọn giữa các Khối.",
     "hint": "Tự lấy theo xếp hạng điểm phiếu bình chọn của cán bộ ban điều hành công trình (điểm phiếu = Xuất sắc + 0,8 × Tốt). Hạng 1: 30 điểm, mỗi hạng sau giảm 5 điểm, hạng 7: 0 điểm."
    },
    {
     "code": "3.1",
     "part": 3,
     "group": "AT",
     "name": "Số lượt người lao động của NTP, tổ đội hoàn thiện do Khối đưa vào công trường bị BCH từ chối hoặc đình chỉ vì chưa đủ điều kiện an toàn (chưa huấn luyện ATLĐ; thiếu hồ sơ, thẻ, BHLĐ; thiết bị không đạt)",
     "unit": "Lượt người",
     "normText": "2",
     "norm": 2.0,
     "weight": 8.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lượt người phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 2 lượt người, điểm tối đa 8: 0 lượt người → 8; 1 lượt người → 5.33; 2 lượt người → 2.67; từ 3 lượt người → 0 điểm."
    },
    {
     "code": "3.2",
     "part": 3,
     "group": "CL",
     "name": "Số lần CĐT, TVGS từ chối mẫu vật liệu, phòng mẫu, hoặc trả lại shop drawing từ lần thứ 2, vì không đúng hồ sơ thiết kế, chỉ dẫn kỹ thuật",
     "unit": "Lần",
     "normText": "6",
     "norm": 6.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 6 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 3.43; 6 lần → 0.57; từ 7 lần → 0 điểm."
    },
    {
     "code": "3.3",
     "part": 3,
     "group": "CL",
     "name": "Số lô hàng về công trường bị trả về hoặc bị lập TBCVKPH do lỗi sản xuất, sai kích thước, sai chủng loại so với shop drawing đã duyệt",
     "unit": "Lô hàng",
     "normText": "4",
     "norm": 4.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lô hàng phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 4 lô hàng, điểm tối đa 7.5: 0 lô hàng → 7.5; 1 lô hàng → 6.00; 4 lô hàng → 1.50; từ 5 lô hàng → 0 điểm."
    },
    {
     "code": "3.4",
     "part": 3,
     "group": "CL",
     "name": "Số lần hạng mục, sản phẩm hoàn thiện bị CĐT, TVGS từ chối nghiệm thu do lỗi sản phẩm, vật liệu, shop drawing hoặc do NTP Khối quản lý",
     "unit": "Lần",
     "normText": "4",
     "norm": 4.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 4 lần, điểm tối đa 7.5: 0 lần → 7.5; 1 lần → 6.00; 4 lần → 1.50; từ 5 lần → 0 điểm."
    },
    {
     "code": "3.5",
     "part": 3,
     "group": "TD",
     "name": "Số lần hàng hoàn thiện – nội thất về công trường trễ so với kế hoạch Khối đã gởi BCH, hoặc NTP, tổ đội hoàn thiện thiếu nhân lực so với cam kết (có biên bản của BCH), làm ảnh hưởng tiến độ công trình",
     "unit": "Lần",
     "normText": "5",
     "norm": 5.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 5 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 3.33; 5 lần → 0.67; từ 6 lần → 0 điểm."
    },
    {
     "code": "3.6",
     "part": 3,
     "group": "TD",
     "name": "Số mốc tiến độ hoàn thiện, phòng mẫu bị trễ do nguyên nhân thuộc Khối (shop drawing, mẫu, sản xuất, cung ứng, NTP, không đôn đốc BCH…); không đếm lại lần đã tính ở tiêu chí 2.5",
     "unit": "Mốc",
     "normText": "5",
     "norm": 5.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số mốc phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 5 mốc, điểm tối đa 7.5: 0 mốc → 7.5; 1 mốc → 6.25; 5 mốc → 1.25; từ 6 mốc → 0 điểm."
    },
    {
     "code": "3.7",
     "part": 3,
     "group": "HQ",
     "name": "Số công trình Khối chậm hoặc không giải trình được với CĐT về chi phí khi đổi mẫu vật liệu làm thay đổi cấu tạo giá; hoặc có đề xuất thầu phụ gởi Khối Kinh tế - Kế hoạch không đạt yêu cầu phê duyệt",
     "unit": "Công trình",
     "normText": "1",
     "norm": 1.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số công trình phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 công trình, điểm tối đa 4: 0 công trình → 4; 1 công trình → 2.00; từ 2 công trình → 0 điểm."
    },
    {
     "code": "3.8",
     "part": 3,
     "group": "HQ",
     "name": "Số lần CĐT phạt, khấu trừ tiền phần hoàn thiện – nội thất do lỗi chất lượng, tiến độ thuộc Khối",
     "unit": "Lần",
     "normText": "2",
     "norm": 2.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 2 lần, điểm tối đa 7.5: 0 lần → 7.5; 1 lần → 5.00; 2 lần → 2.50; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": [],
   "plan": {
    "label": "Kế hoạch kinh doanh năm",
    "example": 150
   }
  },
  {
   "key": "4.07",
   "blockCode": "CNCDS",
   "name": "Khối Công nghệ và Chuyển đổi số",
   "criteria": [
    {
     "code": "1",
     "part": 1,
     "group": "TT",
     "name": "Tỷ lệ dự án chuyển đổi số đưa vào sử dụng đúng thời gian đã cam kết với Ban Lãnh đạo",
     "unit": "%",
     "normText": "100%",
     "norm": 1.0,
     "weight": 20.0,
     "method": "KHT",
     "pct": true,
     "rule": "Tỷ lệ = 1b ÷ 1a, chấm theo bậc (75% → 15 … từ 100% → 20 điểm).",
     "hint": "Cách nhập: Nhập dòng 1a: số dự án có mốc trong năm; dòng 1b: số dự án đúng hạn. Dòng 1a bằng 0: Không áp dụng.\nTính điểm: Tỷ lệ = 1b ÷ 1a, chấm theo bậc; từ 100%: điểm cao nhất.\nVí dụ: 4 dự án có mốc, 3 dự án đúng hạn = 75% → 15.00 điểm.",
     "kht": {
      "a": {
       "name": "Số dự án chuyển đổi số có mốc đưa vào sử dụng trong năm (đã cam kết với Ban lãnh đạo)",
       "unit": "Dự án",
       "hint": "Cách nhập: đếm số dự án chuyển đổi số có mốc đưa vào sử dụng trong năm theo kế hoạch đã cam kết với Ban lãnh đạo. Không có dự án nào: nhập 0 (Tiêu chí 01 thành N/A)."
      },
      "b": {
       "name": "Số dự án đưa vào sử dụng đúng thời gian đã cam kết",
       "unit": "Dự án",
       "hint": "Cách nhập: đếm số dự án trong dòng 1a đã đưa vào sử dụng đúng thời gian cam kết (có biên bản nghiệm thu). Không lớn hơn dòng 1a."
      }
     }
    },
    {
     "code": "2",
     "part": 2,
     "group": "BC",
     "name": "Kết quả đánh giá bình chọn của cán bộ ban điều hành công trình đối với Khối",
     "unit": "Xếp hạng",
     "normText": "—",
     "norm": null,
     "weight": 30.0,
     "method": "BC",
     "pct": false,
     "rule": "Điểm theo xếp hạng điểm phiếu bình chọn giữa các Khối.",
     "hint": "Tự lấy theo xếp hạng điểm phiếu bình chọn của cán bộ ban điều hành công trình (điểm phiếu = Xuất sắc + 0,8 × Tốt). Hạng 1: 30 điểm, mỗi hạng sau giảm 5 điểm, hạng 7: 0 điểm."
    },
    {
     "code": "3.1",
     "part": 3,
     "group": "AT",
     "name": "Số vụ vi phạm quy định Công ty bị Ban Lãnh đạo, Ban Kiểm soát nhắc nhở bằng văn bản hoặc kỷ luật",
     "unit": "Vụ",
     "normText": "0",
     "norm": 0.0,
     "weight": 4.0,
     "method": "D2",
     "pct": false,
     "rule": "Vượt định mức: 0 điểm; trong định mức: đủ điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Không phát sinh: đủ điểm; từ 1 vụ: 0 điểm.\nVí dụ: Hạn mức 0 vụ, điểm tối đa 4: 0 vụ → 4 điểm; 1 vụ → 0 điểm."
    },
    {
     "code": "3.2",
     "part": 3,
     "group": "AT",
     "name": "Số vụ virus, mã độc, mất hoặc lộ dữ liệu (ảnh hưởng từ 2 máy trở lên hoặc dữ liệu dùng chung), hoặc bị cơ quan chức năng phạt vì vi phạm bản quyền phần mềm",
     "unit": "Vụ",
     "normText": "1",
     "norm": 1.0,
     "weight": 11.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 vụ, điểm tối đa 11.5: 0 vụ → 11.5; 1 vụ → 5.75; từ 2 vụ → 0 điểm."
    },
    {
     "code": "3.3",
     "part": 3,
     "group": "CL",
     "name": "Số lần hệ thống dùng chung (mạng, email, máy chủ, phần mềm) ngừng quá 04 giờ làm việc do lỗi nội bộ (không tính sự cố nhà mạng, điện lực có xác nhận)",
     "unit": "Lần",
     "normText": "1",
     "norm": 1.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 1 lần, điểm tối đa 7.5: 0 lần → 7.5; 1 lần → 3.75; từ 2 lần → 0 điểm."
    },
    {
     "code": "3.4",
     "part": 3,
     "group": "CL",
     "name": "Số người nghỉ việc còn tài khoản email, phần mềm, thư mục dữ liệu dùng chung hoạt động quá 01 ngày làm việc kể từ ngày nghỉ trên thông báo của Khối Hành chính Nhân sự - TH",
     "unit": "Người",
     "normText": "2",
     "norm": 2.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số người phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 2 người, điểm tối đa 4: 0 người → 4; 1 người → 2.67; 2 người → 1.33; từ 3 người → 0 điểm."
    },
    {
     "code": "3.5",
     "part": 3,
     "group": "TD",
     "name": "Số yêu cầu hỗ trợ CNTT xử lý quá hạn kể từ khi nhận phản ánh (sự cố nghiêm trọng quá 04 giờ, thông thường quá 01 ngày làm việc)",
     "unit": "Yêu cầu",
     "normText": "4",
     "norm": 4.0,
     "weight": 7.5,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số yêu cầu phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 4 yêu cầu, điểm tối đa 7.5: 0 yêu cầu → 7.5; 1 yêu cầu → 6.00; 4 yêu cầu → 1.50; từ 5 yêu cầu → 0 điểm."
    },
    {
     "code": "3.6",
     "part": 3,
     "group": "TD",
     "name": "Số CBNV mới chưa được cấp đủ máy tính, email, tài khoản theo quy định vào ngày nhận việc (khi Khối Hành chính Nhân sự - TH báo trước tối thiểu 02 ngày làm việc)",
     "unit": "Người",
     "normText": "4",
     "norm": 4.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số người phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 4 người, điểm tối đa 4: 0 người → 4; 1 người → 3.20; 4 người → 0.80; từ 5 người → 0 điểm."
    },
    {
     "code": "3.7",
     "part": 3,
     "group": "HQ",
     "name": "Số quy trình được số hóa, dùng chính thức thay giấy, Excel, Word, hoặc sáng kiến được áp dụng mang lại hiệu quả (được Khối sử dụng xác nhận dùng ổn định sau 03 tháng)",
     "unit": "Quy trình, sáng kiến",
     "normText": "5",
     "norm": 5.0,
     "weight": 7.5,
     "method": "TMIN",
     "pct": false,
     "rule": "Điểm = điểm tối đa × thực tế ÷ mục tiêu (tối đa 100%).",
     "hint": "Cách nhập: Nhập số quy trình, sáng kiến đạt yêu cầu trong năm. Chưa đạt mục tiêu thì ghi diễn giải.\nTính điểm: Điểm = điểm tối đa × số đạt ÷ mục tiêu; đạt từ mục tiêu: đủ điểm.\nVí dụ: Mục tiêu 5 quy trình, sáng kiến, điểm tối đa 7.5: đạt 4 → 6.00 điểm; đạt 5 → 7.5 điểm."
    },
    {
     "code": "3.8",
     "part": 3,
     "group": "HQ",
     "name": "Số lỗi phần mềm, hệ thống được phản ánh mà quá 02 ngày làm việc chưa khắc phục (không tính lỗi của nhà cung cấp bên ngoài đã báo hãng trong 04 giờ và báo Ban Lãnh đạo)",
     "unit": "Lỗi",
     "normText": "4",
     "norm": 4.0,
     "weight": 4.0,
     "method": "BT",
     "pct": false,
     "rule": "Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức: 0 điểm.",
     "hint": "Cách nhập: Nhập số lỗi phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải.\nTính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.\nVí dụ: Hạn mức 4 lỗi, điểm tối đa 4: 0 lỗi → 4; 1 lỗi → 3.20; 4 lỗi → 0.80; từ 5 lỗi → 0 điểm."
    }
   ],
   "dkkc": []
  }
 ]
};
