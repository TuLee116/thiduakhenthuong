/**
 * ĐỢT XÉT — quy trình đại diện đơn vị, 3 cấp:
 *   Nội dung đợt: KPI cá nhân theo chức danh (mẫu B4) · KPI tập thể cụm công trình · phiếu tự luận văn phòng (cá nhân / tập thể).
 *   Cấp 1 = đại diện đơn vị đề xuất & chấm; Cấp 2 = Ban Kiểm soát; Cấp 3 = Ban Lãnh đạo (theo vai trò).
 *   Vòng đời: cấu hình → mở (tạo phiếu KPI cụm theo đại diện cụm) → đóng nộp → (tạm dừng / chốt thay) → công bố.
 */
import { EvalStatus, PeriodStatus, type Prisma } from "@prisma/client";
import { createBlockKpiSheets, fillBlockKpiSheets, validateBlockKpi } from "./block-kpi";
import { z } from "zod";
import { isSimPeriod, SIM_PREFIX } from "@/lib/demo";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, invalid, notFound } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { archiveDeleted } from "@/lib/archive";
import { levelHolders } from "@/lib/levels";
import { createSiteKpiSheets, validateSiteKpi } from "@/server/services/site-kpi";
import { validateBch } from "@/server/services/bch-kpi";

export type Issue = { severity: "error" | "warning"; message: string; ref?: string };

export const periodInputSchema = z.object({
  code: z.string().trim().min(2).max(30),
  name: z.string().trim().min(3).max(200),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  /** Hạn đại diện (cấp 1) gửi phiếu */
  submitDeadline: z.coerce.date(),
  isDemo: z.boolean().default(false),
});
export type PeriodInput = z.infer<typeof periodInputSchema>;

function checkDates(p: { startDate: Date; endDate: Date; submitDeadline: Date }) {
  if (p.endDate < p.startDate) throw invalid("Ngày kết thúc phải sau ngày bắt đầu");
  if (p.submitDeadline < p.startDate) throw invalid("Hạn nộp phải sau ngày bắt đầu");
}

export async function createPeriod(admin: Actor, input: PeriodInput, opts: { simulation?: boolean; defaults?: boolean } = {}) {
  assertAdmin(admin);
  const d = periodInputSchema.parse(input);
  checkDates(d);
  // Mã "MP-" dành riêng cho Mô phỏng đợt xét (được xóa hàng loạt) — không cho đặt tay
  if (!opts.simulation && d.code.toUpperCase().startsWith(SIM_PREFIX)) throw invalid(`Mã đợt không được bắt đầu bằng "${SIM_PREFIX}" (dành cho mô phỏng)`);
  if (await prisma.period.findUnique({ where: { code: d.code.toUpperCase() } })) throw invalid(`Mã đợt ${d.code.toUpperCase()} đã có`);
  // Tạo trên giao diện: tự chọn mẫu KPI mặc định (Cụm / Cá nhân / Khối) — đổi được ở bước cấu hình đợt
  const defs = opts.defaults && !opts.simulation ? await (await import("./kpi-defaults")).defaultTemplateIds() : {};
  const p = await prisma.period.create({ data: { ...d, ...defs, code: d.code.toUpperCase() } });
  await audit({ actorId: admin.id, action: "period.created", entityType: "Period", entityId: p.id, after: d });
  return p;
}

/** Sửa thông tin đợt. Đã mở: chỉ đổi tên, ngày kết thúc, hạn nộp (cần lý do). */
export async function updatePeriod(admin: Actor, id: string, version: number, input: PeriodInput, reason?: string) {
  assertAdmin(admin);
  const d = periodInputSchema.parse(input);
  checkDates(d);
  const p = await prisma.period.findUnique({ where: { id } });
  if (!p) throw notFound();
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố, không thể sửa");
  // Đợt mô phỏng giữ nguyên mã & cờ; đợt khác không được đổi sang mã "MP-"
  if (isSimPeriod(p) ? d.code.toUpperCase() !== p.code || !d.isDemo : d.code.toUpperCase().startsWith(SIM_PREFIX))
    throw invalid(`Mã "${SIM_PREFIX}…" và cờ minh họa của đợt mô phỏng không đổi được`);
  const data: Prisma.PeriodUpdateInput = p.status === PeriodStatus.DRAFT ? { ...d, code: d.code.toUpperCase() } : { name: d.name, endDate: d.endDate, submitDeadline: d.submitDeadline };
  if (p.status !== PeriodStatus.DRAFT && !reason) throw invalid("Đợt đang mở: cần nhập lý do khi sửa");
  const r = await prisma.period.updateMany({ where: { id, version }, data: { ...(data as object), version: { increment: 1 } } });
  if (r.count === 0) throw conflict();
  await audit({ actorId: admin.id, action: "period.updated", entityType: "Period", entityId: id, before: p, after: data as Prisma.InputJsonValue, reason });
}

