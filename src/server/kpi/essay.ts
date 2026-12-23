/**
 * PHIẾU TỰ LUẬN (mẫu do quản trị tạo): các mục câu hỏi — trả lời tự luận và/hoặc đánh giá theo điểm.
 *  - TEXT: chỉ trả lời tự luận (bắt buộc) · SCORE: chỉ đánh giá theo điểm 0..max · TEXT_SCORE: tự luận + điểm.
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
}).refine((q) => q.type === "TEXT" || (q.max ?? 0) > 0, { message: "Câu có đánh giá theo điểm cần điểm tối đa > 0" });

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
  return { total, max, percent, classification: classifyEssay(cfg, percent), missing };
}

/** Xếp loại theo % điểm (dùng cả cho điểm chung kiêm nhiệm) */
export function classifyEssay(cfg: EssayConfig, percent: number | null) {
  return percent === null ? null : [...cfg.grading].sort((a, b) => b.min - a.min).find((g) => percent >= g.min)?.label ?? (cfg.fallback || null);
}

/** Câu được cấp 2 điều chỉnh so với cấp 1 */
export function essayChanged(cfg: EssayConfig, a: EssayInput | null, b: EssayInput | null) {
  if (!a || !b) return [];
  return cfg.sections.flatMap((s) => s.questions).filter((q) => (a.answers[q.id]?.score ?? null) !== (b.answers[q.id]?.score ?? null) || (a.answers[q.id]?.text ?? "") !== (b.answers[q.id]?.text ?? "")).map((q) => q.id);
}

/** Gộp phiếu tự luận Cấp 1 của các người chấm kiêm nhiệm (điểm: bình quân theo trọng số · chữ: ghép theo người chấm) */
export function mergeEssayInputs(cfg: EssayConfig, parts: { name: string; weight: number; input: EssayInput | null }[]) {
  const answers: EssayInput["answers"] = {}, by: Record<string, string> = {};
  const join = (items: { name: string; text?: string }[], max: number) => {
    const ok = items.filter((x) => x.text?.trim());
    if (!ok.length) return undefined;
    const uniq = [...new Set(ok.map((x) => x.text!.trim()))];
    const s = uniq.length === 1 ? uniq[0] : ok.map((x) => `${x.name}: ${x.text!.trim()}`).join("\n");
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  };
  for (const q of cfg.sections.flatMap((s) => s.questions)) {
    const xs = parts.map((p) => ({ name: p.name, w: p.weight, a: p.input?.answers[q.id] }));
    const sc = xs.filter((x) => typeof x.a?.score === "number");
    const sw = sc.reduce((s, x) => s + x.w, 0);
    const score = sc.length ? Math.round((sc.reduce((s, x) => s + x.w * (x.a!.score as number), 0) / (sw || 1)) * 100) / 100 : null;
    const text = join(xs.map((x) => ({ name: x.name, text: x.a?.text })), 5000);
    answers[q.id] = { ...(text !== undefined ? { text } : {}), score };
    by[q.id] = xs.map((x) => `${x.name} (${x.w}%): ${typeof x.a?.score === "number" ? x.a.score : "—"}`).join("\n");
  }
  const note = join(parts.map((p) => ({ name: p.name, text: p.input?.note })), 2000);
  return { input: { answers, ...(note ? { note } : {}) } as EssayInput, by };
}

/** Điểm theo từng phần (mục) của phiếu: điểm đạt (null khi phần chưa chấm câu nào) và điểm tối đa */
export function essaySections(cfg: EssayConfig, inp: EssayInput | null) {
  return cfg.sections.map((s) => {
    const qs = s.questions.filter((q) => q.type !== "TEXT");
    const got = qs.map((q) => inp?.answers[q.id]?.score).filter((v): v is number => typeof v === "number");
    return { title: s.title, score: got.length ? Math.round(got.reduce((a, b) => a + b, 0) * 100) / 100 : null, max: qs.reduce((a, q) => a + (q.max ?? 0), 0) };
  });
}
