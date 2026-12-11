/**
 * Phiếu TỰ LUẬN văn phòng — mẫu do quản trị tạo; quy trình 3 cấp:
 *   Cấp 1: đại diện Khối/Ban (lãnh đạo phòng ban) đề xuất & điền [entry 0] → gửi
 *   Cấp 2: BKS nhận sẵn = cấp 1, giữ nguyên hoặc điều chỉnh [entry 1] → gửi Lãnh đạo (hoặc chốt nếu đợt không có cấp 3)
 *   Cấp 3: Lãnh đạo xác nhận — kết quả = cấp 2 (không sửa), trả lại BKS được.
 *  Phiếu cá nhân (USER): người thuộc Khối/Ban của đại diện · Phiếu tập thể (BLOCK): chính Khối/Ban đó.
 */
import { EvalStatus, PeriodStatus, type EssaySheet, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { assertAdmin, canAdmin, type Actor } from "@/lib/auth";
import { loginId } from "@/lib/email";
import { canSeePeriod, isSimPeriod, periodScope } from "@/lib/demo";
import { BY_ROLE, assessorWhere, flowAccess, holdsLevel, isAssessor, isLevel2, isLevel3, level1Only, levelLabel } from "@/lib/levels";
import { viewScope } from "./access";
import { isAssigned, sheetAssessors } from "./assignments";
import { computeEssay, essayChanged, essayConfigSchema, essayInputSchema, type EssayConfig, type EssayInput, type EssayKind } from "@/server/kpi/essay";

const STAGE_OF: Partial<Record<EvalStatus, number>> = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 1, PENDING_FINAL: 2 };

// ───────── Mẫu ─────────
export const essayTemplateSchema = z.object({
  code: z.string().trim().min(2).max(30).transform((x) => x.toUpperCase()),
  name: z.string().trim().min(3).max(200),
  kind: z.enum(["INDIVIDUAL", "UNIT"]),
  config: essayConfigSchema,
});


/** Mẫu đã dùng ở đợt đã mở → khóa (phiếu đã chụp cấu hình), muốn sửa: lưu thành mẫu mới */
async function lockedBy(id: string) {
  return prisma.period.count({ where: { status: { not: PeriodStatus.DRAFT }, OR: [{ essayIndividualTemplateId: id }, { essayUnitTemplateId: id }] } });
}

export async function saveEssayTemplate(admin: Actor, id: string | null, input: unknown) {
  assertAdmin(admin);
  const parsed = essayTemplateSchema.safeParse(input);
  if (!parsed.success) { const i = parsed.error.issues[0]; throw invalid(`Mẫu chưa hợp lệ: ${i?.message ?? "dữ liệu sai"}${i?.path?.length ? ` (${i.path.join(".")})` : ""}`); }
  const d = parsed.data;
  if (id) {
    const cur = await prisma.essayTemplate.findUnique({ where: { id } });
    if (!cur) throw notFound();
    if (await lockedBy(id)) throw invalid("Mẫu đã dùng ở đợt đã mở — không sửa được. Đổi mã để lưu thành mẫu mới.");
    if (cur.kind !== d.kind && (await prisma.period.count({ where: { OR: [{ essayIndividualTemplateId: id }, { essayUnitTemplateId: id }] } }))) throw invalid("Mẫu đang được chọn ở đợt — không đổi loại được");
  }
  if (await prisma.essayTemplate.findFirst({ where: { code: d.code, ...(id ? { id: { not: id } } : {}) } })) throw invalid(`Mã mẫu ${d.code} đã có`);
  const data = { code: d.code, name: d.name, kind: d.kind, config: d.config as unknown as Prisma.InputJsonValue };
  const t = id ? await prisma.essayTemplate.update({ where: { id }, data }) : await prisma.essayTemplate.create({ data });
  await audit({ actorId: admin.id, action: id ? "essay.template_updated" : "essay.template_created", entityType: "EssayTemplate", entityId: t.id, after: { code: d.code, name: d.name, kind: d.kind } });
  return { id: t.id };
}

