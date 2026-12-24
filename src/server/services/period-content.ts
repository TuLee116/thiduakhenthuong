/**
 * Sửa nội dung đánh giá (Bước 2) của đợt: đang cấu hình → sửa tự do; đã mở / đóng nộp → chỉ khi TẠM DỪNG.
 * Khi tạm dừng: đổi mẫu / kế hoạch năm áp dụng ngay cho các phiếu CHƯA CHỐT (giữ số liệu đã nhập);
 * phiếu đã chốt giữ nguyên. Chưa có phiếu loại đó → tạo phiếu như lúc mở đợt.
 */
import { EvalStatus, PeriodStatus, type Period, type Prisma } from "@prisma/client";
import type { Tx } from "@/lib/db";
import { invalid } from "@/lib/errors";
import { siteKpiConfigSchema } from "@/server/kpi/site-kpi";
import { bchConfigSchema } from "@/server/kpi/bch-kpi";
import { blockKpiConfigSchema } from "@/server/kpi/block-kpi";
import { essayConfigSchema } from "@/server/kpi/essay";

const OPEN_SHEETS = { status: { not: EvalStatus.FINALIZED } };

/** "draft" = đang cấu hình · "paused" = đã mở nhưng đang tạm dừng (sửa được, áp dụng cho phiếu chưa chốt) */
export function contentMode(p: Pick<Period, "status" | "paused">, what: string): "draft" | "paused" {
  if (p.status === PeriodStatus.DRAFT) return "draft";
  if ((p.status === PeriodStatus.OPEN || p.status === PeriodStatus.CLOSED) && p.paused) return "paused";
  throw invalid(`Đợt đã mở: muốn đổi ${what}, bấm ⏸ Tạm dừng đợt trước`);
}

const withTpl = (snap: Prisma.JsonValue, tpl: { code: string; name: string }, extra: Record<string, unknown> = {}) =>
  ({ ...((snap ?? {}) as object), ...extra, template: { ...(((snap as Record<string, unknown>)?.template ?? {}) as object), code: tpl.code, name: tpl.name } }) as Prisma.InputJsonValue;

/** KPI cụm: đổi mẫu cho phiếu chưa chốt; chưa có phiếu → tạo theo đại diện cụm */
export async function applySiteTemplate(tx: Tx, p: Period, templateId: string | null) {
  const count = await tx.siteKpiSheet.count({ where: { periodId: p.id } });
  if (!templateId) { if (count) throw invalid("Đợt đã có phiếu KPI cụm — không bỏ được, chỉ đổi sang mẫu khác"); return; }
  if (!count) { const { createSiteKpiSheets } = await import("./site-kpi"); await createSiteKpiSheets(tx, { ...p, siteKpiTemplateId: templateId }); return; }
  const tpl = await tx.siteKpiTemplate.findUniqueOrThrow({ where: { id: templateId } });
  const config = siteKpiConfigSchema.parse(tpl.config) as unknown as Prisma.InputJsonValue;
  for (const s of await tx.siteKpiSheet.findMany({ where: { periodId: p.id, ...OPEN_SHEETS }, select: { id: true, snapshot: true } }))
    await tx.siteKpiSheet.update({ where: { id: s.id }, data: { config, snapshot: withTpl(s.snapshot, tpl), version: { increment: 1 } } });
}

/** KPI cá nhân theo chức danh: phiếu chưa chốt lấy bộ KPI chức danh của mẫu mới (phiếu tạo sau dùng mẫu mới) */
export async function applyBchTemplate(tx: Tx, p: Period, templateId: string | null) {
  const count = await tx.bchKpiSheet.count({ where: { periodId: p.id } });
  if (!templateId) { if (count) throw invalid("Đợt đã có phiếu KPI cá nhân — không bỏ được, chỉ đổi sang mẫu khác"); return; }
  if (!count) return;
  const tpl = await tx.bchKpiTemplate.findUniqueOrThrow({ where: { id: templateId } });
  const cfg = bchConfigSchema.parse(tpl.config);
  const sheets = await tx.bchKpiSheet.findMany({ where: { periodId: p.id, ...OPEN_SHEETS }, select: { id: true, titleNo: true, snapshot: true } });
  const missing = [...new Set(sheets.filter((s) => !cfg.titles.some((t) => t.no === s.titleNo)).map((s) => s.titleNo))];
  if (missing.length) throw invalid(`Mẫu mới thiếu chức danh số ${missing.join(", ")} đang có phiếu — chọn mẫu đủ chức danh`);
  for (const s of sheets) {
    const t = cfg.titles.find((x) => x.no === s.titleNo)!;
    const config = { grading: cfg.grading, fallback: cfg.fallback, dkkcCap: cfg.dkkcCap, dkkc: cfg.dkkc, ...(cfg.formula ? { formula: cfg.formula } : {}), title: t } as unknown as Prisma.InputJsonValue;
    await tx.bchKpiSheet.update({ where: { id: s.id }, data: { config, snapshot: withTpl(s.snapshot, tpl, { title: { no: t.no, name: t.name, section: t.section, grade: t.grade } }), version: { increment: 1 } } });
  }
}