/**
 * Xoá đợt. Đang cấu hình, chưa có phiếu: xoá ngay. Đã có phiếu (mọi trạng thái): XOÁ VĨNH VIỄN —
 * bắt buộc gõ lại mã đợt + lý do; lưu bản sao vào kho GitHub riêng (nếu cấu hình) và Nhật ký.
 */
export async function deletePeriod(admin: Actor, id: string, opts: { confirmCode?: string; reason?: string } = {}) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id }, include: { _count: { select: { siteKpiSheets: true, bchKpiSheets: true, essaySheets: true } }, voteCampaign: { select: { _count: { select: { ballots: true } } } } } });
  if (!p) throw notFound();
  const sheets = p._count.siteKpiSheets + p._count.bchKpiSheets + p._count.essaySheets + (p.voteCampaign?._count.ballots ?? 0);
  if (p.status === PeriodStatus.DRAFT && !sheets) {
    await prisma.period.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "period.deleted", entityType: "Period", entityId: id, before: { code: p.code, name: p.name, status: p.status } });
    return { siteKpiSheets: 0, bchKpiSheets: 0, essaySheets: 0, archive: null as string | null };
  }
  if ((opts.confirmCode ?? "").trim().toUpperCase() !== p.code.toUpperCase()) throw invalid(`Để xoá vĩnh viễn đợt đã có dữ liệu, gõ lại đúng mã đợt “${p.code}”.`);
  if (!opts.reason?.trim()) throw invalid("Cần nhập lý do xoá đợt");
  return purgePeriod(admin, id, opts.reason.trim());
}

/** Xoá sạch 1 đợt + bản sao (đã kiểm quyền/xác nhận ở nơi gọi) */
export async function purgePeriod(admin: Actor, id: string, reason: string) {
  const p = await prisma.period.findUniqueOrThrow({ where: { id } });
  const [kpi, bch, essay, blockKpi] = await Promise.all([
    prisma.siteKpiSheet.findMany({ where: { periodId: id }, include: { entries: true } }),
    prisma.bchKpiSheet.findMany({ where: { periodId: id }, include: { entries: true } }),
    prisma.essaySheet.findMany({ where: { periodId: id }, include: { entries: true } }),
    prisma.blockKpiSheet.findMany({ where: { periodId: id }, include: { entries: true } }),
  ]);
  const archive = await archiveDeleted("dot-xet", p.code, { period: p, siteKpi: kpi, bchKpi: bch, essay, blockKpi });
  const counts = await prisma.$transaction(async (tx) => {
    const c = {
      voteCampaigns: (await tx.voteCampaign.deleteMany({ where: { periodId: id } })).count,
      siteKpiSheets: (await tx.siteKpiSheet.deleteMany({ where: { periodId: id } })).count,
      bchKpiSheets: (await tx.bchKpiSheet.deleteMany({ where: { periodId: id } })).count,
      essaySheets: (await tx.essaySheet.deleteMany({ where: { periodId: id } })).count,
      blockKpiSheets: (await tx.blockKpiSheet.deleteMany({ where: { periodId: id } })).count,
    };
    await tx.period.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "period.deleted_permanently", entityType: "Period", entityId: id, before: { code: p.code, name: p.name, status: p.status }, after: { ...c, archive: archive ?? "chưa cấu hình kho GitHub" }, reason }, tx);
    return c;
  }, { timeout: 180_000 });
  return { ...counts, archive };
}

