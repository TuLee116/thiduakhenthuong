"use client";
import { useMemo } from "react";
import { SampleGuide as Guide, type SampleRow } from "@/components/sample-guide";
import { computeStage, type NumOrNa, type SiteKpiConfig, type SiteKpiInput } from "@/server/kpi/site-kpi";

/**
 * Bảng nhập mẫu cho Cấp 1 (BCH tự đánh giá) — số liệu GIẢ ĐỊNH để tham khảo cách nhập và diễn giải.
 * Điểm tính bằng chính bộ tính của phiếu (computeStage), nên luôn khớp mẫu KPI đang dùng.
 */
const SAMPLE: SiteKpiInput = {
  contractCount: 4, contractValue: 900, plan: 500, actualSL: 460, slCum: null, docValue: 420, penalty: 1.2, unresolved: 0.6, iv1a: 4,
  explain: "Phù hợp", onTime: "Có",
  values: { "I.1": 0, "I.2": 1, "I.3": 0.95, "I.4": 0, "I.5": 1, "II.1": 0, "II.2": 1, "II.3": 0, "II.4": 0.92, "II.5": 2, "III.1": 0.85, "III.2": 1, "III.3": 1, "III.4": 0, "IV.1": 1.02, "IV.2": 0, "IV.3": 0, "IV.4": 0 },
} as SiteKpiInput;

/** Diễn giải mẫu theo mã tiêu chí (cách ghi theo file KPI_11_cum_CT_BCH_V22); mã khác dùng diễn giải chung */
const NOTE: Record<string, string> = {
  "I.1": "Không phát sinh — nhập 0, không cần diễn giải.",
  "I.2": "01 vụ: công nhân NTP Hòa Phát trượt chân giàn giáo tầng 3 (CT Downtown, 12/05), xử lý sơ cứu, nghỉ 2 ngày — biên bản số 05/BB-AT.",
  "I.3": "Đạt 95%: còn thiếu hồ sơ kiểm định 01 vận thăng (đã đăng ký kiểm định 20/12).",
  "I.4": "Không phát sinh — nhập 0.",
  "I.5": "01 lần: UBND phường nhắc nhở che chắn bụi (CV số 112 ngày 08/08); đã khắc phục trong ngày.",
  "II.1": "Không phát sinh — nhập 0.",
  "II.2": "01 lần: BKS cảnh báo bảo dưỡng bê tông sàn tầng 5 chưa đúng quy trình; đã xử lý, chưa đóng biên bản đúng hạn.",
  "II.3": "Không phát sinh — nhập 0.",
  "II.4": "Đạt 92% = 46 / 50 lần nghiệm thu đạt ngay lần đầu (theo sổ nghiệm thu).",
  "II.5": "02 lần: CĐT phàn nàn về vệ sinh hoàn thiện sảnh (email 03/09, 21/10).",
  "III.1": "Đạt 85% = 17 / 20 mốc đúng hạn; trễ 03 mốc do CĐT chậm phê duyệt mẫu vật liệu (có văn bản).",
  "III.2": "Đạt 100%: nộp đủ 52 / 52 báo cáo tracking tuần đúng hạn.",
  "III.3": "01 lần: CĐT nhắc tiến độ phần mặt dựng (CV số 45 ngày 15/06).",
  "III.4": "Không phát sinh — nhập 0.",
  "IV.1": "102% = DT–CP thực tế (hoặc TĐ3) của 4 công trình ÷ DT–CP TĐ2 của cả cụm; vượt 2% → còn 80% điểm. Đủ 4/4 công trình có số liệu (nhập ở dòng IV.1a).",
  "IV.2": "Không phát sinh — nhập 0.",
  "IV.3": "Không phát sinh — nhập 0.",
  "IV.4": "Không phát sinh — nhập 0.",
  "IV.5": "Không nhập — tự tính = doanh thu theo sản lượng hồ sơ ÷ doanh thu theo sản lượng hoàn thành (Thông tin cụm công trình).",
};

