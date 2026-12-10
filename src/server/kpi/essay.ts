/**
 * PHIẾU TỰ LUẬN (mẫu do quản trị tạo): các mục câu hỏi — trả lời tự luận và/hoặc chấm điểm.
 *  - TEXT: chỉ trả lời tự luận (bắt buộc) · SCORE: chỉ chấm điểm 0..max · TEXT_SCORE: tự luận + điểm.
 *  - Tổng điểm = tổng điểm các câu có điểm; % = tổng / tổng điểm tối đa → xếp loại theo ngưỡng %.
 */
import { z } from "zod";

export const ESSAY_KIND = { INDIVIDUAL: "Cá nhân văn phòng", UNIT: "Tập thể phòng ban" } as const;
export type EssayKind = keyof typeof ESSAY_KIND;

const questionSchema = z.object({
  id: z.string().min(1).max(20),
  text: z.string().trim().min(1, "Nhập nội dung câu hỏi").max(1000),
  hint: z.string().trim().max(1000).optional(),
  type: z.enum(["TEXT", "SCORE", "TEXT_SCORE"]),
  max: z.number().positive().max(1000).optional(),
}).refine((q) => q.type === "TEXT" || (q.max ?? 0) > 0, { message: "Câu có chấm điểm cần điểm tối đa > 0" });

export const essayConfigSchema = z.object({
  sections: z.array(z.object({ title: z.string().trim().min(1, "Nhập tên mục").max(300), questions: z.array(questionSchema).min(1, "Mỗi mục cần ít nhất 1 câu") })).min(1, "Cần ít nhất 1 mục"),
  grading: z.array(z.object({ label: z.string().trim().min(1).max(60), min: z.number().min(0).max(100) })).max(10).default([]),
  fallback: z.string().trim().max(60).default(""),
}).superRefine((c, ctx) => {
  const ids = c.sections.flatMap((s) => s.questions.map((q) => q.id));
  const dup = ids.find((x, i) => ids.indexOf(x) !== i);
  if (dup) ctx.addIssue({ code: "custom", message: `Mã câu ${dup} bị lặp` });
});
export type EssayConfig = z.infer<typeof essayConfigSchema>;

export const essayInputSchema = z.object({
  answers: z.record(z.string(), z.object({ text: z.string().max(5000).optional(), score: z.number().min(0).max(1000).nullable().optional() })),
  note: z.string().max(2000).optional(),
});
export type EssayInput = z.infer<typeof essayInputSchema>;

export function computeEssay(cfg: EssayConfig, inp: EssayInput | null) {
  const qs = cfg.sections.flatMap((s) => s.questions);
  let total = 0, max = 0;
  const missing: string[] = [];
  for (const q of qs) {
    const a = inp?.answers[q.id];
    if (q.type !== "TEXT") {
      max += q.max ?? 0;
      const sc = a?.score;
      if (sc === null || sc === undefined) missing.push(q.id);
      else if (sc > (q.max ?? 0)) missing.push(`${q.id} (vượt tối đa ${q.max})`);
      else total += sc;
    }
    if (q.type !== "SCORE" && !a?.text?.trim()) missing.push(`${q.id} (tự luận)`);
  }
  const percent = max ? Math.round((total / max) * 10000) / 100 : null;
  const grade = percent === null ? null : [...cfg.grading].sort((a, b) => b.min - a.min).find((g) => percent >= g.min)?.label ?? (cfg.fallback || null);
  return { total, max, percent, classification: grade, missing };
}

/** Câu được cấp 2 điều chỉnh so với cấp 1 */
export function essayChanged(cfg: EssayConfig, a: EssayInput | null, b: EssayInput | null) {
  if (!a || !b) return [];
  return cfg.sections.flatMap((s) => s.questions).filter((q) => (a.answers[q.id]?.score ?? null) !== (b.answers[q.id]?.score ?? null) || (a.answers[q.id]?.text ?? "") !== (b.answers[q.id]?.text ?? "")).map((q) => q.id);
}