/** Kiểm tra trước khi mở đợt */
export async function validatePeriod(periodId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  const issues: Issue[] = [];
  const sim = isSimPeriod(p);
  if (!p.bchKpiTemplateId && !p.siteKpiTemplateId && !p.essayIndividualTemplateId && !p.essayUnitTemplateId && !p.blockKpiTemplateId)
    issues.push({ severity: "error", message: "Đợt chưa có nội dung đánh giá: chọn KPI cá nhân theo chức danh / KPI cụm / KPI Khối / phiếu tự luận văn phòng" });
  if (p.submitDeadline > p.endDate) issues.push({ severity: "warning", message: "Hạn nộp sau ngày kết thúc đợt" });
  // Cấp 2 / Cấp 3 theo vai trò
  const h = await levelHolders(sim);
  if (!h.level2.length) issues.push({ severity: "error", message: "Chưa có ai giữ vai trò Cấp 2 – Ban Kiểm soát (Tài khoản → Vai trò)" });
  if (!h.level3.length) issues.push({ severity: "error", message: "Chưa có ai giữ vai trò Cấp 3 – Ban Lãnh đạo (Tài khoản → Vai trò, hoặc HĐQT → Ban Lãnh đạo)" });
  issues.push(...(await validateSiteKpi(p)));
  issues.push(...(await validateBch(p)));
  issues.push(...(await validateBlockKpi(p)));
  // Đơn vị chưa có đại diện (Cấp 1) → không ai đề xuất được
  if (p.essayIndividualTemplateId || p.essayUnitTemplateId) {
    const blocks = await prisma.block.findMany({ where: { active: true, isDemo: sim } });
    const reps = new Set((await prisma.unitRep.findMany({ where: { unit: "BLOCK", unitId: { in: blocks.map((b) => b.id) } } })).map((r) => r.unitId));
    const noRep = blocks.filter((b) => !reps.has(b.id)).map((b) => b.name);
    if (noRep.length) issues.push({ severity: "warning", message: `Phiếu tự luận văn phòng: ${noRep.length} Khối/Ban chưa có đại diện (Cấp 1)`, ref: noRep.join("; ") });
  }
  if (p.bchKpiTemplateId && !p.siteKpiTemplateId) { // KPI cụm đã cảnh báo cụm thiếu đại diện thì không lặp lại
    const sites = await prisma.site.findMany({ where: { active: true, isDemo: sim } });
    const reps = new Set((await prisma.unitRep.findMany({ where: { unit: "SITE", unitId: { in: sites.map((x) => x.id) } } })).map((r) => r.unitId));
    const noRep = sites.filter((x) => !reps.has(x.id)).map((x) => `${x.code} – ${x.name}`);
    if (noRep.length) issues.push({ severity: "warning", message: `KPI cá nhân theo chức danh: ${noRep.length} cụm chưa có đại diện (Cấp 1)`, ref: noRep.join("; ") });
  }
  return { issues, ok: !issues.some((i) => i.severity === "error") };
}

/** Mở đợt: tạo phiếu KPI cụm (tự phân công theo đại diện cụm). Phiếu cá nhân tạo khi đại diện đề xuất người. */
export async function openPeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const v = await validatePeriod(periodId);
  if (!v.ok) throw invalid("Cấu hình đợt còn lỗi, chưa thể mở", v.issues.filter((i) => i.severity === "error").slice(0, 200));
  const p = await prisma.period.findUniqueOrThrow({ where: { id: periodId } });
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt không ở trạng thái cấu hình");
  let siteSheets = 0, blockSheets = 0;
  await prisma.$transaction(async (tx) => {
    const r = await tx.period.updateMany({ where: { id: periodId, status: PeriodStatus.DRAFT }, data: { status: PeriodStatus.OPEN, openedAt: new Date(), version: { increment: 1 } } });
    if (r.count === 0) throw conflict("Đợt đã được mở bởi thao tác khác");
    siteSheets = await createSiteKpiSheets(tx, p);
    blockSheets = await createBlockKpiSheets(tx, p);
    await audit({ actorId: admin.id, action: "period.opened", entityType: "Period", entityId: periodId, after: { siteKpiSheets: siteSheets, blockKpiSheets: blockSheets } }, tx);
  }, { timeout: 180_000 });
  return { siteKpiSheets: siteSheets, blockKpiSheets: blockSheets };
}

export async function closePeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const r = await prisma.period.updateMany({ where: { id: periodId, status: PeriodStatus.OPEN }, data: { status: PeriodStatus.CLOSED, version: { increment: 1 } } });
  if (!r.count) throw invalid("Chỉ đóng được đợt đang mở");
  await audit({ actorId: admin.id, action: "period.closed", entityType: "Period", entityId: periodId });
}

/** Tạm dừng đợt: chặn mọi thao tác chấm/duyệt/chốt/bình chọn (vẫn xem được) */
export async function pausePeriod(admin: Actor, periodId: string, reason: string) {
  assertAdmin(admin);
  if (!reason?.trim()) throw invalid("Cần nhập lý do tạm dừng");
  const r = await prisma.period.updateMany({ where: { id: periodId, status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, paused: false }, data: { paused: true, pausedAt: new Date(), pausedReason: reason.trim(), version: { increment: 1 } } });
  if (!r.count) throw invalid("Chỉ tạm dừng được đợt đang mở hoặc đã đóng nộp (chưa công bố) và chưa tạm dừng");
  await audit({ actorId: admin.id, action: "period.paused", entityType: "Period", entityId: periodId, reason });
}

export async function resumePeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const r = await prisma.period.updateMany({ where: { id: periodId, paused: true }, data: { paused: false, pausedAt: null, pausedReason: null, version: { increment: 1 } } });
  if (!r.count) throw invalid("Đợt không ở trạng thái tạm dừng");
  await audit({ actorId: admin.id, action: "period.resumed", entityType: "Period", entityId: periodId });
  await fillBlockKpiSheets(admin.id); // Khối có đại diện trong lúc tạm dừng → có phiếu khi tiếp tục
}

