"use client";
import { useMemo } from "react";
import { SampleGuide, fmtN, fmtP, fmtPts, type SampleRow } from "@/components/sample-guide";
import { computeBch, type BchConfig, type BchCriterion, type BchInput, type BchTitle } from "@/server/kpi/bch-kpi";

/**
 * Bảng nhập mẫu phiếu cá nhân BCH (Cấp 1): số liệu GIẢ ĐỊNH sinh theo cách tính từng tiêu chí của chức danh,
 * điểm tính bằng chính computeBch nên luôn khớp mẫu KPI đang áp dụng.
 */
const PROJECTS = 2;
/** Ví dụ diễn giải cho tiêu chí đếm lỗi (luân phiên để bảng mẫu không lặp) — ghi sự việc, ngày, văn bản, khắc phục */
const EX = [
  "CĐT nhắc nhở bằng CV số 45 ngày 15/06 (ghi rõ nội dung); đã khắc phục ngày 20/06.",
  "BKS lập biên bản số 12/BB-BKS ngày 08/08 (ghi rõ sai sót); đã bổ sung hồ sơ ngày 12/08.",
  "Ban Lãnh đạo yêu cầu tại họp giao ban 03/09 chưa hoàn thành đúng hạn (trễ 3 ngày); nguyên nhân: …",
  "Email phản hồi của Khối KT-KH ngày 21/10 về hồ sơ thiếu chữ ký; đã hoàn thiện ngày 23/10.",
];
const isPct = (c: BchCriterion) => c.unit === "%";
const normOf = (c: BchCriterion, projects: number | null) => (c.normPerProject !== undefined ? (projects ? c.normPerProject * projects : null) : typeof c.norm === "number" ? c.norm : null);
const u = (c: BchCriterion) => (c.unit ?? "").toLowerCase();

function sampleOf(c: BchCriterion, projects: number | null, b5: boolean): { v: number | string; plan?: number; note: string } {
  const E = normOf(c, projects);
  switch (c.method) {
    case "DAT": case "PASS":
      return { v: "Đạt", note: "Đạt: có hồ sơ / biên bản làm căn cứ (ghi số, ngày — vd biên bản số 12/BB ngày 15/06)." };
    case "NT": case "ZERO":
      return { v: 0, note: "Không phát sinh — nhập 0, không cần diễn giải." };
    case "LOI": case "COUNT": {
      if (!E || E < 1) return { v: 0, note: "Không phát sinh — nhập 0." };
      return { v: 1, note: `01 ${u(c)}: ${EX[c.no % EX.length]}` };
    }
    case "TTP": case "RATIO": {
      const target = E ?? 1;
      const v = Math.min(target, 0.95);
      const den = 20, num = Math.round(v * den);
      return { v: num / den, note: v >= target ? `Đạt ${fmtP(num / den)} = ${num} / ${den} (tử số / mẫu số theo sổ theo dõi).` : `Đạt ${fmtP(num / den)} = ${num} / ${den}; chưa đạt ${fmtP(target)} do … (ghi nguyên nhân, văn bản).` };
    }
    case "KH":
      return { v: 92, plan: 100, note: `Thực hiện 92 / kế hoạch 100 ${u(c)} (nhập kế hoạch ở ô Kế hoạch); chưa đạt do … (ghi nguyên nhân).` };
    case "DTCP": case "TN": case "DOWN": {
      const target = E ?? 0;
      return { v: target, note: `${isPct(c) ? fmtP(target) : fmtN(target)} — bằng mục tiêu ${isPct(c) ? fmtP(target) : fmtN(target)}: số liệu theo báo cáo (ghi số, ngày báo cáo).` };
    }
  }
  void b5;
  return { v: 0, note: "Ghi rõ số liệu, thời gian, văn bản làm căn cứ." };
}

export function BchSample({ cfg, title }: { cfg: Pick<BchConfig, "grading" | "fallback" | "dkkcCap" | "formula">; title: BchTitle }) {
  const rows = useMemo(() => {
    const b5 = cfg.formula === "B5";
    const projects = title.projects ? PROJECTS : null;
    const inp: BchInput = { values: {}, notes: {}, subs: {}, plans: {}, projects };
    const notes: Record<string, string> = {};
    for (const c of title.criteria) {
      const k = String(c.no), s = sampleOf(c, projects, b5);
      inp.values[k] = s.v; inp.notes[k] = s.note; notes[k] = s.note;
      if (s.plan !== undefined) inp.plans![k] = s.plan;
      if (c.sub) inp.subs![k] = 0;
    }
    const r = computeBch(cfg, title, inp);
    const out: SampleRow[] = [];
    if (title.projects) out.push({ code: title.projects.code, name: title.projects.label, who: "Cấp 1", value: `${PROJECTS} dự án`, note: "Số dự án phụ trách trong kỳ — định mức các tiêu chí đếm lỗi = định mức 1 dự án × số dự án." });
    for (const g of title.groups) {
      out.push({ code: g.code, name: g.name, value: "", score: fmtPts(r.groups[g.code]), note: `Trọng số nhóm ${fmtN(title.criteria.filter((c) => c.group === g.code).reduce((a, c) => a + c.weight, 0))}%`, strong: true });
      for (const c of title.criteria.filter((x) => x.group === g.code)) {
        const k = String(c.no), v = inp.values[k];
        const val = typeof v === "number" ? (isPct(c) ? fmtP(v) : `${fmtN(v)} ${u(c)}`.trim()) : String(v);
        out.push({ code: k, name: c.name, who: "Cấp 1", value: c.method === "KH" ? `${val} / KH ${fmtN(inp.plans![k])}` : val, score: fmtPts(r.items[k]), note: notes[k] });
        if (c.sub) out.push({ code: c.sub.code, name: c.sub.name, who: "Cấp 1", value: "0", note: "Không có — nhập 0 (để trống hoặc > 0 thì tiêu chí trên = 0 điểm)." });
      }
    }
    out.push({ code: "", name: "ĐIỂM A (thang 100)", value: "", score: fmtN(r.a), note: cfg.grading.length ? `Xếp loại: ${r.classification}` : "Tổng điểm các nhóm, quy đổi thang 100.", strong: true });
    return out;
  }, [cfg, title]);
  return <SampleGuide title={`Phiếu cá nhân – ${title.name}`} rows={rows} eyebrow="Bảng nhập mẫu · Cấp 1 – Đại diện đánh giá" />;
}