export async function deleteEssayTemplate(admin: Actor, id: string) {
  assertAdmin(admin);
  if (await lockedBy(id)) throw invalid("Mẫu đã dùng ở đợt đã mở — xoá đợt trước (hoặc giữ lại để tra cứu)");
  await prisma.$transaction([
    prisma.period.updateMany({ where: { essayIndividualTemplateId: id }, data: { essayIndividualTemplateId: null } }),
    prisma.period.updateMany({ where: { essayUnitTemplateId: id }, data: { essayUnitTemplateId: null } }),
    prisma.essayTemplate.delete({ where: { id } }),
  ]);
  await audit({ actorId: admin.id, action: "essay.template_deleted", entityType: "EssayTemplate", entityId: id });
}

/** Chọn mẫu tự luận cho đợt (đang cấu hình) */
export async function savePeriodEssay(admin: Actor, periodId: string, input: { individualId: string | null; unitId: string | null }) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.DRAFT) throw invalid("Đợt đã mở: không đổi mẫu tự luận");
  for (const [id, kind] of [[input.individualId, "INDIVIDUAL"], [input.unitId, "UNIT"]] as const)
    if (id && (await prisma.essayTemplate.findUnique({ where: { id } }))?.kind !== kind) throw invalid("Mẫu tự luận không đúng loại");
  await prisma.period.update({ where: { id: periodId }, data: { essayIndividualTemplateId: input.individualId, essayUnitTemplateId: input.unitId, version: { increment: 1 } } });
  await audit({ actorId: admin.id, action: "period.essay_saved", entityType: "Period", entityId: periodId, after: input });
}


// ───────── Phiếu ─────────
type Loaded = EssaySheet & { entries: { stage: number; input: Prisma.JsonValue; byUserId: string | null }[]; period: { id: string; name: string; status: PeriodStatus; paused: boolean; isDemo: boolean; code: string } };
type Snap = { name: string; code?: string; position?: string; department?: string; block: string; template: { code: string; name: string; kind: EssayKind } };