const pct = (x: number) => `${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: 3 })}%`;
const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
const pts = (x: NumOrNa | undefined | null) => (x === "NA" ? "Không áp dụng" : num(x as number | null | undefined));

type Row = SampleRow;

export function SampleGuide({ cfg, part }: { cfg: SiteKpiConfig; part: "tc1" | "tc2" | "tc3" }) {
  const r = useMemo(() => computeStage(cfg, SAMPLE), [cfg]);
  const v = cfg.v18;
  const unit = v?.penaltyUnit === "ty" ? "tỷ" : "triệu";
  const rows: Row[] = [];
  let title = "";
  if (part === "tc1") {
    title = "Tiêu chí 01 – Theo sản lượng";
    rows.push(
      { code: "1.1", name: "Kế hoạch sản lượng năm của cụm", who: "Tự lấy", value: `${num(SAMPLE.plan)} tỷ`, note: "Tự lấy từ Thông tin cụm công trình (BKS nhập): doanh thu theo sản lượng cam kết năm 2026 = tháng 1–6 + cam kết tháng 7–12. Ban Lãnh đạo duyệt kế hoạch khác thì gõ đè." },
      { code: "1.2", name: "Sản lượng thực hiện trong năm", who: "Tự lấy", value: `${num(SAMPLE.actualSL)} tỷ`, note: "Tự lấy từ Thông tin cụm công trình: doanh thu theo sản lượng hoàn thành năm 2026 = tháng 1–11 + tháng 12." },
      { code: "1.3", name: "Tỷ lệ sản lượng thực hiện / kế hoạch", who: "Tự tính", value: r.tc1Ratio != null ? pct(r.tc1Ratio) : "—", note: `${num(SAMPLE.actualSL)} ÷ ${num(SAMPLE.plan)} → bậc từ 90% đến dưới 95%.` },
      { code: "1.4", name: "BKS đánh giá giải trình chưa đạt kế hoạch", who: "BKS", value: "Phù hợp", note: `Chỉ khi dưới 100%. Cấp 1 gửi giải trình (vd: CĐT dừng thi công hạng mục B 2 tháng); BKS ghi “Giải trình phù hợp” ở Thông tin cụm → điểm × ${(1 + (v?.tc1Bonus ?? 0)).toLocaleString("vi-VN", { minimumFractionDigits: 2 })}.` },
      { code: "", name: "ĐIỂM TIÊU CHÍ 01", who: "Tự tính", value: "", score: pts(v?.tc1Points ? r.tc1w : r.tc1), note: "Điểm theo bậc × (1 + thưởng giải trình), không vượt điểm tối đa. Cụm không ký cam kết: Không áp dụng, không xét thi đua.", strong: true },
    );
  } else if (part === "tc2") {
    title = "Tiêu chí 02 – Theo biên bản phạt của CĐT";
    rows.push(
      { code: "2.1", name: "Sản lượng hoàn thành trong năm", who: "Tự lấy", value: `${num(SAMPLE.actualSL)} tỷ`, note: "Tự lấy từ Thông tin cụm công trình (= mục 1.2) — mẫu số tỷ lệ phạt." },
      { code: "2.2", name: "Tổng giá trị biên bản phạt của CĐT", who: "Tự lấy", value: `${num(SAMPLE.penalty)} ${unit}`, note: "Tự lấy từ Thông tin cụm công trình (BKS nhập): 03 biên bản phạt CĐT trong năm." },
      { code: "2.3", name: "Phạt chưa và không khắc phục được", who: "Tự lấy", value: `${num(SAMPLE.unresolved)} ${unit}`, note: "Tự lấy từ Thông tin cụm công trình: 01 biên bản chưa được CĐT xóa, chưa giảm." },
      { code: "2.4", name: "Tỷ lệ phạt chưa khắc phục / sản lượng", who: "Tự tính", value: r.penaltyRate != null ? pct(r.penaltyRate) : "—", score: pts(r.tc2m24), note: `${num(SAMPLE.unresolved)} ÷ ${num(SAMPLE.actualSL)} → mốc ≤ 0,15%.` },
      { code: "2.5", name: "Tỷ lệ đã khắc phục", who: "Tự tính", value: SAMPLE.penalty ? pct(1 - (SAMPLE.unresolved ?? 0) / SAMPLE.penalty) : "—", score: pts(r.tc2m42), note: `1 − ${num(SAMPLE.unresolved)} ÷ ${num(SAMPLE.penalty)} → mốc ≥ 50%.` },
      { code: "2.6", name: "Gởi báo cáo giải trình biên bản phạt", who: "Cấp 1", value: "Có", note: `Chọn Có khi các công trình gởi giải trình đúng thời gian quy định. Chọn Không khi từ 2 công trình trở lên không gởi đúng hạn → Tiêu chí 02 × ${Math.round((v?.lateFactor ?? 0.85) * 100)}%; để trống cũng tính như Không. Cụm không bị phạt: bỏ trống.` },
      { code: "", name: "ĐIỂM TIÊU CHÍ 02", who: "Tự tính", value: "", score: pts(r.tc2), note: "Mục 2.4 + mục 2.5.", strong: true },
    );
  } else {
    title = "Tiêu chí 03 – An toàn – Chất lượng – Tiến độ – Hiệu quả";
    for (const g of cfg.groups) {
      rows.push({ code: g.code, name: g.name, who: "Tự tính", value: "", score: pts(r.groups[g.code]), note: `Tối đa ${g.max} điểm`, strong: true });
      for (const c of cfg.criteria.filter((x) => x.group === g.code)) {
        const auto = c.code === v?.autoRatio;
        const val = auto ? (SAMPLE.docValue && SAMPLE.actualSL ? SAMPLE.docValue / SAMPLE.actualSL : null) : (SAMPLE.values[c.code] ?? c.target);
        const isPct = c.unit.includes("%");
        rows.push({
          code: c.code, name: c.short || c.name, who: auto ? "Tự tính" : "Cấp 1",
          value: val === null || val === "NA" ? "—" : isPct ? `${((val as number) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%` : `${num(val as number)} ${c.unit.toLowerCase()}`,
          score: pts(r.items[c.code]), note: NOTE[c.code] ?? (val === 0 ? "Không phát sinh — nhập 0." : "Ghi rõ số liệu, thời gian, văn bản làm căn cứ."),
        });
        if (c.method === "LZ") rows.push({ code: `${c.code}a`, name: "Số công trình đã có số liệu DT–CP", who: "Cấp 1", value: `${num(SAMPLE.iv1a)} công trình`, note: `Đếm công trình đã có TĐ2 duyệt, có sản lượng năm 2026 và đã có DT–CP thực tế hoặc TĐ3. Bằng số công trình của cụm (${num(SAMPLE.contractCount)}) → tính điểm ${c.code}; ít hơn → ${c.code} = 0 điểm.` });
      }
    }
    rows.push({ code: "", name: "CỘNG ĐIỂM TC3 (chưa nhân K)", who: "Tự tính", value: "", score: pts(r.tc3Sum), note: "Cộng điểm 4 nhóm.", strong: true });
    rows.push({ code: "", name: "ĐIỂM TC3 = Cộng × K", who: "Tự tính", value: `K = ${r.kApplied != null ? r.kApplied.toLocaleString("vi-VN", { minimumFractionDigits: 2 }) : "—"}`, score: pts(r.tc3), note: `Giá trị HĐ ${num(SAMPLE.contractValue)} tỷ → ${r.kTier?.label ?? "—"}, K = ${r.kApplied != null ? r.kApplied.toLocaleString("vi-VN", { minimumFractionDigits: 2 }) : "—"} (lỗi ${cfg.criteria.filter((c) => c.resetK).map((c) => c.code).join(", ")} thì K = 1,00).`, strong: true });
  }

  return <Guide title={title} rows={rows} eyebrow="Bảng nhập mẫu · Cấp 1 – BCH tự đánh giá" warn="Số liệu giả định để tham khảo cách nhập và cách ghi diễn giải — không phải số liệu của cụm. Điểm do hệ thống tự tính theo mẫu KPI đang áp dụng." />;
}
