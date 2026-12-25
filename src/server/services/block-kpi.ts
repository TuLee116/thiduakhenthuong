import { BLOCK_KPI_ENABLED } from "@/config/features";
/**
 * KPI tập thể Khối / Phòng / Ban văn phòng — cấu hình theo đợt (mẫu + kế hoạch năm) và tạo phiếu khi mở đợt.
 * Mỗi Khối có trong mẫu (khớp theo MÃ Khối ở Tổ chức) và có đại diện → 1 phiếu: Khối tự đánh giá → BKS → Ban lãnh đạo.
 */
import { randomUUID } from "crypto";
import { PeriodStatus, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { isSimPeriod } from "@/lib/demo";
import { BY_ROLE } from "@/lib/levels";
import { blockKpiConfigSchema, type BlockKpiConfig } from "@/server/kpi/block-kpi";
import type { Issue } from "@/server/services/periods";
import { applyBlockTemplate, contentMode } from "@/server/services/period-content";

export const blockKpiSetupSchema = z.object({
  templateId: z.string().nullable(),
  /** Kế hoạch năm theo mã Khối (tỷ đồng) */
  plans: z.record(z.string(), z.number().positive().max(1e9).nullable()).default({}),
});
export type BlockKpiSetup = z.infer<typeof blockKpiSetupSchema>;

export async function listBlockKpiTemplates() {
  const rows = await prisma.blockKpiTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true, config: true } });
  return rows.map((t) => {
    const cfg = blockKpiConfigSchema.parse(t.config);
    return { id: t.id, code: t.code, name: t.name, plans: cfg.units.filter((u) => u.plan).map((u) => ({ blockCode: u.blockCode, name: u.name, label: u.plan!.label, example: u.plan!.example })) };
  });
}

/** Chọn mẫu KPI Khối + kế hoạch năm cho đợt đang cấu hình */
export async function saveBlockKpiSetup(admin: Actor, periodId: string, input: BlockKpiSetup) {
  assertAdmin(admin);
  const data = blockKpiSetupSchema.parse(input);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  const mode = contentMode(p, "mẫu KPI Khối / kế hoạch năm");
  if (data.templateId && !(await prisma.blockKpiTemplate.findUnique({ where: { id: data.templateId } }))) throw invalid("Mẫu KPI Khối không tồn tại");
  const plans = Object.fromEntries(Object.entries(data.plans).filter(([, v]) => v !== null)) as Record<string, number>;
  await prisma.$transaction(async (tx) => {
    if (mode === "paused") await applyBlockTemplate(tx, p, data.templateId, plans);
    await tx.period.update({ where: { id: periodId }, data: { blockKpiTemplateId: data.templateId, blockKpiPlans: plans, version: { increment: 1 } } });
    await audit({ actorId: admin.id, action: "period.block_kpi_saved", entityType: "Period", entityId: periodId, before: { templateId: p.blockKpiTemplateId, plans: p.blockKpiPlans }, after: { templateId: data.templateId, plans, paused: mode === "paused" } }, tx);
  }, { timeout: 120_000 });
}

/** Khối trong mẫu ↔ Khối ở Tổ chức (theo mã) + đại diện (Cấp 1) */
async function matchUnits(db: Pick<Tx, "block" | "unitRep">, cfg: BlockKpiConfig, p: { isDemo?: boolean; code?: string }) {
  const demo = isSimPeriod({ isDemo: !!p.isDemo, code: p.code ?? "" });
  const blocks = await db.block.findMany({ where: { active: true, isDemo: demo } });
  const reps = await db.unitRep.findMany({ where: { unit: "BLOCK", unitId: { in: blocks.map((b) => b.id) } }, orderBy: { id: "asc" } });
  // Mô phỏng: mã Khối có tiền tố → so phần đuôi
  const find = (code: string) => blocks.find((b) => b.code === code) ?? (demo ? blocks.find((b) => b.code.endsWith(`-${code}`)) : undefined);
  return cfg.units.map((u) => {
    const b = find(u.blockCode);
    return { unit: u, block: b ?? null, rep: b ? reps.find((r) => r.unitId === b.id)?.userId ?? null : null };
  });
}