async function load(id: string): Promise<Loaded> {
  const s = await prisma.essaySheet.findUnique({ where: { id }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  if (!s) throw notFound("Không tìm thấy phiếu tự luận");
  return s;
}
const cfgOf = (s: { config: Prisma.JsonValue }) => s.config as unknown as EssayConfig;
const entryOf = (s: Loaded, stage: number): EssayInput | null => { const e = s.entries.find((x) => x.stage === stage); return e ? essayInputSchema.parse(e.input) : null; };
const canViewAll = (a: Actor) => !!a.seesAllResults || a.isOwner || canAdmin(a, "any");

export function essayAccess(a: Actor, s: Pick<EssaySheet, "status" | "assessorId" | "assessorIds" | "reviewerId" | "approverId" | "subjectType" | "subjectId"> & { period: { status: PeriodStatus; isDemo: boolean; code: string; paused?: boolean } }) {
  const live = (s.period.status === PeriodStatus.OPEN || s.period.status === PeriodStatus.CLOSED) && !s.period.paused;
  const f = flowAccess(a, s, { live, isSubject: s.subjectType === "USER" && s.subjectId === a.id });
  return { ...f, view: f.involved || (canViewAll(a) && canSeePeriod(a, s.period)), canReopen: s.status === EvalStatus.FINALIZED && live && canAdmin(a, "dot-xet") };
}

export async function getEssayView(actor: Actor, id: string) {
  const s = await load(id);
  const acc = essayAccess(actor, s);
  if (!acc.view) throw forbidden("Bạn không có quyền xem phiếu này");
  const cfg = cfgOf(s);
  // Cấp 1 không thấy cột / điểm BKS duyệt
  const l1 = level1Only(actor, s, canViewAll(actor) && canSeePeriod(actor, s.period));
  const inputs = [entryOf(s, 0), l1 ? null : entryOf(s, 1)];
  const people = await prisma.user.findMany({ where: { id: { in: [...new Set([s.assessorId, ...s.assessorIds]), s.reviewerId, ...(s.approverId ? [s.approverId] : [])] } }, select: { id: true, fullName: true, email: true, code: true } });
  const who = (uid: string, level?: 2 | 3) => { if (uid === BY_ROLE && level) return levelLabel(level); const u = people.find((x) => x.id === uid); return u ? `${u.fullName} (${u.email ? loginId(u.email) : u.code})` : "—"; };
  return {
    id: s.id, version: s.version, status: s.status, stage: STAGE_OF[s.status] ?? 1, returnReason: s.returnReason, period: s.period, subjectType: s.subjectType,
    snapshot: s.snapshot as unknown as Snap, config: cfg, stages: [0, 1].map((k) => ({ stage: k, input: inputs[k], result: inputs[k] ? computeEssay(cfg, inputs[k]) : null })),
    changed: essayChanged(cfg, inputs[0], inputs[1]), access: acc, visibleStages: l1 ? [0] : [0, 1],
    people: { assessor: [...new Set([s.assessorId, ...s.assessorIds])].map((x) => who(x)).join(" · "), reviewer: who(s.reviewerId, 2), approver: s.approverId !== null ? who(s.approverId, 3) : null },
  };
}

export async function saveEssaySheet(actor: Actor, id: string, version: number, input: unknown) {
  const s = await load(id);
  const acc = essayAccess(actor, s);
  if (!acc.edit || acc.editStage === null) throw forbidden("Phiếu không ở bước của bạn hoặc đợt đã đóng");
  const data = essayInputSchema.parse(input);
  const cfg = cfgOf(s);
  for (const q of cfg.sections.flatMap((x) => x.questions)) {
    const sc = data.answers[q.id]?.score;
    if (sc !== null && sc !== undefined && (q.type === "TEXT" || sc > (q.max ?? 0))) throw invalid(`Câu ${q.id}: điểm không hợp lệ (tối đa ${q.max ?? 0})`);
  }
  await prisma.$transaction(async (tx) => {
    const r = await tx.essaySheet.updateMany({ where: { id, version }, data: { version: { increment: 1 } } });
    if (!r.count) throw conflict();
    await tx.essayEntry.upsert({
      where: { sheetId_stage: { sheetId: id, stage: acc.editStage! } },
      create: { sheetId: id, stage: acc.editStage!, input: data as Prisma.InputJsonValue, byUserId: actor.id },
      update: { input: data as Prisma.InputJsonValue, byUserId: actor.id },
    });
  });
  return { version: version + 1 };
}

async function move(actor: Actor, id: string, version: number, fn: (s: Loaded, acc: ReturnType<typeof essayAccess>) => { to: EvalStatus; copy?: boolean; data?: Prisma.EssaySheetUpdateManyMutationInput; action: string; reason?: string }) {
  const s = await load(id);
  const m = fn(s, essayAccess(actor, s));
  await prisma.$transaction(async (tx) => {
    const r = await tx.essaySheet.updateMany({ where: { id, version, status: s.status }, data: { status: m.to, version: { increment: 1 }, ...m.data } });
    if (!r.count) throw conflict();
    if (m.copy) {
      const from = (entryOf(s, 0) ?? { answers: {} }) as Prisma.InputJsonValue;
      await tx.essayEntry.upsert({ where: { sheetId_stage: { sheetId: id, stage: 1 } }, create: { sheetId: id, stage: 1, input: from }, update: { input: from, byUserId: null } });
    }
    await audit({ actorId: actor.id, action: m.action, entityType: "EssaySheet", entityId: id, before: { status: s.status }, after: { status: m.to }, reason: m.reason }, tx);
  });
}

export const submitEssay = (a: Actor, id: string, v: number) => move(a, id, v, (s, acc) => {
  if (!acc.canSubmit) throw forbidden();
  const miss = computeEssay(cfgOf(s), entryOf(s, 0)).missing;
  if (miss.length) throw invalid(`Còn ${miss.length} câu chưa điền: ${miss.slice(0, 12).join(", ")}${miss.length > 12 ? "…" : ""}`);
  return { to: EvalStatus.IN_REVIEW, copy: true, data: { stage: 1, submittedAt: new Date(), returnReason: null }, action: "essay.submitted" };
});
export const forwardEssay = (a: Actor, id: string, v: number, comment?: string) => move(a, id, v, (s, acc) => {
  if (!acc.canForward) throw forbidden();
  const miss = computeEssay(cfgOf(s), entryOf(s, 1)).missing;
  if (miss.length) throw invalid(`Cấp 2 còn ${miss.length} câu trống: ${miss.slice(0, 12).join(", ")}`);
  return { to: EvalStatus.PENDING_FINAL, data: { stage: 2 }, action: "essay.forwarded", reason: comment };
});
export const finalizeEssay = (a: Actor, id: string, v: number, comment?: string) => move(a, id, v, (_s, acc) => {
  if (!acc.canFinalize) throw forbidden();
  return { to: EvalStatus.FINALIZED, data: { finalizedAt: new Date() }, action: "essay.finalized", reason: comment };
});
export const returnEssay = (a: Actor, id: string, v: number, reason: string) => move(a, id, v, (s, acc) => {
  if (!acc.canReturn) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do trả lại");
  if (s.status === EvalStatus.PENDING_FINAL) return { to: EvalStatus.IN_REVIEW, data: { stage: 1, returnReason: reason.trim() }, action: "essay.returned_to_bks", reason };
  return { to: EvalStatus.RETURNED, data: { stage: 0, returnReason: reason.trim() }, action: "essay.returned", reason };
});
export const reopenEssay = (a: Actor, id: string, v: number, reason: string) => move(a, id, v, (_s, acc) => {
  if (!acc.canReopen) throw forbidden();
  if (!reason?.trim()) throw invalid("Cần nhập lý do mở lại");
  return { to: EvalStatus.IN_REVIEW, data: { stage: 1, finalizedAt: null }, action: "essay.reopened", reason };
});

// ───────── Đề xuất (đại diện Khối/Ban) ─────────
async function assertBlockRep(actor: Actor, blockId: string) {
  if (!(await prisma.unitRep.findFirst({ where: { unit: "BLOCK", unitId: blockId, userId: actor.id } }))) throw forbidden("Bạn không phải đại diện của Khối/Ban này");
}

export async function proposeEssay(actor: Actor, periodId: string, subjectType: "USER" | "BLOCK", subjectId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN || p.paused) throw invalid("Đợt không mở để đề xuất");
  const tplId = subjectType === "USER" ? p.essayIndividualTemplateId : p.essayUnitTemplateId;
  if (!tplId) throw invalid(subjectType === "USER" ? "Đợt không dùng phiếu tự luận cá nhân" : "Đợt không dùng phiếu tập thể phòng ban");
  const tpl = await prisma.essayTemplate.findUniqueOrThrow({ where: { id: tplId } });
  let blockId: string, snapshot: Snap, assessorIds = [actor.id];
  if (subjectType === "USER") {
    // Cá nhân: chỉ người được PHÂN CÔNG chấm người này (kiêm nhiệm: 2–3 người chấm chung 1 phiếu)
    if (!(await isAssigned(actor.id, subjectId))) throw forbidden("Bạn không được phân công chấm người này");
    assessorIds = await sheetAssessors(subjectId, actor.id);
    const u = await prisma.user.findUnique({ where: { id: subjectId }, include: { department: { include: { block: true } }, position: true } });
    if (!u || !u.active || u.isDemo !== isSimPeriod(p)) throw notFound();
    if (u.siteId && p.bchKpiTemplateId) throw invalid("Người này làm ở công trường — đợt này chấm bằng KPI cá nhân theo chức danh");
    if (await prisma.bchKpiSheet.findFirst({ where: { periodId, userId: subjectId } })) throw conflict("Người này đã có phiếu KPI chức danh trong đợt");
    blockId = u.department.blockId;
    snapshot = { name: u.fullName, code: u.code, position: u.titleText || u.position.name, department: u.department.isDirect ? `Trực thuộc ${u.department.block.name}` : u.department.name, block: u.department.block.name, template: { code: tpl.code, name: tpl.name, kind: "INDIVIDUAL" } };
  } else {
    const b = await prisma.block.findUnique({ where: { id: subjectId } });
    if (!b) throw notFound();
    blockId = b.id;
    snapshot = { name: b.name, code: b.code, block: b.name, template: { code: tpl.code, name: tpl.name, kind: "UNIT" } };
  }
  if (subjectType === "BLOCK") await assertBlockRep(actor, blockId); // tập thể phòng ban: đại diện Khối/Ban
  const config = essayConfigSchema.parse(tpl.config);
  try {
    const s = await prisma.essaySheet.create({ data: { periodId, subjectType, subjectId, blockId, config: config as unknown as Prisma.InputJsonValue, snapshot: snapshot as unknown as Prisma.InputJsonValue, assessorId: actor.id, assessorIds, reviewerId: BY_ROLE, approverId: BY_ROLE } }); // cấp 2/3 theo vai trò
    await audit({ actorId: actor.id, action: "proposal.essay_created", entityType: "EssaySheet", entityId: s.id, after: { subjectType, subjectId } });
    return { id: s.id };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw conflict("Đã có phiếu trong đợt");
    throw e;
  }
}

export async function withdrawEssay(actor: Actor, id: string) {
  const s = await load(id);
  if (!isAssessor(actor, s)) throw forbidden();
  if (s.status !== EvalStatus.DRAFT || s.entries.length) throw invalid("Phiếu đã điền hoặc đã gửi — không bỏ đề xuất được");
  await prisma.essaySheet.delete({ where: { id } });
  await audit({ actorId: actor.id, action: "proposal.essay_withdrawn", entityType: "EssaySheet", entityId: id });
}

// ───────── Danh sách ─────────
export async function listEssaySheets(actor: Actor, periodId?: string) {
  const all = canViewAll(actor);
  const sheets = await prisma.essaySheet.findMany({
    where: { ...(periodId ? { periodId } : {}), ...(all ? { period: periodScope(actor) } : { OR: [assessorWhere(actor.id), { reviewerId: actor.id }, { approverId: actor.id }, ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE }] : [])] }) },
    include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } },
    orderBy: [{ period: { startDate: "desc" } }, { subjectType: "desc" }, { createdAt: "asc" }],
  });
  return sheets.map((s) => {
    const acc = essayAccess(actor, s);
    const cfg = cfgOf(s);
    const l1 = level1Only(actor, s, all && canSeePeriod(actor, s.period));
    const r = computeEssay(cfg, (l1 ? null : entryOf(s, 1)) ?? entryOf(s, 0)); // Cấp 1 chỉ thấy điểm cột của mình
    return { id: s.id, period: s.period, status: s.status, stage: STAGE_OF[s.status] ?? 1, subjectType: s.subjectType, snapshot: s.snapshot as unknown as Snap, total: r.total, max: r.max, percent: r.percent, classification: r.classification, official: s.status === EvalStatus.FINALIZED, myTurn: acc.myTurn,
      role: isAssessor(actor, s) ? "Cấp 1" : holdsLevel(actor, s.reviewerId, 2) ? "Cấp 2 – BKS" : holdsLevel(actor, s.approverId, 3) ? "Cấp 3 – Lãnh đạo" : null };
  });
}

