/** Bộ KPI tập thể Cụm công trình — V18 (nạp từ file KPI_15_cum_CT_BCH_V18, sheet 3.1–3.4). Sinh bằng công cụ trích — không sửa tay. */
import type { SiteKpiConfig } from "./site-kpi";

export const SITE_KPI_V18_RAW = {
 "weights": {
  "tc1": 35,
  "tc2": 10,
  "tc3": 55
 },
 "groups": [
  {
   "code": "I",
   "name": "AN TOÀN",
   "max": 30.0
  },
  {
   "code": "II",
   "name": "CHẤT LƯỢNG",
   "max": 25.0
  },
  {
   "code": "III",
   "name": "TIẾN ĐỘ",
   "max": 25.0
  },
  {
   "code": "IV",
   "name": "HIỆU QUẢ",
   "max": 20.0
  }
 ],
 "criteria": [
  {
   "code": "I.1",
   "group": "I",
   "name": "Số vụ tai nạn lao động nghiêm trọng (tử vong hoặc bị thương nặng theo phân loại của pháp luật) trên công trường",
   "short": "TNLĐ nghiêm trọng",
   "unit": "Vụ",
   "method": "CL",
   "target": 0.0,
   "maxScore": 8.0,
   "allowNa": false,
   "resetK": true,
   "naWhen": "",
   "hint": "Nhập số vụ phát sinh trong năm; không có thì nhập 0. Có phát sinh thì ghi diễn giải. Phát sinh từ 1 vụ = 0 điểm, ghi là lỗi nghiêm trọng; kết quả cụm: Không được xét. Ví dụ: 0 vụ → 8 điểm; 1 vụ → 0 điểm, kết quả cụm: Không được xét.",
   "source": ""
  },
  {
   "code": "I.2",
   "group": "I",
   "name": "Số vụ tai nạn lao động nhẹ gây ảnh hưởng sức khỏe người lao động, uy tín, hình ảnh hoặc tài chính Công ty",
   "short": "TNLĐ nhẹ",
   "unit": "Vụ",
   "method": "HM",
   "target": 3.0,
   "maxScore": 6.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số vụ phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 3 vụ, điểm tối đa 6: 0 vụ → 6; 1 vụ → 4.50; 3 vụ → 1.50; từ 4 vụ → 0 điểm.",
   "source": ""
  },
  {
   "code": "I.3",
   "group": "I",
   "name": "Tỷ lệ hoàn thành huấn luyện ATLĐ, khám sức khỏe định kỳ, cấp phát bảo hộ và hồ sơ pháp lý an toàn (người lao động, thiết bị) (Số hồ sơ hoàn thành/Tổng hồ sơ cần thực hiện)",
   "short": "Hồ sơ an toàn hoàn thành",
   "unit": "%",
   "method": "TL",
   "target": 1.0,
   "maxScore": 5.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập tỷ lệ thực tế (%). Chưa đạt mục tiêu thì ghi diễn giải. Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu Ví dụ: Mục tiêu 100%, thực tế 90% → 5 × 90% ÷ 100% = 4.50 điểm; thực tế 65% → 0 điểm; đạt mục tiêu → 5 điểm.",
   "source": ""
  },
  {
   "code": "I.4",
   "group": "I",
   "name": "Số lần không giải quyết triệt để cảnh báo của BLĐ/BKS về ATLĐ – VSMT – PCCC – ANTT hoặc vi phạm quy định, quy chế Công ty",
   "short": "Không giải quyết cảnh báo AT",
   "unit": "Lần",
   "method": "HM",
   "target": 3.0,
   "maxScore": 6.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 3 lần, điểm tối đa 6: 0 lần → 6; 1 lần → 4.50; 3 lần → 1.50; từ 4 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "I.5",
   "group": "I",
   "name": "Số lần bị CĐT, cơ quan chức năng, chính quyền địa phương, dân cư lập biên bản phạt hoặc phàn nàn về ATLĐ – VSMT – PCCC – ANTT",
   "short": "BBP, phàn nàn về AT",
   "unit": "Lần",
   "method": "HM",
   "target": 3.0,
   "maxScore": 5.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 3 lần, điểm tối đa 5: 0 lần → 5; 1 lần → 3.75; 3 lần → 1.25; từ 4 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "II.1",
   "group": "II",
   "name": "Số sự cố chất lượng nghiêm trọng ảnh hưởng an toàn kết cấu, phải phá dỡ toàn bộ hoặc một phần hạng mục",
   "short": "Sự cố chất lượng nghiêm trọng",
   "unit": "Vụ",
   "method": "CL",
   "target": 0.0,
   "maxScore": 7.0,
   "allowNa": false,
   "resetK": true,
   "naWhen": "",
   "hint": "Nhập số vụ phát sinh trong năm; không có thì nhập 0. Có phát sinh thì ghi diễn giải. Phát sinh từ 1 vụ = 0 điểm, ghi là lỗi nghiêm trọng; kết quả cụm: Chờ Ban Lãnh đạo xem xét. Ví dụ: 0 vụ → 7 điểm; 1 vụ → 0 điểm, kết quả cụm: Chờ Ban Lãnh đạo xem xét.",
   "source": ""
  },
  {
   "code": "II.2",
   "group": "II",
   "name": "Số lần không giải quyết triệt để quy định, quy trình quản lý chất lượng hoặc cảnh báo của BLĐ/BKS",
   "short": "Không giải quyết cảnh báo CL",
   "unit": "Lần",
   "method": "HM",
   "target": 3.0,
   "maxScore": 5.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 3 lần, điểm tối đa 5: 0 lần → 5; 1 lần → 3.75; 3 lần → 1.25; từ 4 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "II.3",
   "group": "II",
   "name": "Số lần bị CĐT/TVGS từ chối nghiệm thu về chất lượng sản phẩm (có văn bản)",
   "short": "CĐT/TVGS từ chối nghiệm thu",
   "unit": "Lần",
   "method": "HM",
   "target": 3.0,
   "maxScore": 4.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 3 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 3.00; 3 lần → 1.00; từ 4 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "II.4",
   "group": "II",
   "name": "Mức độ hoàn thành về việc nghiệm thu, bàn giao hạng mục/công trình đạt ngay lần đầu",
   "short": "Nghiệm thu đạt lần đầu",
   "unit": "%",
   "method": "TL",
   "target": 0.9,
   "maxScore": 5.0,
   "allowNa": true,
   "resetK": false,
   "naWhen": "Trong năm không có đợt nghiệm thu, bàn giao nào.",
   "hint": "Nhập tỷ lệ thực tế (%). Chưa đạt mục tiêu thì ghi diễn giải. Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu Ví dụ: Mục tiêu 90%, thực tế 80% → 5 × 80% ÷ 90% = 4.44 điểm; thực tế 65% → 0 điểm; đạt từ mục tiêu → 5 điểm.",
   "source": ""
  },
  {
   "code": "II.5",
   "group": "II",
   "name": "Số lần bị CĐT lập biên bản phạt hoặc phàn nàn về chất lượng thi công",
   "short": "BBP, phàn nàn về CL",
   "unit": "Lần",
   "method": "HM",
   "target": 5.0,
   "maxScore": 4.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 5 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 3.33; 5 lần → 0.67; từ 6 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "III.1",
   "group": "III",
   "name": "Tỷ lệ mốc tiến độ hoàn thành đúng hạn theo Tracking (Hoàn thành Móng/ đóng nắp hầm/ cất nóc so với TĐ CĐT)",
   "short": "Mốc tiến độ đúng hạn",
   "unit": "%",
   "method": "TL",
   "target": 1.0,
   "maxScore": 9.0,
   "allowNa": true,
   "resetK": false,
   "naWhen": "Trong năm không có mốc tiến độ đến hạn.",
   "hint": "Nhập tỷ lệ thực tế (%). Chưa đạt mục tiêu thì ghi diễn giải. Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu Ví dụ: Mục tiêu 100%, thực tế 90% → 9 × 90% ÷ 100% = 8.10 điểm; thực tế 65% → 0 điểm; đạt từ mục tiêu → 9 điểm.",
   "source": ""
  },
  {
   "code": "III.2",
   "group": "III",
   "name": "Mức độ hoàn thành về việc báo cáo tracking đúng hạn, trình bày đúng theo quy định",
   "short": "Báo cáo tracking đúng hạn",
   "unit": "%",
   "method": "TL",
   "target": 0.95,
   "maxScore": 6.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập tỷ lệ thực tế (%). Chưa đạt mục tiêu thì ghi diễn giải. Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu Ví dụ: Mục tiêu 95%, thực tế 85% → 6 × 85% ÷ 95% = 5.37 điểm; thực tế 65% → 0 điểm; đạt từ mục tiêu → 6 điểm.",
   "source": ""
  },
  {
   "code": "III.3",
   "group": "III",
   "name": "Số lần bị CĐT phạt hoặc nhắc nhở về tiến độ mà không giải trình, bảo vệ được",
   "short": "CĐT phạt, nhắc tiến độ",
   "unit": "Lần",
   "method": "HM",
   "target": 3.0,
   "maxScore": 6.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 3 lần, điểm tối đa 6: 0 lần → 6; 1 lần → 4.50; 3 lần → 1.50; từ 4 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "III.4",
   "group": "III",
   "name": "Số lần NTP/tổ đội không đáp ứng nhân lực theo cam kết, ảnh hưởng tiến độ",
   "short": "NTP/tổ đội thiếu nhân lực",
   "unit": "Lần",
   "method": "HM",
   "target": 3.0,
   "maxScore": 4.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 3 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 3.00; 3 lần → 1.00; từ 4 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "IV.1",
   "group": "IV",
   "name": "Doanh thu - chi phí (DT-CP) thực tế hoặc DT-CP TĐ3 so với DT-CP TĐ2 được duyệt (Thực tế hoặc TĐ3/TĐ2, yêu cầu ≤ 100%) {Bắt buộc phải đủ số liệu tất cả các công trình trong cụm; Thiếu là không đủ cơ sở đánh giá tiêu chí}",
   "short": "DT–CP so với TĐ2",
   "unit": "%",
   "method": "LZ",
   "target": 1.0,
   "maxScore": 7.0,
   "allowNa": true,
   "resetK": false,
   "naWhen": "Cả cụm chưa công trình nào có DT–CP TĐ2 được duyệt.",
   "hint": "Nhập tỷ lệ DT–CP thực tế (hoặc TĐ3) ÷ DT–CP TĐ2 của cả cụm (%); nhập số công trình đã có số liệu ở dòng IV.1a của phiếu. 0% (chưa có số liệu): 0 điểm. Trên 0% đến 100%: đủ điểm. Vượt 5% (105%): còn 50% điểm; vượt từ 10% (110%): 0 điểm. Số công trình có số liệu (IV.1a) ít hơn số công trình ở mục A.4: 0 điểm. Ví dụ: 100% → 7 điểm; 103% (vượt 3%) → 4.90; 105% → 3.50; từ 110% → 0 điểm.",
   "source": ""
  },
  {
   "code": "IV.2",
   "group": "IV",
   "name": "Số vụ vi phạm liêm chính, bảo mật: tham ô, nhận hối lộ, tiết lộ đơn giá/hợp đồng, che giấu biên bản phạt, báo cáo sai sự thật (ảnh cũ, ký khống, khai khống), tự ý thanh lý phế liệu…",
   "short": "Vi phạm liêm chính, bảo mật",
   "unit": "Vụ",
   "method": "CL",
   "target": 0.0,
   "maxScore": 4.0,
   "allowNa": false,
   "resetK": true,
   "naWhen": "",
   "hint": "Nhập số vụ phát sinh trong năm; không có thì nhập 0. Có phát sinh thì ghi diễn giải. Phát sinh từ 1 vụ = 0 điểm, ghi là lỗi nghiêm trọng; kết quả cụm: Không được xét. Ví dụ: 0 vụ → 4 điểm; 1 vụ → 0 điểm, kết quả cụm: Không được xét.",
   "source": ""
  },
  {
   "code": "IV.3",
   "group": "IV",
   "name": "Số lần không chủ động báo cáo, không thực hiện triệt để báo cáo, cảnh báo, yêu cầu của BLĐ/BKS/phòng ban; báo cáo chậm hoặc sai",
   "short": "Không thực hiện báo cáo, yêu cầu",
   "unit": "Lần",
   "method": "HM",
   "target": 4.0,
   "maxScore": 4.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số lần phát sinh trong năm; không phát sinh thì nhập 0. Có phát sinh thì ghi diễn giải. Mỗi lần trừ đều: điểm = điểm tối đa × (1 – số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm. Ví dụ: Hạn mức 4 lần, điểm tối đa 4: 0 lần → 4; 1 lần → 3.20; 4 lần → 0.80; từ 5 lần → 0 điểm.",
   "source": ""
  },
  {
   "code": "IV.4",
   "group": "IV",
   "name": "Số vụ chi trả tổ đội, người lao động không đủ hoặc quá 48 giờ sau khi Công ty chuyển tiền",
   "short": "Chi trả tổ đội quá 48 giờ",
   "unit": "Vụ",
   "method": "CL",
   "target": 0.0,
   "maxScore": 2.0,
   "allowNa": false,
   "resetK": false,
   "naWhen": "",
   "hint": "Nhập số vụ phát sinh trong năm; không có thì nhập 0. Có phát sinh thì ghi diễn giải. Phát sinh từ 1 vụ = 0 điểm, ghi là lỗi nghiêm trọng; kết quả cụm: Chờ Ban Lãnh đạo xem xét. Ví dụ: 0 vụ → 2 điểm; 1 vụ → 0 điểm, kết quả cụm: Chờ Ban Lãnh đạo xem xét.",
   "source": ""
  },
  {
   "code": "IV.5",
   "group": "IV",
   "name": "Tỷ lệ giá trị hồ sơ thanh toán được CĐT xác nhận so với sản lượng thực hiện",
   "short": "Hồ sơ TT được CĐT xác nhận",
   "unit": "%",
   "method": "TL",
   "target": 0.9,
   "maxScore": 3.0,
   "allowNa": true,
   "resetK": false,
   "naWhen": "Trong năm chưa đến đợt thanh toán theo hợp đồng.",
   "hint": "Không nhập, tự tính = doanh thu theo sản lượng hồ sơ ÷ doanh thu theo sản lượng hoàn thành (sheet 4). Dưới 70%: 0 điểm. Từ 70%: điểm = điểm tối đa × thực tế ÷ mục tiêu Ví dụ: Mục tiêu 90%, thực tế 80% → 3 × 80% ÷ 90% = 2.67 điểm; thực tế 65% → 0 điểm; đạt từ mục tiêu → 3 điểm.",
   "source": ""
  }
 ],
 "grading": [
  {
   "label": "Xuất sắc",
   "min": 90
  },
  {
   "label": "Tốt",
   "min": 80
  }
 ],
 "fallback": "Không được xét",
 "kTiers": [
  {
   "label": "Chuẩn",
   "min": 0,
   "k": 1,
   "exclusive": false
  },
  {
   "label": "Lớn",
   "min": 1500,
   "k": 1.05,
   "exclusive": false
  },
  {
   "label": "Đặc biệt",
   "min": 3500,
   "k": 1.1,
   "exclusive": false
  }
 ],
 "hmFlagMultiplier": 2,
 "tc2": {
  "max41": 60,
  "max42": 40,
  "thresholdCoef": 2
 },
 "v18": {
  "tc1Bands": [
   {
    "min": 0,
    "score": 0
   },
   {
    "min": 0.7,
    "score": 15
   },
   {
    "min": 0.75,
    "score": 30
   },
   {
    "min": 0.8,
    "score": 45
   },
   {
    "min": 0.85,
    "score": 60
   },
   {
    "min": 0.9,
    "score": 75
   },
   {
    "min": 0.95,
    "score": 90
   },
   {
    "min": 1,
    "score": 100
   }
  ],
  "tc1Bonus": 0.1,
  "b24": [
   {
    "max": 0,
    "score": 60
   },
   {
    "max": 0.0005,
    "score": 48
   },
   {
    "max": 0.001,
    "score": 36
   },
   {
    "max": 0.0015,
    "score": 24
   },
   {
    "max": 0.002,
    "score": 12
   }
  ],
  "over24": 0,
  "b25": [
   {
    "min": 1,
    "score": 40
   },
   {
    "min": 0.75,
    "score": 32
   },
   {
    "min": 0.5,
    "score": 24
   },
   {
    "min": 0.25,
    "score": 16
   }
  ],
  "partial25": 8,
  "zero25": 0,
  "lateFactor": 0.85,
  "tlMin": 0.7,
  "kMax": 1.1,
  "noAward": [
   "I.1",
   "IV.2"
  ],
  "pending": [
   "II.1",
   "IV.4"
  ],
  "autoRatio": "IV.5"
 }
};

/** V18 — phạt nhập theo triệu đồng */
export const SITE_KPI_V18: SiteKpiConfig = SITE_KPI_V18_RAW as SiteKpiConfig;
/** V20 (file KPI_15_cum_CT_BCH_V20) — giống V18, biên bản phạt nhập theo tỷ đồng */
export const SITE_KPI_V20_FILE: SiteKpiConfig = { ...SITE_KPI_V18, v18: { ...SITE_KPI_V18.v18!, penaltyUnit: "ty" } };
/** Mốc điểm TC1 (điều chỉnh 12/2026): theo điểm tỷ trọng, tối đa 35; giải trình phù hợp +10% số điểm đạt ở mốc */
export const TC1_POINT_BANDS = [
  { min: 0, score: 0 }, { min: 0.7, score: 5 }, { min: 0.75, score: 10 }, { min: 0.8, score: 15 },
  { min: 0.85, score: 20 }, { min: 0.9, score: 25 }, { min: 0.95, score: 30 }, { min: 1, score: 35 },
];
/** V20 đang dùng: như file V20, TC1 chấm theo mốc điểm mới */
export const SITE_KPI_V20: SiteKpiConfig = { ...SITE_KPI_V20_FILE, v18: { ...SITE_KPI_V20_FILE.v18!, tc1Bands: TC1_POINT_BANDS, tc1Points: true } };