export async function validateBlockKpi(p: { blockKpiTemplateId: string | null; blockKpiPlans: Prisma.JsonValue; isDemo?: boolean; code?: string }): Promise<Issue[]> {
  if (!p.blockKpiTemplateId) return [];
  const tpl = await prisma.blockKpiTemplate.findUnique({ where: { id: p.blockKpiTemplateId } });
  if (!tpl) return [{ severity: "error", message: "Mẫu KPI Khối không tồn tại" }];
  const parsed = blockKpiConfigSchema.safeParse(tpl.config);
  if (!parsed.success) return [{ severity: "error", message: `Mẫu KPI Khối "${tpl.name}" chưa hợp lệ: ${parsed.error.issues[0]?.message}` }];
  const issues: Issue[] = [];
  const m = await matchUnits(prisma, parsed.data, p);
  const ok = m.filter((x) => x.block && x.rep);
  if (!ok.length) issues.push({ severity: "error", message: "KPI Khối: chưa Khối nào khớp mã & có đại diện — kiểm tra mã Khối / chọn đại diện ở Tổ chức" });
  const noBlock = m.filter((x) => !x.block).map((x) => `${x.unit.name} (mã ${x.unit.blockCode})`);
  if (noBlock.length) issues.push({ severity: "warning", message: `KPI Khối: ${noBlock.length} Khối trong mẫu chưa có ở Tổ chức (khớp theo mã) nên chưa có phiếu`, ref: noBlock.join("; ") });
  const noRep = m.filter((x) => x.block && !x.rep).map((x) => x.block!.name);
  if (noRep.length) issues.push({ severity: "warning", message: `KPI Khối: ${noRep.length} Khối chưa có đại diện (Cấp 1) nên chưa có phiếu`, ref: noRep.join("; ") });
  const plans = (p.blockKpiPlans ?? {}) as Record<string, number>;
  const noPlan = m.filter((x) => x.block && x.rep && x.unit.plan && !(plans[x.unit.blockCode] > 0)).map((x) => `${x.unit.name}: ${x.unit.plan!.label}`);
  if (noPlan.length) issues.push({ severity: "warning", message: "KPI Khối: chưa nhập kế hoạch năm — Tiêu chí 1 theo kế hoạch sẽ 0 điểm", ref: noPlan.join("; ") });
  return issues;
}

/** Tạo phiếu KPI cho từng Khối khi mở đợt (trong giao dịch mở đợt); chụp bộ tiêu chí + kế hoạch năm */
/**
 * Đợt đang chạy (mở / đóng nộp) có KPI Khối: tự tạo phiếu cho Khối mới có đại diện / mới khớp mã sau khi mở đợt.
 * Gọi sau khi lưu đại diện Khối, sửa Khối, tiếp tục đợt — phiếu đã có giữ nguyên.
 */
export async function fillBlockKpiSheets(actorId: string) {
  if (!BLOCK_KPI_ENABLED) return 0; // năm 2026 tạm ẩn KPI Khối
  const ps = await prisma.period.findMany({ where: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, blockKpiTemplateId: { not: null } } });
  let n = 0;
  for (const p of ps) {
    const c = await prisma.$transaction((tx) => createBlockKpiSheets(tx, p));
    if (c) { n += c; await audit({ actorId, action: "period.block_kpi_filled", entityType: "Period", entityId: p.id, after: { created: c } }); }
  }
  return n;
}

/** Tạo phiếu KPI Khối cho các Khối khớp mã & có đại diện — bỏ qua Khối đã có phiếu (lưu lại nội dung đợt = bổ sung Khối còn thiếu) */
export async function createBlockKpiSheets(tx: Tx, p: { id: string; blockKpiTemplateId: string | null; blockKpiPlans: Prisma.JsonValue; isDemo?: boolean; code?: string }) {
  if (!p.blockKpiTemplateId) return 0;
  const have = new Set((await tx.blockKpiSheet.findMany({ where: { periodId: p.id }, select: { blockId: true } })).map((x) => x.blockId));
  const tpl = await tx.blockKpiTemplate.findUniqueOrThrow({ where: { id: p.blockKpiTemplateId } });
  const cfg = blockKpiConfigSchema.parse(tpl.config);
  const plans = (p.blockKpiPlans ?? {}) as Record<string, number>;
  const rows: Prisma.BlockKpiSheetCreateManyInput[] = (await matchUnits(tx, cfg, p)).filter((x) => x.block && x.rep && !have.has(x.block.id)).map((x) => ({
    id: randomUUID(), periodId: p.id, blockId: x.block!.id, preparerId: x.rep!, checkerId: BY_ROLE, finalizerId: BY_ROLE,
    config: { params: cfg.params, labels: cfg.labels, parts: cfg.parts, unit: x.unit } as Prisma.InputJsonValue,
    plan: x.unit.plan && plans[x.unit.blockCode] > 0 ? plans[x.unit.blockCode] : null,
    snapshot: { code: x.block!.code, name: x.block!.name, key: x.unit.key, template: { code: tpl.code, name: tpl.name } },
  }));
  if (rows.length) await tx.blockKpiSheet.createMany({ data: rows });
  return rows.length;
}