/** Phiếu tự luận đến lượt mình (cấp 1 điền / cấp 2 duyệt / cấp 3 xác nhận) */
export async function myEssayTasks(actor: Actor) {
  const rows = await prisma.essaySheet.findMany({ select: { id: true, status: true, snapshot: true, subjectType: true }, where: { OR: [{ ...assessorWhere(actor.id), status: { in: [EvalStatus.DRAFT, EvalStatus.RETURNED] } }, { NOT: { subjectType: "USER", subjectId: actor.id }, OR: [{ reviewerId: actor.id, status: EvalStatus.IN_REVIEW }, { approverId: actor.id, status: EvalStatus.PENDING_FINAL },
    ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE, status: EvalStatus.IN_REVIEW }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE, status: EvalStatus.PENDING_FINAL }] : [])] }], period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] } } } });
  return rows.map((r) => ({ id: r.id, status: r.status, name: (r.snapshot as unknown as Snap).name, unit: r.subjectType === "BLOCK" }));
}
export async function hasEssayAccess(actor: Actor) {
  if (canViewAll(actor)) return (await prisma.essaySheet.count({ where: { period: periodScope(actor) } })) > 0;
  return (await prisma.essaySheet.count({ where: { OR: [assessorWhere(actor.id), { reviewerId: actor.id }, { approverId: actor.id }, ...(isLevel2(actor) ? [{ reviewerId: BY_ROLE }] : []), ...(isLevel3(actor) ? [{ approverId: BY_ROLE }] : [])] } })) > 0;
}

