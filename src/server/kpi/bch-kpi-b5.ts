/** Bộ KPI cá nhân Ban chỉ huy công trường – B5 (v02): 33 chức danh, nạp từ file KPI_ca_nhan_BCH_B5_v02 (sheet 3.01–3.33, 1.1, chú thích ô). Không sửa tay. */
import type { BchConfig } from "./bch-kpi";

export const BCH_KPI_B5: BchConfig = {
 "code": "B5",
 "name": "KPI cá nhân Ban chỉ huy công trường – B5 (v02)",
 "formula": "B5",
 "grading": [],
 "fallback": "Không xếp loại",
 "dkkcCap": {},
 "dkkc": {},
 "titles": [
  {
   "no": 1,
   "sheet": "3.01 Giám đốc điều hành",
   "name": "Giám đốc điều hành",
   "section": "BAN ĐIỀU HÀNH DỰ ÁN",
   "grade": "2A",
   "assessor": "Tổng Giám đốc",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn bị cơ quan nhà nước hoặc CĐT xử phạt hoặc ra lệnh dừng thi công bằng văn bản",
     "unit": "Vụ",
     "norm": null,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 2.0
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần chậm quyết định xử lý vấn đề chất lượng vượt thẩm quyền BCH gây ra hậu quả nghiêm trọng",
     "unit": "Lần",
     "norm": 0.0,
     "weight": 5.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ CĐT/TVGS có văn bản nêu NTP thi công không đạt chất lượng",
     "unit": "Vụ",
     "norm": null,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 2.0
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Tỷ lệ mốc tiến độ hoàn thành đúng hạn tại các dự án điều hành",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 6,
     "group": "IV",
     "name": "Sản lượng doanh thu hoàn thành thực tế của các dự án điều hành",
     "unit": "Tỷ đồng",
     "norm": null,
     "weight": 15.0,
     "method": "KH",
     "allowNa": false,
     "hint": "Cách nhập: Nhập giá trị thực hiện và kế hoạch, chỉ số được giao. Tính điểm: Tỷ lệ = thực hiện ÷ kế hoạch. Dưới 70%: 0 điểm; từ 70%: điểm = điểm tối đa × tỷ lệ; từ 100%: đủ điểm. Ví dụ: Kế hoạch 1.000 tỷ, thực hiện 850 tỷ = 85%, điểm tối đa 15 → 12,75 điểm."
    },
    {
     "no": 7,
     "group": "IV",
     "name": "Doanh thu – chi phí (DT–CP) thực tế so với DT–CP TĐ2 được duyệt (Thực tế/TĐ2)",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "DTCP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế so với TĐ2. Vượt 100% thì ghi diễn giải. Tính điểm: 0% (chưa có số liệu): 0 điểm. Trên 0% đến 100%: đủ điểm. Vượt 5%: còn 50% điểm; từ 110%: 0 điểm. Ví dụ: Điểm tối đa 15: 103% → 10,50; 105% → 7,50; từ 110% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 1.1
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Tỷ lệ hao hụt, thất thoát vật tư, thiết bị so với định mức hao hụt được duyệt",
     "unit": "%",
     "norm": 0.02,
     "weight": 5.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.04
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Năng suất nhân sự thực tế so với chỉ số năng suất nhân sự được giao",
     "unit": "%",
     "norm": 1.0,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số lần chậm xử lý vướng mắc làm CĐT chậm thanh toán, đã được báo cáo bằng văn bản",
     "unit": "Lần",
     "norm": null,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 1.0
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {},
   "projects": {
    "code": "A.3",
    "label": "Số dự án điều hành trong kỳ"
   }
  },
  {
   "no": 2,
   "sheet": "3.02 Giám đốc dự án",
   "name": "Giám đốc dự án",
   "section": "BAN ĐIỀU HÀNH DỰ ÁN",
   "grade": "2B",
   "assessor": "Giám đốc điều hành",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn bị cơ quan nhà nước hoặc CĐT xử phạt hoặc ra lệnh dừng thi công bằng văn bản",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ sự cố chất lượng nghiêm trọng hoặc lỗi chất lượng tái diễn nhiều lần ảnh hưởng uy tín Công ty",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 10.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần chậm quyết định xử lý vấn đề chất lượng vượt thẩm quyền BCH dẫn đến biên bản phạt CĐT",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Tỷ lệ mốc tiến độ hoàn thành đúng hạn",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần xử lý vướng mắc hoặc chuyển thông tin liên bộ phận chậm trễ gây ảnh hưởng đến dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "IV",
     "name": "Doanh thu – chi phí (DT–CP) thực tế so với DT–CP TĐ2 được duyệt (Thực tế/TĐ2)",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "DTCP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế so với TĐ2. Vượt 100% thì ghi diễn giải. Tính điểm: 0% (chưa có số liệu): 0 điểm. Trên 0% đến 100%: đủ điểm. Vượt 5%: còn 50% điểm; từ 110%: 0 điểm. Ví dụ: Điểm tối đa 15: 103% → 10,50; 105% → 7,50; từ 110% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 1.1
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Năng suất nhân sự thực tế so với chỉ số năng suất nhân sự được giao",
     "unit": "%",
     "norm": 1.0,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng doanh thu hoàn thành thực tế của công trình",
     "unit": "Tỷ đồng",
     "norm": null,
     "weight": 10.0,
     "method": "KH",
     "allowNa": false,
     "hint": "Cách nhập: Nhập giá trị thực hiện và kế hoạch, chỉ số được giao. Tính điểm: Tỷ lệ = thực hiện ÷ kế hoạch. Dưới 70%: 0 điểm; từ 70%: điểm = điểm tối đa × tỷ lệ; từ 100%: đủ điểm. Ví dụ: Kế hoạch 1.000 tỷ, thực hiện 850 tỷ = 85%, điểm tối đa 15 → 12,75 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số lần chậm thanh toán NTP, NCC, tổ đội do dự án chậm duyệt hồ sơ",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 3,
   "sheet": "3.03 Quản lý dự án",
   "name": "Quản lý dự án",
   "section": "BAN ĐIỀU HÀNH DỰ ÁN",
   "grade": "2C",
   "assessor": "Giám đốc dự án",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn nghiêm trọng bị CĐT/TVGS xử phạt",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 15.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ thi công không đạt bị CĐT/TVGS lập biên bản yêu cầu làm lại hoặc phá dỡ",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "III",
     "name": "Tỷ lệ mốc tiến độ hoàn thành đúng hạn",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần chậm phát hành BVTK, công tác đơn hàng, hợp đồng (VT, NTP, NCC) ảnh hưởng tiến độ dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần chậm thông tin chủ trương phê duyệt đến các bộ phận ảnh hưởng đến dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "IV",
     "name": "Doanh thu – chi phí (DT–CP) thực tế so với DT–CP TĐ2 được duyệt (Thực tế/TĐ2)",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "DTCP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế so với TĐ2. Vượt 100% thì ghi diễn giải. Tính điểm: 0% (chưa có số liệu): 0 điểm. Trên 0% đến 100%: đủ điểm. Vượt 5%: còn 50% điểm; từ 110%: 0 điểm. Ví dụ: Điểm tối đa 15: 103% → 10,50; 105% → 7,50; từ 110% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 1.1
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Tỷ lệ chi thực tế so với dự trù chi được duyệt",
     "unit": "%",
     "norm": 1.0,
     "weight": 5.0,
     "method": "DTCP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế so với TĐ2. Vượt 100% thì ghi diễn giải. Tính điểm: 0% (chưa có số liệu): 0 điểm. Trên 0% đến 100%: đủ điểm. Vượt 5%: còn 50% điểm; từ 110%: 0 điểm. Ví dụ: Điểm tối đa 15: 103% → 10,50; 105% → 7,50; từ 110% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 1.1
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Năng suất nhân sự thực tế so với chỉ số năng suất nhân sự được giao",
     "unit": "%",
     "norm": 1.0,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ hao hụt, thất thoát vật tư, thiết bị so với định mức hao hụt được duyệt",
     "unit": "%",
     "norm": 0.02,
     "weight": 5.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.04
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 4,
   "sheet": "3.04 CHT hiện trường",
   "name": "Chỉ huy trưởng",
   "section": "CHỈ HUY CÔNG TRƯỜNG",
   "grade": "2D",
   "assessor": "Quản lý dự án",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn bị CĐT/TVGS xử phạt",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số lần chậm khắc phục nguy cơ mất an toàn",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần nhận biên bản phạt từ CĐT/TVGS liên quan đến chất lượng, hoặc thực hiện chậm xóa Biên bản/Báo cáo không phù hợp",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Tỷ lệ mốc tiến độ hoàn thành đúng hạn",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần hồ sơ pháp lý, bản vẽ, mẫu vật liệu chậm được phê duyệt do BCH trình trễ, hồ sơ sai hoặc thiếu",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm báo cáo tracking, phản hồi DT–CP so với quy định",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Doanh thu – chi phí (DT–CP) thực tế so với DT–CP TĐ2 được duyệt (Thực tế/TĐ2)",
     "unit": "%",
     "norm": 1.0,
     "weight": 10.0,
     "method": "DTCP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế so với TĐ2. Vượt 100% thì ghi diễn giải. Tính điểm: 0% (chưa có số liệu): 0 điểm. Trên 0% đến 100%: đủ điểm. Vượt 5%: còn 50% điểm; từ 110%: 0 điểm. Ví dụ: Điểm tối đa 15: 103% → 10,50; 105% → 7,50; từ 110% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 1.1
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số vụ bỏ sót xác nhận thu hồi, khấu trừ vật tư của NTP/tổ đội gây thiệt hại tài chính",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ hao hụt, thất thoát vật tư, thiết bị so với định mức hao hụt được duyệt",
     "unit": "%",
     "norm": 0.02,
     "weight": 5.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.04
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 5,
   "sheet": "3.05 CHT văn phòng",
   "name": "Chỉ huy trưởng văn phòng",
   "section": "CHỈ HUY CÔNG TRƯỜNG",
   "grade": "2D",
   "assessor": "Quản lý dự án",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán sai bị CĐT trả lại ảnh hưởng tài chính Công ty",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần hồ sơ chất lượng không đạt ảnh hưởng kế hoạch thanh quyết toán với CĐT và tiến độ dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần hồ sơ pháp lý, bản vẽ, mẫu vật liệu chậm được phê duyệt do BCH trình trễ, hồ sơ sai hoặc thiếu",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần trình hồ sơ thanh quyết toán hợp lệ chậm so với kế hoạch",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm đối chiếu hoặc đôn đốc công nợ với CĐT ảnh hưởng tài chính Công ty",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 20.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ quyết toán thiếu khối lượng với CĐT so với thanh toán nội bộ",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 6,
   "sheet": "3.06 Chỉ huy phó",
   "name": "Chỉ huy phó",
   "section": "CHỈ HUY CÔNG TRƯỜNG",
   "grade": "3A",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn bị CĐT/TVGS xử phạt",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số lần chậm khắc phục nguy cơ mất an toàn",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ nghiệm thu hạng mục không đạt do lỗi thi công, hoặc thực hiện chậm xóa Biên bản/Báo cáo không phù hợp",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần nghiệm thu chuyển bước không đúng quy định ảnh hưởng đến dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ xác nhận sai khối lượng hoặc công nhật của NTP/tổ đội",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm mốc tiến độ của các hạng mục/khu vực thi công",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần thiếu vật tư, thiết bị, nhân lực do chậm đề xuất hoặc điều phối, gây gián đoạn thi công",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần chậm/sai sót thanh quyết toán NTP/tổ đội",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ hao hụt, thất thoát vật tư, thiết bị so với định mức hao hụt được duyệt",
     "unit": "%",
     "norm": 0.02,
     "weight": 10.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.04
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 7,
   "sheet": "3.07 Giám sát chính",
   "name": "Giám sát chính",
   "section": "GIÁM SÁT",
   "grade": "4A",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn bị CĐT/TVGS xử phạt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số lần chậm khắc phục nguy cơ mất an toàn",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ nghiệm thu không đạt do lỗi thi công tại khu vực phụ trách, hoặc thực hiện chậm xóa Biên bản/Báo cáo không phù hợp",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần nghiệm thu chuyển bước không đúng quy định ảnh hưởng đến dự án",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ xác nhận sai khối lượng hoặc công nhật của NTP/tổ đội",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm mốc tiến độ của các hạng mục/công việc thi công được giao",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm đề xuất/yêu cầu vật tư, thiết bị, nhân lực dẫn đến gián đoạn thi công",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Tỷ lệ hao hụt, thất thoát vật tư, thiết bị so với định mức hao hụt được duyệt",
     "unit": "%",
     "norm": 0.02,
     "weight": 10.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.04
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bỏ sót xác nhận thu hồi, khấu trừ vật tư của NTP/tổ đội gây thiệt hại tài chính",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 8,
   "sheet": "3.08 Giám sát",
   "name": "Giám sát",
   "section": "GIÁM SÁT",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn bị CĐT/TVGS nhắc nhở hoặc xử phạt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số lần chậm khắc phục nguy cơ mất an toàn",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ nghiệm thu không đạt do lỗi thi công tại khu vực phụ trách",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ nhật ký, checklist hiện trường ghi sai thực tế hoặc thiếu chứng từ, hình ảnh xác nhận, bỏ sót lấy mẫu (nếu được giao nhiệm vụ)",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": true,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ xác nhận sai khối lượng hoặc sai quy trình thanh quyết toán NTP/tổ đội",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số lần nghiệm thu không đúng quy định ảnh hưởng đến dự án",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm mốc tiến độ của công việc thi công được giao",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 20.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Tỷ lệ hao hụt, thất thoát vật tư, thiết bị so với định mức hao hụt được duyệt",
     "unit": "%",
     "norm": 0.02,
     "weight": 5.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.04
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bỏ sót xác nhận thu hồi, khấu trừ vật tư của NTP/tổ đội gây thiệt hại tài chính",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 9,
   "sheet": "3.09 Trưởng phòng TT",
   "name": "Trưởng phòng thanh toán",
   "section": "THANH TOÁN – QS",
   "grade": "2C",
   "assessor": "Giám đốc điều hành",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán sai bị CĐT trả lại ảnh hưởng tài chính Công ty",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát/Khối KT-KH",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "III",
     "name": "Số lần hồ sơ thanh quyết toán không hoàn thành theo kế hoạch hồ sơ, ảnh hưởng tài chính Công ty",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần chậm đối chiếu hoặc đôn đốc công nợ với CĐT ảnh hưởng tài chính Công ty",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần chậm lập dự trù chi phí, kế hoạch hồ sơ thanh quyết toán (CĐT, nội bộ)",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "IV",
     "name": "Năng suất nhân sự (sản lượng hồ sơ/nhân sự)",
     "unit": "Tỷ đồng/người",
     "norm": null,
     "weight": 5.0,
     "method": "KH",
     "allowNa": true,
     "hint": "Cách nhập: Nhập giá trị thực hiện và kế hoạch, chỉ số được giao. Tính điểm: Tỷ lệ = thực hiện ÷ kế hoạch. Dưới 70%: 0 điểm; từ 70%: điểm = điểm tối đa × tỷ lệ; từ 100%: đủ điểm. Ví dụ: Kế hoạch 1.000 tỷ, thực hiện 850 tỷ = 85%, điểm tối đa 15 → 12,75 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Số vụ quyết toán thiếu khối lượng với CĐT so với thanh toán nội bộ",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 20.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 10,
   "sheet": "3.10 Phó phòng TT",
   "name": "Phó phòng thanh toán",
   "section": "THANH TOÁN – QS",
   "grade": "2D",
   "assessor": "Trưởng phòng thanh toán (BCH không có Trưởng phòng: Giám đốc dự án)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán sai bị CĐT trả lại ảnh hưởng tài chính Công ty",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 20.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát/Khối KT-KH",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "III",
     "name": "Số lần hồ sơ thanh quyết toán không hoàn thành theo kế hoạch hồ sơ, ảnh hưởng tài chính Công ty",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần chậm đối chiếu hoặc đôn đốc công nợ với CĐT ảnh hưởng tài chính Công ty",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần chậm lập dự trù chi phí, kế hoạch hồ sơ thanh quyết toán (CĐT, nội bộ)",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "IV",
     "name": "Năng suất nhân sự (sản lượng hồ sơ/nhân sự)",
     "unit": "Tỷ đồng/người",
     "norm": null,
     "weight": 5.0,
     "method": "KH",
     "allowNa": true,
     "hint": "Cách nhập: Nhập giá trị thực hiện và kế hoạch, chỉ số được giao. Tính điểm: Tỷ lệ = thực hiện ÷ kế hoạch. Dưới 70%: 0 điểm; từ 70%: điểm = điểm tối đa × tỷ lệ; từ 100%: đủ điểm. Ví dụ: Kế hoạch 1.000 tỷ, thực hiện 850 tỷ = 85%, điểm tối đa 15 → 12,75 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Số vụ quyết toán thiếu khối lượng với CĐT so với thanh toán nội bộ",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 10.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 11,
   "sheet": "3.11 TBP QS",
   "name": "Trưởng bộ phận QS",
   "section": "THANH TOÁN – QS",
   "grade": "3A",
   "assessor": "Trưởng phòng thanh toán (hoặc Phó phòng thanh toán được ủy quyền)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán với CĐT sai số liệu hoặc biểu mẫu",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát/Khối KT-KH",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần sai sót thanh quyết toán NTP/tổ đội",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần trình hồ sơ thanh quyết toán hợp lệ chậm so với kế hoạch",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần chậm/sai sót thông tin và hồ sơ của các hạng mục phát sinh về Khối KT-KH",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm gởi DT–CP, báo cáo KTDA",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm gởi HSTT NTP/tổ đội, đơn hàng vật tư, thiết bị theo quy định",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 20.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 10.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 12,
   "sheet": "3.12 CV chính QS",
   "name": "Chuyên viên chính QS",
   "section": "THANH TOÁN – QS",
   "grade": "3B",
   "assessor": "Trưởng phòng thanh toán (hoặc Phó phòng thanh toán được ủy quyền)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán với CĐT sai số liệu hoặc biểu mẫu",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 20.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát/Khối KT-KH",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần sai sót thanh quyết toán NTP/tổ đội",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần trình hồ sơ thanh quyết toán hợp lệ chậm so với kế hoạch",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần chậm/sai sót thông tin và hồ sơ của các hạng mục phát sinh về Khối KT-KH",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm gởi DT–CP, báo cáo KTDA",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm gởi HSTT NTP/tổ đội, đơn hàng vật tư, thiết bị theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 10.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 13,
   "sheet": "3.13 Trưởng nhóm QS",
   "name": "Trưởng nhóm QS",
   "section": "THANH TOÁN – QS",
   "grade": "3B",
   "assessor": "Trưởng phòng thanh toán (hoặc Phó phòng thanh toán được ủy quyền)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán với CĐT sai số liệu hoặc biểu mẫu",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát/Khối KT-KH",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần sai sót thanh quyết toán NTP/tổ đội",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần trình hồ sơ thanh quyết toán hợp lệ chậm so với kế hoạch",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần chậm/sai sót thông tin và hồ sơ của các hạng mục phát sinh về Khối KT-KH",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm gởi DT–CP, báo cáo KTDA",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm gởi HSTT NTP/tổ đội, đơn hàng vật tư, thiết bị theo quy định",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 20.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 10.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 14,
   "sheet": "3.14 Chuyên viên QS",
   "name": "Chuyên viên QS",
   "section": "THANH TOÁN – QS",
   "grade": "4A",
   "assessor": "Trưởng phòng thanh toán (hoặc Phó phòng thanh toán được ủy quyền)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán với CĐT sai số liệu hoặc biểu mẫu",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát/Khối KT-KH",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ hồ sơ hợp đồng, thanh quyết toán thiếu, thất lạc hoặc không truy xuất được",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần sai sót thanh quyết toán NTP/tổ đội",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Tỷ lệ công việc hoàn thành so với kế hoạch được giao trong kỳ",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm/sai sót thông tin và hồ sơ của các hạng mục phát sinh về Khối KT-KH",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm gởi HSTT NTP/tổ đội, đơn hàng vật tư, thiết bị theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 10.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 15,
   "sheet": "3.15 QS",
   "name": "Nhân viên QS",
   "section": "THANH TOÁN – QS",
   "grade": "5",
   "assessor": "Trưởng phòng thanh toán (hoặc Phó phòng thanh toán được ủy quyền)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ hồ sơ thanh toán với CĐT sai số liệu hoặc biểu mẫu",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát/Khối KT-KH",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ hồ sơ hợp đồng, thanh quyết toán thiếu, thất lạc hoặc không truy xuất được",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần sai sót thanh quyết toán NTP/tổ đội",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Tỷ lệ công việc hoàn thành so với kế hoạch được giao trong kỳ",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm/sai sót thông tin và hồ sơ của các hạng mục phát sinh về Khối KT-KH",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm gởi HSTT NTP/tổ đội, đơn hàng vật tư, thiết bị theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Sản lượng hồ sơ được duyệt so với sản lượng cam kết",
     "unit": "%",
     "norm": 1.0,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ sản lượng hồ sơ trình so với sản lượng thực tế thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 16,
   "sheet": "3.16 TBP Shop Drawing",
   "name": "Trưởng bộ phận Shop Drawing",
   "section": "SHOP DRAWING",
   "grade": "3A",
   "assessor": "Quản lý dự án (BCH không có Quản lý dự án: Chỉ huy trưởng)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ triển khai bản vẽ sai so với thiết kế, hồ sơ được duyệt, ảnh hưởng thi công",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ xung đột bản vẽ liên bộ môn còn tồn tại sau bước kiểm tra phối hợp hoặc phát hành sai phiên bản bản vẽ cho bộ phận thi công",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ hồ sơ bản vẽ thiếu, thất lạc hoặc không truy xuất được căn cứ phê duyệt",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần phát hành bản vẽ đủ điều kiện thi công chậm kế hoạch được duyệt",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần bàn giao bản vẽ hoàn công chậm so với thời hạn được giao ảnh hưởng các bộ phận khác",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần cập nhật thay đổi thiết kế vào bản vẽ chậm thời hạn được giao",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Năng suất nhân sự (số bộ bản vẽ shop drawing/nhân sự)",
     "unit": "Bộ/người",
     "norm": null,
     "weight": 5.0,
     "method": "KH",
     "allowNa": true,
     "hint": "Cách nhập: Nhập giá trị thực hiện và kế hoạch, chỉ số được giao. Tính điểm: Tỷ lệ = thực hiện ÷ kế hoạch. Dưới 70%: 0 điểm; từ 70%: điểm = điểm tối đa × tỷ lệ; từ 100%: đủ điểm. Ví dụ: Kế hoạch 1.000 tỷ, thực hiện 850 tỷ = 85%, điểm tối đa 15 → 12,75 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bản vẽ sai dẫn đến việc bóc tách vật tư sai, đặt hàng thừa/thiếu ảnh hưởng tài chính Công ty và tiến độ dự án",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 17,
   "sheet": "3.17 TN Shop Drawing",
   "name": "Trưởng nhóm Shop Drawing",
   "section": "SHOP DRAWING",
   "grade": "3B",
   "assessor": "Quản lý dự án (BCH không có Quản lý dự án: Chỉ huy trưởng)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số vụ triển khai bản vẽ sai so với thiết kế, hồ sơ được duyệt, ảnh hưởng thi công",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ xung đột bản vẽ liên bộ môn còn tồn tại sau bước kiểm tra phối hợp hoặc phát hành sai phiên bản bản vẽ cho bộ phận thi công",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ hồ sơ bản vẽ thiếu, thất lạc hoặc không truy xuất được căn cứ phê duyệt",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần phát hành bản vẽ đủ điều kiện thi công chậm kế hoạch được duyệt",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần bàn giao bản vẽ hoàn công chậm so với thời hạn được giao ảnh hưởng các bộ phận khác",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần cập nhật thay đổi thiết kế vào bản vẽ chậm thời hạn được giao",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Năng suất nhân sự (số bộ bản vẽ shop drawing/nhân sự)",
     "unit": "Bộ/người",
     "norm": null,
     "weight": 10.0,
     "method": "KH",
     "allowNa": true,
     "hint": "Cách nhập: Nhập giá trị thực hiện và kế hoạch, chỉ số được giao. Tính điểm: Tỷ lệ = thực hiện ÷ kế hoạch. Dưới 70%: 0 điểm; từ 70%: điểm = điểm tối đa × tỷ lệ; từ 100%: đủ điểm. Ví dụ: Kế hoạch 1.000 tỷ, thực hiện 850 tỷ = 85%, điểm tối đa 15 → 12,75 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bản vẽ sai dẫn đến việc bóc tách vật tư sai, đặt hàng thừa/thiếu ảnh hưởng tài chính Công ty và tiến độ dự án",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 18,
   "sheet": "3.18 CV Shop Drawing",
   "name": "Chuyên viên Shop Drawing",
   "section": "SHOP DRAWING",
   "grade": "4A",
   "assessor": "Quản lý dự án (BCH không có Quản lý dự án: Chỉ huy trưởng)",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần bản vẽ trình duyệt bị trả do sai chi tiết cấu tạo, kích thước (dim) hoặc ghi chú (tag) so với thiết kế",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ xung đột bản vẽ liên bộ môn còn tồn tại sau bước kiểm tra phối hợp hoặc phát hành sai phiên bản bản vẽ cho bộ phận thi công",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ hồ sơ bản vẽ thiếu, thất lạc hoặc không truy xuất được căn cứ phê duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số vụ tự ý chuyển giao/cung cấp bản vẽ chưa được phê duyệt ra công trường để thi công",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 15.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần phát hành bản vẽ đủ điều kiện thi công chậm kế hoạch được duyệt",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần bàn giao bản vẽ hoàn công chậm so với thời hạn được giao ảnh hưởng các bộ phận khác",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "III",
     "name": "Số lần cập nhật thay đổi thiết kế vào bản vẽ chậm thời hạn được giao",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bản vẽ sai dẫn đến việc bóc tách vật tư sai, đặt hàng thừa/thiếu ảnh hưởng tài chính Công ty và tiến độ dự án",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 20.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 19,
   "sheet": "3.19 Shop Drawing",
   "name": "Nhân viên Shop Drawing",
   "section": "SHOP DRAWING",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần bản vẽ trình duyệt bị trả do sai chi tiết cấu tạo, kích thước (dim) hoặc ghi chú (tag) so với thiết kế",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần trình duyệt hoặc cung cấp sai phiên bản bản vẽ cho các bộ phận thi công, phối hợp",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ hồ sơ bản vẽ thiếu, thất lạc hoặc không truy xuất được căn cứ phê duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số vụ tự ý chuyển giao/cung cấp bản vẽ chưa được phê duyệt ra công trường để thi công",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 15.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần phát hành bản vẽ đủ điều kiện thi công chậm kế hoạch được duyệt",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần bàn giao bản vẽ hoàn công chậm so với thời hạn được giao ảnh hưởng các bộ phận khác",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "III",
     "name": "Số lần cập nhật thay đổi thiết kế vào bản vẽ chậm thời hạn được giao",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bản vẽ sai dẫn đến việc bóc tách vật tư sai, đặt hàng thừa/thiếu ảnh hưởng tài chính Công ty và tiến độ dự án",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 20,
   "sheet": "3.20 TN QA-QC",
   "name": "Trưởng nhóm QA/QC",
   "section": "QA/QC",
   "grade": "3B",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần bị cơ quan nhà nước nhắc nhở về thiếu và sai sót hồ sơ quản lý chất lượng dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần hồ sơ chất lượng không đạt ảnh hưởng kế hoạch thanh quyết toán với CĐT và tiến độ dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ hồ sơ chất lượng sai, cho phép chuyển bước khi chưa hoàn thành kiểm tra bị CĐT/TVGS từ chối",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số lần xảy ra sự cố nghiêm trọng hoặc bị CĐT/TVGS phạt về chất lượng",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 20.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "sub": {
      "code": "6a",
      "name": "Trong đó: số lần xảy ra sự cố nghiêm trọng (có là tiêu chí 6 = 0 điểm)",
      "unit": "Lần"
     }
    },
    {
     "no": 7,
     "group": "III",
     "name": "Tỷ lệ lần nghiệm thu chậm do thiếu hồ sơ, mẫu thử hoặc điều kiện chuẩn bị trên tổng số lần nghiệm thu",
     "unit": "%",
     "norm": 0.05,
     "weight": 10.0,
     "method": "TN",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.1
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần bàn giao hồ sơ chất lượng chậm mốc thanh toán hoặc bàn giao công trình",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Năng suất hồ sơ chất lượng được phê duyệt (số bộ/nhân sự)",
     "unit": "Bộ/người",
     "norm": null,
     "weight": 10.0,
     "method": "KH",
     "allowNa": true,
     "hint": "Cách nhập: Nhập giá trị thực hiện và kế hoạch, chỉ số được giao. Tính điểm: Tỷ lệ = thực hiện ÷ kế hoạch. Dưới 70%: 0 điểm; từ 70%: điểm = điểm tối đa × tỷ lệ; từ 100%: đủ điểm. Ví dụ: Kế hoạch 1.000 tỷ, thực hiện 850 tỷ = 85%, điểm tối đa 15 → 12,75 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ hoàn thành hồ sơ nghiệm thu so với sản lượng thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {}
  },
  {
   "no": 21,
   "sheet": "3.21 CV QA-QC",
   "name": "Chuyên viên QA/QC",
   "section": "QA/QC",
   "grade": "4A",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần hồ sơ chất lượng không đạt ảnh hưởng kế hoạch thanh quyết toán với CĐT và tiến độ dự án",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ dùng thiết bị đo không đạt chuẩn hoặc chưa kiểm định tại hiện trường",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ hồ sơ chất lượng sai nội dung, thiếu thành phần hoặc thất lạc",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Tỷ lệ hồ sơ nghiệm thu đạt ngay lần đầu",
     "unit": "%",
     "norm": 0.9,
     "weight": 20.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 7,
     "group": "III",
     "name": "Tỷ lệ lần nghiệm thu chậm do thiếu hồ sơ, mẫu thử hoặc điều kiện chuẩn bị trên tổng số lần nghiệm thu",
     "unit": "%",
     "norm": 0.05,
     "weight": 10.0,
     "method": "TN",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.1
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần bàn giao hồ sơ chất lượng chậm mốc thanh toán hoặc bàn giao công trình",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Tỷ lệ hoàn thành hồ sơ nghiệm thu so với sản lượng thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bố trí kiểm tra, thí nghiệm trùng lặp hoặc sai nhu cầu, gây lãng phí",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 22,
   "sheet": "3.22 QA-QC",
   "name": "Nhân viên QA/QC",
   "section": "QA/QC",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần hồ sơ chất lượng không đạt ảnh hưởng kế hoạch thanh quyết toán với CĐT và tiến độ dự án",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ dùng thiết bị đo không đạt chuẩn hoặc chưa kiểm định tại hiện trường",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ hồ sơ chất lượng sai, thiếu thành phần hoặc thất lạc do Trưởng nhóm/CHT phát hiện",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Tỷ lệ hồ sơ nghiệm thu đạt ngay lần đầu",
     "unit": "%",
     "norm": 0.9,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần nghiệm thu chậm do thiếu hồ sơ, mẫu thử hoặc điều kiện chuẩn bị, báo cáo, bằng chứng khắc phục lỗi sai thực tế",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần bàn giao hồ sơ chất lượng chậm mốc thanh toán hoặc bàn giao công trình",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Tỷ lệ hoàn thành hồ sơ nghiệm thu so với sản lượng thi công",
     "unit": "%",
     "norm": 0.95,
     "weight": 15.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ bố trí kiểm tra, thí nghiệm trùng lặp hoặc sai nhu cầu, gây lãng phí",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 23,
   "sheet": "3.23 TBP ATLĐ khu vực",
   "name": "Trưởng bộ phận An toàn lao động (theo khu vực)",
   "section": "AN TOÀN LAO ĐỘNG – Y TẾ",
   "grade": "3A",
   "assessor": "Trưởng Ban An toàn",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần bị đình chỉ thi công hoặc xử phạt hành chính bởi cơ quan nhà nước liên quan an toàn hoặc để xảy ra tai nạn lao động nghiêm trọng thuộc khu vực quản lý",
     "unit": "Lần",
     "norm": 0.0,
     "weight": 20.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số vụ thiếu biện pháp kiểm soát bắt buộc hoặc không đình chỉ, chậm báo cáo vượt cấp khi nguy cơ mất an toàn cao thuộc khu vực quản lý",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 15.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "I",
     "name": "Số vụ không kiểm soát để nguy cơ mất an toàn tái diễn bị CĐT/TVGS nhắc nhở, phạt thuộc khu vực quản lý",
     "unit": "Vụ",
     "norm": null,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 2.0
    },
    {
     "no": 4,
     "group": "I",
     "name": "Tỷ lệ hồ sơ nhân lực đạt yêu cầu trên tổng số hồ sơ nhân lực thuộc khu vực quản lý",
     "unit": "%",
     "norm": 1.0,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần hồ sơ, phương án an toàn đã duyệt bị CĐT/TVGS không chấp thuận do sai, thiếu thành phần",
     "unit": "Lần",
     "norm": null,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 3.0
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số vụ chỉ đạo không kịp thời việc khắc phục sự cố ATLĐ – VSMT – PCCC",
     "unit": "Vụ",
     "norm": null,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 1.0
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần phê duyệt hồ sơ an toàn chậm ảnh hưởng đến tiến độ dự án",
     "unit": "Lần",
     "norm": null,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 3.0
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần phê duyệt dự trù trang thiết bị an toàn, triển khai thực hiện không đầy đủ hoặc sai nhu cầu, định mức",
     "unit": "Lần",
     "norm": null,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm.",
     "normPerProject": 3.0
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Tỷ lệ dự án thực hiện TBM định kỳ đúng quy định trên tổng số dự án quản lý",
     "unit": "%",
     "norm": 1.0,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 11,
     "group": "IV",
     "name": "Kết quả kỳ sát hạch Chuẩn thủ lĩnh",
     "unit": "Đạt/ Không đạt",
     "norm": "Đạt",
     "weight": 5.0,
     "method": "DAT",
     "allowNa": true,
     "hint": "Cách nhập: Chọn Đạt hoặc Không đạt. Năm không tổ chức sát hạch: Không áp dụng. Tính điểm: Đạt: đủ điểm; Không đạt: 0 điểm. Ví dụ: Điểm tối đa 5: Đạt → 5 điểm; Không đạt → 0 điểm."
    },
    {
     "no": 12,
     "group": "IV",
     "name": "Tỷ lệ nhân sự được dẫn dắt, đào tạo đạt yêu cầu so với kế hoạch",
     "unit": "%",
     "norm": 0.8,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": true,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    }
   ],
   "dkkc": {},
   "projects": {
    "code": "A.3",
    "label": "Số dự án điều hành trong kỳ"
   }
  },
  {
   "no": 24,
   "sheet": "3.24 TN ATLĐ",
   "name": "Trưởng nhóm An toàn lao động",
   "section": "AN TOÀN LAO ĐỘNG – Y TẾ",
   "grade": "3B",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần để người/thiết bị vào thi công khi chưa đủ điều kiện an toàn",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số lần bị đình chỉ thi công hoặc xử phạt hành chính bởi cơ quan nhà nước liên quan an toàn hoặc để xảy ra tai nạn lao động nghiêm trọng",
     "unit": "Lần",
     "norm": 0.0,
     "weight": 20.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "I",
     "name": "Số vụ đồng ý cho phép công việc nguy hiểm thực hiện khi hiện trường thiếu biện pháp kiểm soát bắt buộc hoặc không đình chỉ, chậm báo cáo vượt cấp khi nguy cơ mất an toàn cao",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 15.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 4,
     "group": "I",
     "name": "Tỷ lệ hồ sơ nhân lực đạt yêu cầu trên tổng số hồ sơ nhân lực",
     "unit": "%",
     "norm": 1.0,
     "weight": 5.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần trình duyệt không đạt về phương án an toàn do còn thiếu biện pháp kiểm soát nguy cơ, hồ sơ an toàn sai, thiếu thành phần",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần trình hồ sơ an toàn chậm ảnh hưởng đến tiến độ dự án",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số vụ ứng cứu/xử lý chậm so với phương án khẩn cấp được duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần dự trù trang thiết bị an toàn, triển khai thực hiện không đầy đủ hoặc sai nhu cầu, định mức",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số lần không tổ chức TBM định kỳ theo quy định",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 25,
   "sheet": "3.25 CV ATLĐ",
   "name": "Chuyên viên An toàn lao động",
   "section": "AN TOÀN LAO ĐỘNG – Y TẾ",
   "grade": "4A",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần để người/thiết bị vào thi công khi chưa đủ điều kiện an toàn",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số vụ để công việc nguy hiểm thực hiện khi thiếu biện pháp kiểm soát an toàn",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 20.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "I",
     "name": "Số lần chậm nhắc nhở, đôn đốc, báo cáo hoặc lập biên bản khi xảy ra tình trạng vi phạm an toàn",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "I",
     "name": "Tỷ lệ hồ sơ nhân lực đạt yêu cầu trên tổng số hồ sơ nhân lực",
     "unit": "%",
     "norm": 1.0,
     "weight": 10.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần trình duyệt không đạt về phương án an toàn do còn thiếu biện pháp kiểm soát nguy cơ, hồ sơ an toàn sai, thiếu thành phần",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần trình hồ sơ an toàn chậm ảnh hưởng đến tiến độ dự án",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số vụ ứng cứu/xử lý chậm so với phương án khẩn cấp được duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần dự trù trang thiết bị an toàn, triển khai thực hiện không đầy đủ hoặc sai nhu cầu, định mức",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số lần không tổ chức TBM định kỳ theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 26,
   "sheet": "3.26 NV ATLĐ",
   "name": "Nhân viên An toàn lao động",
   "section": "AN TOÀN LAO ĐỘNG – Y TẾ",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần để người/thiết bị vào thi công khi chưa đủ điều kiện an toàn",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 20.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số vụ để công việc thực hiện khi thiếu biện pháp cảnh báo kiểm soát an toàn",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "I",
     "name": "Số lần chậm nhắc nhở, đôn đốc, báo cáo hoặc lập biên bản khi xảy ra tình trạng vi phạm an toàn",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "I",
     "name": "Tỷ lệ hồ sơ nhân lực đạt yêu cầu trên tổng số hồ sơ nhân lực",
     "unit": "%",
     "norm": 1.0,
     "weight": 10.0,
     "method": "TTP",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Chưa đạt mục tiêu thì ghi diễn giải. Tính điểm: Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu. Ví dụ: Mục tiêu 100%, điểm tối đa 15: thực tế 90% → 13,50 điểm; 65% → 0 điểm; đạt mục tiêu → 15 điểm.",
     "maxValue": 5.0
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "II",
     "name": "Số vụ bị CĐT/TVGS nhắc nhở hoặc phạt liên quan đến công tác ATLĐ – VSMT – PCCC",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần trình hồ sơ an toàn chậm ảnh hưởng đến tiến độ dự án",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số vụ ứng cứu/xử lý chậm so với phương án khẩn cấp được duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần dự trù trang thiết bị an toàn, triển khai thực hiện không đầy đủ hoặc sai nhu cầu, định mức",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số lần không tổ chức TBM định kỳ theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 27,
   "sheet": "3.27 Y tế",
   "name": "Y tế",
   "section": "AN TOÀN LAO ĐỘNG – Y TẾ",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không kiểm soát để thiếu thuốc, dụng cụ hoặc điều kiện sơ cấp cứu theo phương án được duyệt",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số vụ xử lý y tế sai phạm vi chuyên môn hoặc quy trình được phép thực hiện",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 20.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ để thuốc, dụng cụ y tế không đạt yêu cầu bảo quản hoặc hết hạn sử dụng",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ hồ sơ sức khỏe sai nội dung, thiếu thông tin hoặc vi phạm bảo mật",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần bàn giao thiếu thông tin y tế bắt buộc khi chuyển tuyến người bệnh",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần đề xuất tổ chức thực hiện khám sức khỏe chậm theo quy định/tình huống",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần báo cáo sức khỏe, dịch bệnh hoặc sự việc y tế chậm thời hạn quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "III",
     "name": "Số lần chậm sơ cứu ban đầu hoặc chậm thông báo, điều xe chuyển người bệnh đi cấp cứu",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số vụ dự trù thuốc, vật tư y tế sai nhu cầu được duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ thuốc, vật tư y tế thất thoát do sai sót cấp phát, giao nhận, bảo quản",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 28,
   "sheet": "3.28 TN Thủ kho",
   "name": "Trưởng nhóm Thủ kho",
   "section": "KHO",
   "grade": "3B",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn, PCCC tại kho, bãi khu vực phụ trách",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần không tuân thủ quy trình nhập hàng (kiểm kê chất lượng, số lượng, quy cách ban đầu)",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần tồn kho thực tế lệch sổ theo dõi, không có chứng từ giải trình",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần cấp bảo hộ lao động không đúng theo quy định",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần cấp vật tư chậm so với yêu cầu đã được duyệt của bộ phận thi công",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần cập nhật hoặc bàn giao chứng từ kho chậm thời hạn đối chiếu ảnh hưởng thanh toán NCC",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Tỷ lệ giá trị vật tư, máy móc thiết bị hư hỏng, mất mát do thiếu kiểm tra, kiểm soát, bảo quản sai biện pháp trên tổng giá trị vật tư nhập kho và máy móc thiết bị thuê, mua của công trình",
     "unit": "%",
     "norm": 0.02,
     "weight": 20.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.1
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần chậm báo cáo, cảnh báo ngưỡng tồn kho, điều phối vật tư, thiết bị",
     "unit": "Lần",
     "norm": 3.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ chốt, tổng hợp số liệu giao nhận vật tư tổ đội sai lệch, ảnh hưởng khấu trừ",
     "unit": "Vụ",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 29,
   "sheet": "3.29 CV Thủ kho",
   "name": "Chuyên viên Thủ kho",
   "section": "KHO",
   "grade": "4A",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn, PCCC tại kho, bãi phụ trách",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần không tuân thủ quy trình nhập hàng (kiểm kê chất lượng, số lượng, quy cách ban đầu)",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần tồn kho thực tế lệch sổ theo dõi, không có chứng từ giải trình",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần cấp bảo hộ lao động không đúng theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần cấp vật tư chậm so với yêu cầu đã được duyệt của bộ phận thi công",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần cập nhật hoặc bàn giao chứng từ kho chậm thời hạn đối chiếu ảnh hưởng thanh toán NCC",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Tỷ lệ giá trị vật tư, máy móc thiết bị hư hỏng, mất mát do thiếu kiểm tra, kiểm soát, bảo quản sai biện pháp trên tổng giá trị vật tư nhập kho và máy móc thiết bị thuê, mua của công trình",
     "unit": "%",
     "norm": 0.02,
     "weight": 20.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.1
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần chậm báo cáo, cảnh báo ngưỡng tồn kho",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ chốt, tổng hợp số liệu giao nhận vật tư tổ đội sai lệch, ảnh hưởng khấu trừ",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 30,
   "sheet": "3.30 Thủ kho",
   "name": "Thủ kho",
   "section": "KHO",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn, PCCC tại kho, bãi phụ trách",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần không tuân thủ quy trình nhập hàng (kiểm kê chất lượng, số lượng, quy cách ban đầu)",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số lần không thực hiện hoặc không hoàn thành đúng yêu cầu của Ban Lãnh đạo/Ban Kiểm soát",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần tồn kho thực tế lệch sổ theo dõi, không có chứng từ giải trình",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số lần cấp bảo hộ lao động không đúng theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần cấp vật tư chậm so với yêu cầu đã được duyệt của bộ phận thi công",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần cập nhật hoặc bàn giao chứng từ kho chậm thời hạn đối chiếu ảnh hưởng thanh toán NCC",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Tỷ lệ giá trị vật tư, máy móc thiết bị hư hỏng, mất mát do thiếu kiểm tra, kiểm soát, bảo quản sai biện pháp trên tổng giá trị vật tư nhập kho và máy móc thiết bị thuê, mua của công trình",
     "unit": "%",
     "norm": 0.02,
     "weight": 15.0,
     "method": "TN",
     "allowNa": false,
     "hint": "Cách nhập: Nhập tỷ lệ thực tế. Vượt mục tiêu thì ghi diễn giải. Tính điểm: Trong mục tiêu: đủ điểm. Vượt mục tiêu: giảm đều đến 0 điểm tại mốc 0 điểm. Ví dụ: Hao hụt, mục tiêu 2%, điểm tối đa 10: 3% → 5,00 điểm; từ 4% → 0 điểm.",
     "maxValue": 5.0,
     "zeroAt": 0.1
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần chậm báo cáo, cảnh báo ngưỡng tồn kho",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ chốt, tổng hợp số liệu giao nhận vật tư tổ đội sai lệch, ảnh hưởng khấu trừ",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 31,
   "sheet": "3.31 CV Điện nước",
   "name": "Chuyên viên Điện nước",
   "section": "ĐIỆN NƯỚC",
   "grade": "4A",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ thiếu kiểm soát an toàn khi lắp đặt, sửa chữa hoặc vận hành điện nước tạm",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số vụ thiếu kiểm soát đóng điện, cấp nước hoặc vận hành hệ thống tạm khi chưa nghiệm thu an toàn",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 20.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ hệ thống điện nước tạm bàn giao không đạt yêu cầu kỹ thuật được duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ sự cố điện nước tạm tái diễn do sửa chữa chưa đúng nguyên nhân",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ bảo dưỡng sai kỹ thuật làm hư hỏng thiết bị điện nước tạm",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần bàn giao điểm cấp điện nước tạm chậm so với mốc thi công",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần khôi phục cấp điện nước tạm chậm so với kế hoạch",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Số vụ chậm phát hiện, ngắt nguồn hoặc xử lý sự cố rò rỉ, dùng điện nước sai mục đích gây thiệt hại",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số vụ dự trù hoặc sử dụng vật tư điện nước tạm sai nhu cầu được duyệt",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ thiết bị, công cụ điện nước tạm bị thất thoát do quản lý, bảo quản sai",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 32,
   "sheet": "3.32 Điện nước",
   "name": "Điện nước",
   "section": "ĐIỆN NƯỚC",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số vụ vi phạm an toàn khi lắp đặt, sửa chữa hoặc vận hành điện nước tạm",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "I",
     "name": "Số vụ tự ý đóng điện, cấp nước hoặc vận hành hệ thống tạm khi chưa nghiệm thu an toàn",
     "unit": "Vụ",
     "norm": 0.0,
     "weight": 20.0,
     "method": "NT",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: 0 vụ: đủ điểm; từ 1 vụ: 0 điểm. Ví dụ: Điểm tối đa 15: 0 vụ → 15 điểm; 1 vụ → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ lắp đặt, sửa chữa điện nước tạm không đạt yêu cầu kỹ thuật",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số vụ bảo dưỡng sai kỹ thuật làm hư hỏng thiết bị điện nước tạm",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "II",
     "name": "Số vụ sự cố điện nước tạm tái diễn do sửa chữa chưa đúng nguyên nhân",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần bàn giao điểm cấp điện nước tạm chậm so với mốc thi công",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần khôi phục cấp điện nước tạm chậm so với kế hoạch",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Số vụ chậm phát hiện, ngắt nguồn hoặc xử lý sự cố rò rỉ, dùng điện nước sai mục đích gây thiệt hại",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số vụ sử dụng vật tư điện nước tạm sai khối lượng hoặc mục đích được giao",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số vụ thiết bị, công cụ điện nước tạm bị thất thoát do quản lý, bảo quản sai",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  },
  {
   "no": 33,
   "sheet": "3.33 Thư ký công trình",
   "name": "Thư ký công trình",
   "section": "HÀNH CHÍNH",
   "grade": "5",
   "assessor": "Chỉ huy trưởng",
   "clusterManager": false,
   "groups": [
    {
     "code": "I",
     "name": "AN TOÀN"
    },
    {
     "code": "II",
     "name": "CHẤT LƯỢNG"
    },
    {
     "code": "III",
     "name": "TIẾN ĐỘ"
    },
    {
     "code": "IV",
     "name": "HIỆU QUẢ"
    }
   ],
   "criteria": [
    {
     "no": 1,
     "group": "I",
     "name": "Số lần không tuân thủ quy định ATLĐ – VSMT – PCCC",
     "unit": "Lần",
     "norm": 1.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 2,
     "group": "II",
     "name": "Số lần không phát hành biên bản họp hoặc các biên bản nội bộ làm ảnh hưởng công việc chung",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 3,
     "group": "II",
     "name": "Số vụ hồ sơ hành chính thất lạc, lộ thông tin hoặc không truy xuất được",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 15.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 4,
     "group": "II",
     "name": "Số lần phải điều chỉnh do sai số liệu các bảng theo dõi theo quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 5,
     "group": "III",
     "name": "Số lần chuyển văn bản nội bộ sai đầu mối hoặc chậm thời hạn, ảnh hưởng đến các bộ phận khác",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 6,
     "group": "III",
     "name": "Số lần gởi sai/chậm các biên bản liên quan CĐT/TVGS làm ảnh hưởng đến các bộ phận liên quan",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 7,
     "group": "III",
     "name": "Số lần chậm hoàn ứng, giải chi so với quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 10.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 8,
     "group": "IV",
     "name": "Số vụ chi tiền sai nội dung phê duyệt hoặc thiếu chứng từ thanh toán",
     "unit": "Vụ",
     "norm": 1.0,
     "weight": 20.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 9,
     "group": "IV",
     "name": "Số lần báo cáo quân số sai, không đúng thời gian quy định",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    },
    {
     "no": 10,
     "group": "IV",
     "name": "Số lần chậm xử lý phiếu điều chuyển",
     "unit": "Lần",
     "norm": 2.0,
     "weight": 5.0,
     "method": "LOI",
     "allowNa": false,
     "hint": "Cách nhập: Nhập số vụ, số lần phát sinh trong kỳ; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Tính điểm: Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (định mức + 1)); vượt định mức = 0 điểm. Ví dụ: Định mức 2 lần, điểm tối đa 15: 0 lần → 15; 1 lần → 10,00; 2 lần → 5,00; từ 3 lần → 0 điểm."
    }
   ],
   "dkkc": {}
  }
 ]
};