/** KPI Khối: đổi mẫu + kế hoạch năm cho phiếu chưa chốt (khớp theo mã Khối); chưa có phiếu → tạo */
export async function applyBlockTemplate(tx: Tx, p: Period, templateId: string | null, plans: Record<string, number>) {
  const count = await tx.blockKpiSheet.count({ where: { periodId: p.id } });
  if (!templateId) { if (count) throw invalid("Đợt đã có phiếu KPI Khối — không bỏ được, chỉ đổi sang mẫu khác"); return; }
  const { createBlockKpiSheets } = await import("./block-kpi");
  if (!count) { await createBlockKpiSheets(tx, { ...p, blockKpiTemplateId: templateId, blockKpiPlans: plans }); return; }
  const tpl = await tx.blockKpiTemplate.findUniqueOrThrow({ where: { id: templateId } });
  const cfg = blockKpiConfigSchema.parse(tpl.config);
  const sheets = await tx.blockKpiSheet.findMany({ where: { periodId: p.id, ...OPEN_SHEETS }, select: { id: true, snapshot: true } });
  const unitOf = (code: string) => cfg.units.find((u) => u.blockCode === code) ?? cfg.units.find((u) => code.endsWith(`-${u.blockCode}`));
  const lost = sheets.filter((s) => !unitOf(String((s.snapshot as { code?: string })?.code ?? ""))).map((s) => (s.snapshot as { name?: string })?.name ?? s.id);
  if (lost.length) throw invalid(`Mẫu mới không có Khối đang có phiếu: ${lost.join("; ")} — chọn mẫu đủ Khối`);
  for (const s of sheets) {
    const u = unitOf(String((s.snapshot as { code?: string }).code))!;
    const plan = u.plan && plans[u.blockCode] > 0 ? plans[u.blockCode] : null;
    await tx.blockKpiSheet.update({ where: { id: s.id }, data: {
      config: { params: cfg.params, labels: cfg.labels, parts: cfg.parts, unit: u } as unknown as Prisma.InputJsonValue,
      plan, snapshot: withTpl(s.snapshot, tpl, { key: u.key }), version: { increment: 1 },
    } });
  }
  // Khối mới có đại diện / mới khớp mã sau khi mở đợt → tạo phiếu còn thiếu
  await createBlockKpiSheets(tx, { ...p, blockKpiTemplateId: templateId, blockKpiPlans: plans });
}

/** Phiếu tự luận: phiếu chưa chốt lấy nội dung mẫu mới */
export async function applyEssayTemplate(tx: Tx, p: Period, kind: "USER" | "BLOCK", templateId: string | null) {
  const count = await tx.essaySheet.count({ where: { periodId: p.id, subjectType: kind } });
  if (!templateId) { if (count) throw invalid(`Đợt đã có phiếu tự luận ${kind === "USER" ? "cá nhân" : "tập thể"} — không bỏ được, chỉ đổi sang mẫu khác`); return; }
  if (!count) return;
  const tpl = await tx.essayTemplate.findUniqueOrThrow({ where: { id: templateId } });
  const config = essayConfigSchema.parse(tpl.config) as unknown as Prisma.InputJsonValue;
  for (const s of await tx.essaySheet.findMany({ where: { periodId: p.id, subjectType: kind, ...OPEN_SHEETS }, select: { id: true, snapshot: true } }))
    await tx.essaySheet.update({ where: { id: s.id }, data: { config, snapshot: withTpl(s.snapshot, tpl), version: { increment: 1 } } });
}