/** Tổng hợp phiếu tự luận của đợt (theo phạm vi xem): % điểm, xếp loại, xếp hạng trong từng loại (cá nhân / tập thể) */
export async function essaySummary(actor: Actor, periodId: string) {
  const vs = await viewScope(actor);
  if (!vs.all && !vs.blockIds.length && !vs.assigned) return { rows: [], totals: { sheets: 0, finalized: 0 } };
  // Xếp hạng trên toàn công ty (như KPI cụm / KPI chức danh), rồi mới lọc theo đơn vị được giao
  const sheets = await prisma.essaySheet.findMany({ where: { periodId }, include: { entries: true, period: { select: { id: true, name: true, status: true, paused: true, isDemo: true, code: true } } } });
  const wide = vs.all || canViewAll(actor);
  const rows = sheets.map((s) => {
    const l1 = !wide && level1Only(actor, s, false); // Cấp 1 chỉ thấy điểm cột của mình
    const r = computeEssay(cfgOf(s), (l1 ? null : entryOf(s, 1)) ?? entryOf(s, 0));
    return { id: s.id, subjectType: s.subjectType, blockId: s.blockId, mineAssessor: isAssessor(actor, s), status: s.status, official: s.status === EvalStatus.FINALIZED, snapshot: s.snapshot as unknown as Snap, total: r.total, max: r.max, percent: r.percent, classification: r.classification, rank: 0 };
  });
  for (const t of ["USER", "BLOCK"]) {
    const list = rows.filter((r) => r.subjectType === t).sort((x, y) => (y.percent ?? -1) - (x.percent ?? -1));
    list.forEach((r, i) => { r.rank = i > 0 && list[i - 1].percent === r.percent ? list[i - 1].rank : i + 1; });
  }
  // Cá nhân: CHỈ CBNV mình chấm · Tập thể: Khối/Ban mình làm đại diện
  const mine = rows.filter((r) => vs.all || (r.subjectType === "USER" ? r.mineAssessor : vs.blockIds.includes(r.blockId))).map((r) => { const { mineAssessor, ...rest } = r; void mineAssessor; return rest; });
  return { rows: mine.sort((x, y) => x.subjectType.localeCompare(y.subjectType) || x.rank - y.rank), totals: { sheets: mine.length, finalized: mine.filter((r) => r.official).length } };
}
