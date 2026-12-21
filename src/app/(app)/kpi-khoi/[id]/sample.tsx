"use client";
import { useMemo } from "react";
import { SampleGuide, fmtN, fmtP, fmtPts, type SampleRow } from "@/components/sample-guide";
import { computeBlock, voteRatio, type BlockCriterion, type BlockKpiConfig, type BlockKpiInput, type BlockUnit } from "@/server/kpi/block-kpi";

/**
 * Bảng nhập mẫu phiếu KPI Khối / Ban (Cấp 1 – Khối tự đánh giá): số liệu GIẢ ĐỊNH sinh theo cách tính từng tiêu chí,
 * điểm tính bằng chính computeBlock nên luôn khớp mẫu KPI đang áp dụng.
 */
const PLAN = 100;
const VOTES = { xs: 30, tot: 10, total: 45 };

function sampleOf(c: BlockCriterion, plan: number): { v: number; note: string } {
  const N = c.norm ?? 0;
  const unit = c.unit.toLowerCase();
  switch (c.method) {
    case "D2": return { v: 0, note: "Không phát sinh — nhập 0." };
    case "BT": return N >= 1 ? { v: 1, note: `01 ${unit}: ghi rõ sự việc, ngày, văn bản (vd: CV nhắc nhở số 18 ngày 10/07); đã khắc phục ngày 15/07.` } : { v: 0, note: "Không phát sinh — nhập 0." };
    case "TT": case "KT1": case "TMIN": case "CN1": {
      const t = c.pct ? Math.min(N || 1, 0.95) : N;
      return c.pct ? { v: t, note: `Đạt ${fmtP(t)} = ${Math.round(t * 20)} / 20 (tử số / mẫu số theo sổ theo dõi, ghi số chứng từ).` } : { v: t, note: `${fmtN(t)} ${unit} theo báo cáo (ghi số, ngày).` };
    }
    case "TN": return { v: N, note: `${c.pct ? fmtP(N) : fmtN(N)} — không vượt định mức (ghi căn cứ: báo cáo số …, ngày …).` };
    case "KH": return { v: Math.round(plan * 0.92 * 100) / 100, note: `Thực hiện ${fmtN(plan * 0.92)} / kế hoạch ${fmtN(plan)} = 92%; chưa đạt do … (ghi nguyên nhân).` };
    case "KHT": return { v: 0.9, note: "Tự tính = 9 dự án đúng hạn ÷ 10 dự án có mốc (nhập ở 2 dòng a, b)." };
    case "BC": return { v: 0, note: "" };
  }
  return { v: 0, note: "Ghi rõ số liệu, thời gian, văn bản làm căn cứ." };
}

export function BlockSample({ cfg, unit, plan }: { cfg: BlockKpiConfig; unit: BlockUnit; plan: number | null }) {
  const rows = useMemo(() => {
    const P = plan ?? PLAN;
    const inp: BlockKpiInput = { values: {}, notes: {}, dkkc: {}, gang: 0, kht: { a: 10, b: 9 }, votes: VOTES };
    const notes: Record<string, string> = {};
    for (const c of unit.criteria) {
      const s = sampleOf(c, P);
      inp.values[c.code] = c.method === "BC" ? voteRatio(VOTES, cfg.params) : s.v;
      notes[c.code] = c.method === "BC" ? `Lấy từ cuộc bình chọn (bấm “Lấy số phiếu từ bình chọn”): Xuất sắc ${VOTES.xs} · Tốt ${VOTES.tot} · ${VOTES.total} cán bộ đã bình chọn${(cfg.params.version ?? 3) >= 8 ? ` → ${VOTES.xs} + ${fmtN(cfg.params.bcTot ?? 0.8)} × ${VOTES.tot} = ${fmtN(voteRatio(VOTES, cfg.params) as number)} điểm phiếu; điểm theo thứ hạng giữa các Khối (mẫu: hạng 1)` : ""}.` : s.note;
      inp.notes[c.code] = notes[c.code];
    }
    for (const d of unit.dkkc) inp.dkkc[d.code] = 0;
    const r = computeBlock(cfg, unit, inp, P);
    const out: SampleRow[] = [];
    for (const p of cfg.parts) {
      const cs = unit.criteria.filter((c) => c.part === p.no);
      if (!cs.length) continue;
      out.push({ code: "", name: p.name, value: "", score: fmtN(r.parts[p.no]), note: `Trọng số ${fmtN(p.weight)}%`, strong: true });
      for (const c of cs) {
        const v = inp.values[c.code];
        const v8 = (cfg.params.version ?? 3) >= 8;
        const val = typeof v === "number" ? (c.method === "BC" && v8 ? `${fmtN(v)} điểm phiếu` : c.pct || c.method === "BC" || c.method === "KHT" ? fmtP(v) : `${fmtN(v)} ${c.unit.toLowerCase()}`) : String(v ?? "—");
        out.push({ code: c.code, name: c.name, who: c.method === "KHT" || c.method === "BC" ? "Tự tính" : "Cấp 1", value: c.method === "KH" ? `${val} / KH ${fmtN(P)}` : val, score: fmtPts(r.items[c.code]), note: notes[c.code] });
        if (c.kht) {
          out.push({ code: `${c.code}a`, name: c.kht.a.name, who: "Cấp 1", value: `10 ${c.kht.a.unit.toLowerCase()}`, note: "Số dự án có mốc trong năm." });
          out.push({ code: `${c.code}b`, name: c.kht.b.name, who: "Cấp 1", value: `9 ${c.kht.b.unit.toLowerCase()}`, note: "Số dự án đúng hạn (ghi tên dự án trễ hạn, nguyên nhân)." });
        }
        if (c.gang) out.push({ code: `${c.code}a`, name: c.gang.name, who: "Cấp 1", value: `0 ${c.gang.unit.toLowerCase()}`, note: "Không có mốc đường găng bị trễ — nhập 0." });
      }
    }
    for (const d of unit.dkkc) out.push({ code: d.code, name: d.text, who: "Cấp 1", value: "0 vụ", note: "Không có kết luận vi phạm bằng văn bản — nhập 0." });
    out.push({ code: "", name: "TỔNG ĐIỂM (thang 100)", value: "", score: fmtN(r.total, 1), note: `Kết quả: ${r.result}`, strong: true });
    return out;
  }, [cfg, unit, plan]);
  return <SampleGuide title={`Phiếu KPI ${unit.name}`} rows={rows} eyebrow="Bảng nhập mẫu · Cấp 1 – Khối / Ban tự đánh giá" />;
}