/** Quản trị CHỐT ĐỢT: đóng nộp (nếu đang mở) → chốt mọi phiếu chưa chốt theo số liệu mới nhất. Bắt buộc lý do. */
export async function adminFinalizePeriod(admin: Actor, periodId: string, reason: string) {
  assertAdmin(admin);
  if (!reason?.trim()) throw invalid("Cần nhập lý do chốt đợt");
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN && p.status !== PeriodStatus.CLOSED) throw invalid("Chỉ chốt được đợt đang mở hoặc đã đóng nộp");
  if (p.status === PeriodStatus.OPEN) await closePeriod(admin, periodId);
  const now = new Date();
  const fin = { status: EvalStatus.FINALIZED, finalizedAt: now, version: { increment: 1 } };
  const open = { periodId, status: { not: EvalStatus.FINALIZED } };
  const site = await prisma.siteKpiSheet.updateMany({ where: open, data: fin });
  const bch = await prisma.bchKpiSheet.updateMany({ where: open, data: fin });
  const essay = await prisma.essaySheet.updateMany({ where: open, data: fin });
  const block = await prisma.blockKpiSheet.updateMany({ where: open, data: fin });
  // Danh sách đề xuất đã gửi: chốt theo ý kiến mới nhất (Lãnh đạo → BKS). Danh sách Cấp 1 chưa gửi: giữ nguyên, công bố sẽ báo
  const bth = await prisma.nominationList.findMany({ where: { periodId, status: { in: ["SUBMITTED", "PENDING_FINAL"] } }, select: { id: true } });
  await prisma.$executeRaw`UPDATE "Nomination" SET "finalNote" = "reviewNote", "finalAt" = ${now}, "finalById" = ${admin.id} WHERE "finalNote" IS NULL AND "reviewNote" IS NOT NULL AND "listId" = ANY(${bth.map((l) => l.id)})`;
  await prisma.nominationList.updateMany({ where: { id: { in: bth.map((l) => l.id) } }, data: { status: "FINALIZED", finalizedAt: now } });
  await prisma.period.update({ where: { id: periodId }, data: { paused: false, pausedAt: null, pausedReason: null, version: { increment: 1 } } });
  const summary = { nominationLists: bth.length, siteKpi: site.count, bchKpi: bch.count, essay: essay.count, blockKpi: block.count };
  await audit({ actorId: admin.id, action: "period.admin_finalized", entityType: "Period", entityId: periodId, after: summary, reason });
  return summary;
}

/** Công bố: chỉ khi mọi phiếu đã chốt */
export async function publishPeriod(admin: Actor, periodId: string) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.CLOSED) throw invalid("Cần đóng đợt trước khi công bố");
  const open = { periodId, status: { not: EvalStatus.FINALIZED } };
  const [site, bch, essay, block] = await Promise.all([prisma.siteKpiSheet.count({ where: open }), prisma.bchKpiSheet.count({ where: open }), prisma.essaySheet.count({ where: open }), prisma.blockKpiSheet.count({ where: open })]);
  if (site) throw invalid(`Còn ${site} phiếu KPI cụm công trình chưa chốt`);
  if (bch) throw invalid(`Còn ${bch} phiếu KPI cá nhân theo chức danh chưa chốt`);
  if (essay) throw invalid(`Còn ${essay} phiếu tự luận văn phòng chưa chốt`);
  if (block) throw invalid(`Còn ${block} phiếu KPI Khối / Phòng / Ban chưa chốt`);
  const bth = await prisma.nominationList.findMany({ where: { periodId, status: { not: "FINALIZED" }, items: { some: {} } }, select: { status: true } });
  const sent = bth.filter((l) => l.status === "SUBMITTED" || l.status === "PENDING_FINAL").length;
  if (sent) throw invalid(`Còn ${sent} danh sách đề xuất khen thưởng chưa được BKS / Lãnh đạo duyệt xong`);
  if (bth.length) throw invalid(`Còn ${bth.length} danh sách đề xuất Cấp 1 chưa gửi — Cấp 1 gửi, hoặc BKS xoá đề xuất trước khi công bố`);
  if (await prisma.voteCampaign.count({ where: { periodId, status: "OPEN" } })) throw invalid("Bình chọn của đợt đang mở — đóng bình chọn trước khi công bố");
  await prisma.period.update({ where: { id: periodId }, data: { status: PeriodStatus.PUBLISHED, publishedAt: new Date(), version: { increment: 1 } } });
  await audit({ actorId: admin.id, action: "period.published", entityType: "Period", entityId: periodId });
}
