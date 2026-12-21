"use client";
import { useMemo } from "react";
import { SampleGuide, fmtN, type SampleRow } from "@/components/sample-guide";
import type { EssayConfig } from "@/server/kpi/essay";

/** Bảng mẫu phiếu tự luận (Cấp 1): cách viết câu trả lời + điểm mẫu (≈ 85% điểm tối đa, bước 0,5) — nội dung GIẢ ĐỊNH */
const ANSWER = "Nêu kết quả cụ thể, có số liệu và thời gian — vd: hoàn thành 12/12 báo cáo tháng đúng hạn; rút ngắn thời gian duyệt hồ sơ từ 5 xuống 3 ngày (từ tháng 6). Tồn tại: … (nêu 1–2 ý, nguyên nhân). Hướng khắc phục: … (việc làm, thời hạn).";

export function EssaySample({ sec, no }: { sec: EssayConfig["sections"][number]; no: number }) {
  const rows = useMemo(() => {
    let total = 0, max = 0;
    const out: SampleRow[] = sec.questions.map((q) => {
      const sc = q.type === "TEXT" ? null : Math.round((q.max ?? 0) * 0.85 * 2) / 2;
      if (sc !== null) { total += sc; max += q.max ?? 0; }
      return {
        code: q.id, name: q.text, who: "Cấp 1" as const,
        value: sc === null ? "Tự luận" : `${fmtN(sc)} / ${fmtN(q.max)}`,
        score: sc === null ? undefined : fmtN(sc),
        note: q.type === "SCORE" ? `Chấm ${fmtN(sc)} / ${fmtN(q.max)} điểm (bước 0,5) — căn cứ kết quả thực tế; điểm thấp ghi lý do ở ô ghi chú.` : q.type === "TEXT_SCORE" ? `${ANSWER} → chấm ${fmtN(sc)} / ${fmtN(q.max)}.` : "Viết ngắn gọn, đúng câu hỏi, cụ thể — vd: Đề nghị bổ sung 01 kỹ sư QS cho cụm từ Quý I/2027 để kịp quyết toán 4 HĐ; tổ chức tập huấn hồ sơ thanh toán cho BCH mới.",
      };
    });
    if (max > 0) out.push({ code: "", name: `CỘNG MỤC ${no}`, value: `${fmtN(total)} / ${fmtN(max)}`, score: fmtN(total), note: `${fmtN((total / max) * 100, 1)}% điểm tối đa của mục.`, strong: true });
    return out;
  }, [sec, no]);
  return <SampleGuide title={`${no}. ${sec.title}`} rows={rows} eyebrow="Bảng nhập mẫu · Cấp 1 – Đại diện đánh giá" warn="Nội dung giả định để tham khảo cách viết và cách chấm — không phải câu trả lời thật." />;
}
