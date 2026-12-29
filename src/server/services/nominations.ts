/**
 * ĐỀ XUẤT KHEN THƯỞNG CÁ NHÂN (BTH đề xuất — mẫu "Danh sách cá nhân được đề xuất khen thưởng" + "Phiếu đề xuất khen thưởng"):
 *  - Cấp 1 (người chấm được phân công) chọn CBNV trong danh sách → mỗi người: 1 phiếu đề xuất (trên hệ thống) + phiếu KPI
 *    (Công trình: KPI chức danh · Văn phòng: phiếu tự luận cá nhân). Người không được chọn: không có phiếu, không thống kê.
 *  - BTH theo đơn vị (cụm / Khối-Ban): nội dung khen thưởng, Ưu tiên 1 / 2 (không giới hạn số người), điểm KPI Cấp 1 (Công trình).
 *  - Gửi BKS: cả BTH. BKS / Lãnh đạo: Ghi chú (Đồng ý / Không đồng ý / Xem xét lại), điều chỉnh ưu tiên KÈM LÝ DO, trả lại kèm lý do.
 *  - Cấp 1 không thấy điểm KPI của BKS.
 */
import { activeAttachments, bthRef, pdfRequired, requirePdf } from "./attachments";
import { EvalStatus, PeriodStatus } from "@prisma/client";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AppError, conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { canAdmin, type Actor } from "@/lib/auth";
import { isAssessor, isLevel2, isLevel3 } from "@/lib/levels";
import { periodScope } from "@/lib/demo";
import { assignedUserIds, evaluatorsOf } from "./assignments";
import { boardMember, proposalBoard, proposeBch, purgeBchSheets, withdrawBch } from "./proposals";
import { withdrawEssay } from "./essay";
import { level1Scores } from "./bch-kpi-sheets";
import { ensureRoom, limitView, limitViewer, lockLimits, overLimits } from "./nomination-limits";
import { awardTitles, isOtherAward, tenureOk } from "./award-titles";

export const REVIEW_NOTES = ["Đồng ý", "Không đồng ý", "Xem xét lại"] as const;
export const CONDITIONS = [
  "Đã ký HĐLĐ chính thức, có thâm niên từ 1 năm trở lên",
  "Không bị kỷ luật, biên bản xử phạt trong năm",
  "Không gây thiệt hại tài chính, pháp lý cho Công ty",
  "Không vi phạm trung thực, đạo đức",
  "CBQL: đạt “Chuẩn Thủ lĩnh – Vững Quy trình”",
] as const;

const txt = (n: number) => z.string().trim().max(n).optional().default("");
export const formSchema = z.object({
  seniority: txt(200),
  reason: txt(2000),
  achievements: z.array(z.object({ content: txt(1000), result: txt(1000), evidence: txt(500), note: txt(500) })).max(10).optional().default([]),
  strengths: txt(2000),
  weaknesses: txt(2000),
  conditions: z.array(z.boolean()).max(CONDITIONS.length).optional().default([]),
  headComment: txt(2000),
});
export type NominationForm = z.infer<typeof formSchema>;
export const itemSchema = z.object({
  award: z.string().trim().min(1).max(10).optional(),
  awardOther: z.string().trim().max(200).nullable().optional(),
  priority: z.union([z.literal(1), z.literal(2)]).nullable().optional(),
  /** Đưa người này lên hạng N trong BTH (các người khác dồn theo) */
  rank: z.number().int().min(1).max(500).optional(),
  form: formSchema.optional(),
});
export const reviewSchema = z.object({
  note: z.enum(REVIEW_NOTES).nullable().optional(),
  priority: z.union([z.literal(1), z.literal(2)]).nullable().optional(),
  reason: z.string().trim().max(1000).nullable().optional(),
});

const canReview = (a: Actor) => isLevel2(a) || isLevel3(a);
/** BTH đã rời tay Cấp 1: chờ BKS (Cấp 2) → chờ Lãnh đạo (Cấp 3) → đã chốt */
export const SENT_LIST = ["SUBMITTED", "PENDING_FINAL", "FINALIZED"];
export const isSentList = (s: string) => SENT_LIST.includes(s);
const editable = (status: string) => status === "DRAFT" || status === "RETURNED";
const openPeriod = (p: { status: PeriodStatus; paused: boolean }) => p.status === PeriodStatus.OPEN && !p.paused;
/** Cấp 1 sửa / gửi BTH: đợt đang mở; đợt đã đóng đề xuất thì chỉ BTH bị trả lại (không để BTH trả lại bị kẹt) */
export const listWorkable = (p: { status: PeriodStatus; paused: boolean }, status: string) => openPeriod(p) || (p.status === PeriodStatus.CLOSED && !p.paused && status === "RETURNED");
/** BKS / Lãnh đạo duyệt được đến khi công bố, trừ lúc đợt tạm dừng */
function assertReviewable(p: { status: PeriodStatus; paused: boolean }) {
  if (p.paused) throw invalid("Đợt xét đang tạm dừng — chưa duyệt được");
  if (p.status !== PeriodStatus.OPEN && p.status !== PeriodStatus.CLOSED) throw invalid("Đợt đã công bố — không đổi được danh sách đề xuất");
}
/** Đổi bước BTH: chỉ khi vẫn đang ở bước cũ (2 người bấm cùng lúc → người sau được báo tải lại) */
async function moveList(id: string, from: string, data: Prisma.NominationListUncheckedUpdateManyInput, db: Pick<Prisma.TransactionClient, "nominationList"> = prisma) {
  if (!(await db.nominationList.updateMany({ where: { id, status: from }, data })).count) throw conflict("Danh sách vừa được người khác xử lý — tải lại trang");
}
const SENT = new Set<EvalStatus>([EvalStatus.IN_REVIEW, EvalStatus.PENDING_FINAL, EvalStatus.FINALIZED]);

/** Hạng hiệu lực trong 1 BTH: theo rank đã sắp, người chưa sắp xếp sau theo thứ tự chọn → 1..N liên tục */
export function rankOf<T extends { id: string; rank: number | null; createdAt: Date }>(items: T[]) {
  const s = [...items].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || +a.createdAt - +b.createdAt);
  return new Map(s.map((x, i) => [x.id, i + 1]));
}

/**
 * Phạm vi xếp hạng: Phòng/Ban = từng BTH (1 Khối/Ban); CÔNG TRÌNH = cả BTH của 1 người đánh giá Cấp 1 trong đợt (gộp mọi cụm,
 * đúng như bảng BKS / Lãnh đạo xem) — mỗi hạng 1 người, không lặp giữa các cụm.
 */
export const rankScope = (l: { id: string; periodId: string; unitType: string; proposerId: string }) => (l.unitType === "SITE" ? `SITE:${l.periodId}:${l.proposerId}` : l.id);
type RankItem = { id: string; rank: number | null; createdAt: Date };
/** Hạng của mọi đề xuất trong các BTH truyền vào (phải gồm ĐỦ BTH cùng phạm vi). ranked = Cấp 1 đã xếp hạng (đã sắp hoặc đã gửi) */
export function bthRanks(lists: { id: string; periodId: string; unitType: string; proposerId: string; items: RankItem[] }[]) {
  const by = new Map<string, RankItem[]>();
  for (const l of lists) { const k = rankScope(l); by.set(k, [...(by.get(k) ?? []), ...l.items]); }
  const rank = new Map<string, number>(), ranked = new Set<string>();
  for (const [k, items] of by) {
    for (const [id, r] of rankOf(items)) rank.set(id, r);
    if (!k.startsWith("SITE:") || items.some((x) => x.rank !== null)) items.forEach((x) => ranked.add(x.id));
  }
  return { rank, ranked };
}
/** Mọi BTH cùng phạm vi xếp hạng với BTH này */
const scopeLists = (l: { id: string; periodId: string; unitType: string; proposerId: string }) =>
  prisma.nominationList.findMany({ where: l.unitType === "SITE" ? { periodId: l.periodId, unitType: "SITE", proposerId: l.proposerId } : { id: l.id }, select: { id: true, status: true, items: { select: { id: true, rank: true, createdAt: true } } } });
const writeRanks = (order: string[]) => prisma.$transaction(order.map((x, i) => prisma.nomination.update({ where: { id: x }, data: { rank: i + 1 } })));

/** Người Cấp 1 này đang đề xuất giải khác trong đợt (mọi cụm + Phòng/Ban) — quy tắc: tối đa 1 người */
async function otherPicks(db: Pick<Prisma.TransactionClient, "nomination" | "user">, periodId: string, proposerId: string, skipUserId?: string) {
  const its = (await db.nomination.findMany({ where: { list: { periodId, proposerId }, ...(skipUserId ? { userId: { not: skipUserId } } : {}) }, orderBy: { createdAt: "asc" }, select: { userId: true, award: true } })).filter((x) => isOtherAward(x.award));
  if (!its.length) return [];
  const names = new Map((await db.user.findMany({ where: { id: { in: its.map((x) => x.userId) } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
  return [...new Map(its.map((x) => [x.userId, { userId: x.userId, name: names.get(x.userId) ?? "—", award: x.award }])).values()];
}

/** BTH của Cấp 1: theo đợt → đơn vị (cụm / Khối-Ban) → CBNV được phân công (đã chọn đề xuất hay chưa) */
export async function nominationBoard(actor: Actor) {
  const b = await proposalBoard(actor);
  await reassign(actor, b); // đổi người chấm giữa chừng → đề xuất đi theo người chấm mới
  await adoptExisting(actor, b);
  await rehome(actor, b);
  await fillSheets(actor, b);
  const [lists, users] = await Promise.all([
    prisma.nominationList.findMany({ where: { proposerId: actor.id, periodId: { in: b.periods.map((x) => x.period.id) } }, include: { items: true } }),
    prisma.user.findMany({ where: { id: { in: [...new Set(b.periods.flatMap((pp) => [...pp.sites.flatMap((s) => s.members.map((m) => m.id)), ...pp.blocks.flatMap((x) => x.members.map((m) => m.id))]))] } }, select: { id: true, tenureShort: true, grade: { select: { code: true } } } }),
  ]);
  const grade = new Map(users.map((u) => [u.id, u.grade.code]));
  const short = new Set(users.filter((u) => u.tenureShort).map((u) => u.id)); // chưa đủ 6 tháng
  // Kiêm nhiệm: người đề xuất = dòng BTH sớm nhất của người đó trong đợt — chỉ người đề xuất gỡ được
  const mineIds = lists.flatMap((l) => l.items.map((i) => i.userId));
  const firsts = mineIds.length ? await prisma.nomination.findMany({ where: { userId: { in: mineIds }, list: { periodId: { in: lists.map((l) => l.periodId) } } }, orderBy: { createdAt: "asc" }, select: { userId: true, list: { select: { periodId: true, proposerId: true } } } }) : [];
  const firstBy = new Map<string, string>();
  for (const f of firsts) { const k = `${f.list.periodId}:${f.userId}`; if (!firstBy.has(k)) firstBy.set(k, f.list.proposerId); }

  const scores = await level1Scores(lists.flatMap((l) => l.items.filter((i) => i.sheetType === "BCH" && i.sheetId).map((i) => i.sheetId!)));
  const sheetStatus = new Map<string, EvalStatus>();
  for (const pp of b.periods) {
    for (const s of pp.sites) for (const m of s.members) if (m.sheet) sheetStatus.set(m.sheet.id, m.sheet.status as EvalStatus);
    for (const bl of pp.blocks) for (const m of bl.members) if (m.sheet) sheetStatus.set(m.sheet.id, m.sheet.status as EvalStatus);
  }
  const lv = new Map<string, Awaited<ReturnType<typeof limitView>>>();
  await Promise.all(b.periods.flatMap((pp) => (["SITE", "BLOCK"] as const).map(async (t) => lv.set(`${pp.period.id}:${t}`, await limitView(pp.period.id, t, t === "SITE" ? pp.sites.map((s) => s.site.id) : pp.blocks.map((x) => x.block.id), actor.id)))));
  const { rank: rk } = bthRanks(lists);
  const unit = (periodId: string, type: "SITE" | "BLOCK", id: string, name: string, members: { id: string; name: string; position: string; title?: string | null; selectable: boolean }[]) => {
    const l = lists.find((x) => x.periodId === periodId && x.unitType === type && x.unitId === id) ?? null;
    return {
      type, id, name, limit: lv.get(`${periodId}:${type}`)?.get(id) ?? null,
      list: l ? { id: l.id, status: l.status, returnReason: l.returnReason, submittedAt: l.submittedAt } : null,
      members: members.map((m) => {
        const it = l?.items.find((i) => i.userId === m.id) ?? null;
        return {
          userId: m.id, name: m.name, position: m.position, title: m.title ?? null, grade: grade.get(m.id) ?? null, short: short.has(m.id),
          // Chưa đủ 6 tháng: chỉ phiếu đề xuất (không cần phiếu KPI chức danh) → chọn được dù chức vụ chưa gắn chức danh KPI
          selectable: m.selectable || short.has(m.id),
          item: it ? {
            // Cấp 1 không thấy ai đề xuất — chỉ biết dòng này do Cấp 1 khác đề xuất (không gỡ được)
            byOther: (() => { const by = firstBy.get(`${periodId}:${m.id}`); return !!by && by !== actor.id; })(),
            id: it.id, award: it.award, awardOther: it.awardOther, priority: it.priority, rank: rk.get(it.id) ?? 0, sheetId: it.sheetId, sheetType: it.sheetType,
            sheetStatus: it.sheetId ? sheetStatus.get(it.sheetId) ?? null : null, kpi: it.sheetType === "BCH" && it.sheetId ? scores.get(it.sheetId) ?? null : null,
            formDone: !!(it.form as NominationForm | null)?.reason?.trim(),
            review: { note: it.reviewNote, priority: it.reviewPriority, reason: it.reviewReason },
            final: { note: it.finalNote, priority: it.finalPriority, reason: it.finalReason },
          } : null,
        };
      }),
    };
  };
  const pdfs = await activeAttachments("BTH_SITE", b.periods.map((pp) => bthRef(pp.period.id, actor.id)));
  const need = new Map(await Promise.all(b.periods.map(async (pp) => [pp.period.id, await pdfRequired(pp.period.id)] as const)));
  /** Bản in của BTH công trình + danh sách có sửa sau khi đính kèm không */
  const pdfOf = (periodId: string) => {
    const f = pdfs.get(bthRef(periodId, actor.id)) ?? null;
    return { refId: bthRef(periodId, actor.id), required: !!need.get(periodId), file: f, stale: !!f && lists.some((l) => l.periodId === periodId && l.unitType === "SITE" && editable(l.status) && l.items.some((i) => +i.updatedAt > +new Date(f.at))) };
  };
  const others = new Map(await Promise.all(b.periods.map(async (pp) => [pp.period.id, await otherPicks(prisma, pp.period.id, actor.id)] as const)));
  return b.periods.map((pp) => ({
    pdf: pdfOf(pp.period.id), others: others.get(pp.period.id) ?? [],
    period: pp.period, closed: pp.period.status === PeriodStatus.CLOSED && !pp.period.paused, open: openPeriod({ status: pp.period.status as PeriodStatus, paused: pp.period.paused }),
    units: [
      ...pp.sites.map((s) => unit(pp.period.id, "SITE", s.site.id, s.site.name, s.members.map((m) => ({ id: m.id, name: m.name, position: m.position, title: m.titleNo ? `${String(m.titleNo).padStart(2, "0")}. ${m.title}` : null, selectable: !!m.title && pp.period.bch })))),
      ...pp.blocks.map((bl) => unit(pp.period.id, "BLOCK", bl.block.id, bl.block.name, bl.members.map((m) => ({ id: m.id, name: m.name, position: m.position, selectable: true })))),
    ],
  }));
}

/** Phiếu KPI Cấp 1 đã có từ luồng "Đề xuất" trước đây (chưa có dòng BTH) → đưa vào BTH như người đã được chọn */
async function adoptExisting(actor: Actor, b: Awaited<ReturnType<typeof proposalBoard>>) {
  const todo: { periodId: string; unitType: "SITE" | "BLOCK"; unitId: string; userId: string; sheetType: string; sheetId: string }[] = [];
  for (const pp of b.periods) {
    for (const s of pp.sites) for (const m of s.members) if (m.sheet?.mine) todo.push({ periodId: pp.period.id, unitType: "SITE", unitId: s.site.id, userId: m.id, sheetType: "BCH", sheetId: m.sheet.id });
    // Cá nhân Khối Phòng/Ban không có phiếu KPI → không tự đưa phiếu tự luận cũ vào BTH
  }
  if (!todo.length) return;
  const have = new Set((await prisma.nomination.findMany({ where: { sheetId: { in: todo.map((x) => x.sheetId) } }, select: { sheetId: true } })).map((x) => x.sheetId));
  for (const x of todo.filter((t) => !have.has(t.sheetId))) {
    const l = await listFor(actor, x.periodId, x.unitType, x.unitId);
    await prisma.nomination.upsert({ where: { listId_userId: { listId: l.id, userId: x.userId } }, update: {}, create: { listId: l.id, userId: x.userId, sheetType: x.sheetType, sheetId: x.sheetId } });
  }
}

/**
 * Phân công chấm đổi sau khi đã đề xuất: dòng BTH (đang lập / bị trả lại) của người chấm cũ → chuyển sang người chấm mới, giữ giải + phiếu đề xuất.
 * Mọi người chấm mới đã có dòng riêng → bỏ dòng thừa. Không còn ai chấm / BTH đã gửi → giữ nguyên (trang Kiểm tra dữ liệu báo).
 */
async function reassign(actor: Actor, b: Awaited<ReturnType<typeof proposalBoard>>) {
  const pids = b.periods.filter((pp) => openPeriod({ status: pp.period.status as PeriodStatus, paused: pp.period.paused })).map((pp) => pp.period.id);
  if (!pids.length) return;
  const mine = await assignedUserIds(actor.id);
  const items = await prisma.nomination.findMany({ where: { list: { periodId: { in: pids }, status: { in: ["DRAFT", "RETURNED"] } }, OR: [{ list: { proposerId: actor.id } }, { userId: { in: mine } }] }, include: { list: true } });
  const evs = await evaluatorsOf([...new Set(items.map((i) => i.userId))]);
  const lost = items.filter((i) => { const e = evs.get(i.userId); return !!e?.length && !e.includes(i.list.proposerId); });
  for (const i of lost) {
    const same = await prisma.nomination.findMany({ where: { userId: i.userId, id: { not: i.id }, list: { periodId: i.list.periodId } }, select: { list: { select: { proposerId: true } } } });
    const free = evs.get(i.userId)!.filter((e) => !same.some((x) => x.list.proposerId === e));
    const sh = i.sheetId ? await prisma.bchKpiSheet.findUnique({ where: { id: i.sheetId }, select: { assessorIds: true } }) : null;
    const to = free.find((e) => sh?.assessorIds.includes(e)) ?? free[0];
    try {
      if (!to) await prisma.nomination.delete({ where: { id: i.id } });
      else {
        const t = await listFor({ id: to } as Actor, i.list.periodId, i.list.unitType as "SITE" | "BLOCK", i.list.unitId);
        if (!editable(t.status)) continue;
        await prisma.nomination.update({ where: { id: i.id }, data: { listId: t.id, rank: null, ...(sh && !sh.assessorIds.includes(to) ? { sheetId: null } : {}) } });
      }
    } catch { continue; } // 2 người cùng mở trang: người kia đã chuyển rồi
    await audit({ actorId: actor.id, action: "nomination.moved_unit", entityType: "Nomination", entityId: i.id, before: { proposerId: i.list.proposerId }, after: { proposerId: to ?? null } });
  }
}

/** Đề xuất công trình thiếu phiếu KPI (vd trước chưa đủ 6 tháng nay đủ, phiếu đã bị xoá) → tạo phiếu, không bắt bỏ chọn rồi chọn lại */
async function fillSheets(actor: Actor, b: Awaited<ReturnType<typeof proposalBoard>>) {
  const pids = b.periods.filter((pp) => pp.period.bch && openPeriod({ status: pp.period.status as PeriodStatus, paused: pp.period.paused })).map((pp) => pp.period.id);
  if (!pids.length) return;
  const items = await prisma.nomination.findMany({ where: { sheetType: "BCH", list: { proposerId: actor.id, unitType: "SITE", periodId: { in: pids }, status: { in: ["DRAFT", "RETURNED"] } } }, include: { list: { select: { periodId: true, unitId: true } } } });
  if (!items.length) return;
  const live = new Set((await prisma.bchKpiSheet.findMany({ where: { id: { in: items.flatMap((i) => (i.sheetId ? [i.sheetId] : [])) } }, select: { id: true } })).map((x) => x.id));
  const need = items.filter((i) => !i.sheetId || !live.has(i.sheetId));
  if (!need.length) return;
  const short = new Set((await prisma.user.findMany({ where: { id: { in: need.map((i) => i.userId) }, tenureShort: true }, select: { id: true } })).map((u) => u.id));
  for (const i of need.filter((x) => !short.has(x.userId))) {
    const have = (await prisma.bchKpiSheet.findMany({ where: { periodId: i.list.periodId, userId: i.userId } })).find((x) => isAssessor(actor, x))?.id;
    try {
      const sheetId = have ?? (await proposeBch(actor, i.list.periodId, i.userId, i.list.unitId)).id;
      await prisma.nomination.update({ where: { id: i.id }, data: { sheetId } });
    } catch (e) { if (!(e instanceof AppError)) throw e; } // chức vụ chưa gắn chức danh… → vẫn hiện để quản trị xử lý
  }
}

/**
 * CBNV được đổi cụm / Khối sau khi đã đề xuất → chuyển dòng BTH (đang lập / bị trả lại) sang BTH của đơn vị mới, giữ nguyên phiếu,
 * giải, xếp hạng. Không chuyển thì người này nằm khuất ở BTH đơn vị cũ, Cấp 1 không thấy mà vẫn chặn gửi. BTH đã gửi: giữ nguyên.
 */
async function rehome(actor: Actor, b: Awaited<ReturnType<typeof proposalBoard>>) {
  const at = new Map<string, string>();
  for (const pp of b.periods) {
    if (!openPeriod({ status: pp.period.status as PeriodStatus, paused: pp.period.paused })) continue;
    for (const s of pp.sites) for (const m of s.members) at.set(`${pp.period.id}:SITE:${m.id}`, s.site.id);
    for (const x of pp.blocks) for (const m of x.members) at.set(`${pp.period.id}:BLOCK:${m.id}`, x.block.id);
  }
  const lists = await prisma.nominationList.findMany({ where: { proposerId: actor.id, periodId: { in: b.periods.map((x) => x.period.id) } }, include: { items: { select: { id: true, userId: true } } } });
  for (const l of lists.filter((x) => editable(x.status))) for (const i of l.items) {
    const to = at.get(`${l.periodId}:${l.unitType}:${i.userId}`);
    if (!to || to === l.unitId) continue;
    // Đã có dòng ở đơn vị khác của mình → không tạo trùng; BTH đích đã gửi → để nguyên, trang Kiểm tra dữ liệu báo
    if (lists.some((x) => x.id !== l.id && x.periodId === l.periodId && x.items.some((y) => y.userId === i.userId))) continue;
    const t = await listFor(actor, l.periodId, l.unitType as "SITE" | "BLOCK", to);
    if (!editable(t.status)) continue;
    await prisma.nomination.update({ where: { id: i.id }, data: { listId: t.id } });
    await audit({ actorId: actor.id, action: "nomination.moved_unit", entityType: "Nomination", entityId: i.id, before: { unitId: l.unitId }, after: { unitId: to } });
  }
}

async function listFor(actor: Actor, periodId: string, unitType: "SITE" | "BLOCK", unitId: string) {
  return prisma.nominationList.upsert({ where: { periodId_unitType_unitId_proposerId: { periodId, unitType, unitId, proposerId: actor.id } }, update: {}, create: { periodId, unitType, unitId, proposerId: actor.id } });
}

/** Cấp 1 chọn / bỏ chọn CBNV: chọn → tạo phiếu KPI (nếu chưa có) + dòng BTH; bỏ → xoá dòng và phiếu KPI (khi phiếu chưa nhập gì) */
export async function toggleNomination(actor: Actor, b: { periodId: string; unitType: "SITE" | "BLOCK"; unitId: string; userId: string; on: boolean; force?: boolean }) {
  const p = await prisma.period.findUnique({ where: { id: b.periodId } });
  if (!p) throw notFound();
  if (!openPeriod(p) && (b.on || p.paused || p.status !== PeriodStatus.CLOSED)) throw invalid(p.paused ? "Đợt đang tạm dừng" : "Đợt đã đóng đề xuất — không thêm người được, chỉ sửa danh sách bị trả lại");
  // Chỉ CBNV mình được phân công trong đơn vị này
  // Kiểm tra nhanh đúng 1 người (không dựng lại cả bảng đề xuất mỗi lần bấm)
  const bm = await boardMember(actor, b.periodId, b.unitType, b.unitId, b.userId);
  if (!bm) throw forbidden("Bạn không được phân công đánh giá người này");
  const l = await listFor(actor, b.periodId, b.unitType, b.unitId);
  const u = { name: bm.unitName };
  const m = { short: bm.short, selectable: bm.selectable, item: await prisma.nomination.findUnique({ where: { listId_userId: { listId: l.id, userId: b.userId } }, select: { id: true, sheetId: true } }) };
  if (!openPeriod(p) && l.status !== "RETURNED") throw invalid("Đợt đã đóng đề xuất");
  if (!editable(l.status)) throw invalid("BTH đã gửi BKS — chờ duyệt hoặc trả lại mới sửa được");
  const sheetType = b.unitType === "SITE" ? "BCH" : "ESSAY";
  if (b.on) {
    if (m.item) return { id: m.item.id, sheetId: m.item.sheetId };
    // Đã nằm trong BTH khác của mình (đổi cụm sau khi gửi) → không đề xuất lần 2
    const dup = await prisma.nomination.findFirst({ where: { userId: b.userId, list: { periodId: b.periodId, proposerId: actor.id } }, select: { list: { select: { unitId: true, unitType: true } } } });
    if (dup) {
      const un = dup.list.unitType === "SITE" ? await prisma.site.findUnique({ where: { id: dup.list.unitId }, select: { name: true } }) : await prisma.block.findUnique({ where: { id: dup.list.unitId }, select: { name: true } });
      throw invalid(`Người này đã được bạn đề xuất trong danh sách ${un?.name ?? "đơn vị khác"} — cần đổi thì đề nghị BKS trả lại danh sách đó`);
    }
    if (!m.selectable) throw invalid("Chức vụ của người này chưa gắn chức danh KPI — liên hệ quản trị");
    const where = { periodId: b.periodId, unitType: b.unitType, unitId: b.unitId, unitName: u.name, proposerId: actor.id, userId: b.userId };
    await ensureRoom(prisma, { ...where, award: "", people: true }); // vượt trần số người → chặn trước khi tạo phiếu KPI
    let sheetId: string | null = null;
    let fresh = true;
    // Cá nhân Khối Phòng/Ban và CBNV chưa đủ 6 tháng: chỉ điền phiếu đề xuất — không tạo phiếu KPI / tự luận
    if (sheetType === "BCH" && !m.short) try {
      sheetId = (await proposeBch(actor, b.periodId, b.userId, b.unitId)).id;
    } catch (e) {
      if (!(e instanceof AppError && e.code === "CONFLICT")) throw e; // đã có phiếu → dùng phiếu của mình
      fresh = false;
      sheetId = sheetType === "BCH"
        ? (await prisma.bchKpiSheet.findMany({ where: { periodId: b.periodId, userId: b.userId } })).find((x) => isAssessor(actor, x))?.id ?? null
        : (await prisma.essaySheet.findMany({ where: { periodId: b.periodId, subjectType: "USER", subjectId: b.userId } })).find((x) => isAssessor(actor, x))?.id ?? null;
    }
    let it;
    try {
      it = await prisma.$transaction(async (tx) => {
        await lockLimits(tx, b.periodId, b.unitType);
        await ensureRoom(tx, { ...where, award: "", people: true });
        // Danh hiệu để trống — Cấp 1 tự chọn (bắt buộc trước khi gửi BKS)
        return tx.nomination.create({ data: { listId: l.id, userId: b.userId, sheetType, sheetId, award: "" } });
      });
    } catch (e) {
      // Người chấm khác vừa chọn hết suất → bỏ phiếu KPI vừa tạo
      if (fresh && sheetId) await (sheetType === "BCH" ? withdrawBch(actor, sheetId) : withdrawEssay(actor, sheetId)).catch(() => undefined);
      throw e;
    }
    await audit({ actorId: actor.id, action: "nomination.added", entityType: "Nomination", entityId: it.id, after: { userId: b.userId, unit: `${b.unitType}:${b.unitId}` } });
    return { id: it.id, sheetId };
  }
  if (!m.item) return { id: null, sheetId: null };
  // Kiêm nhiệm: BTH của người chấm khác đã gửi → không bỏ chọn
  const sent = await prisma.nomination.count({ where: { userId: b.userId, list: { periodId: b.periodId, proposerId: { not: actor.id }, status: { in: SENT_LIST } } } });
  if (sent) throw invalid("Người này nằm trong BTH người chấm kiêm nhiệm khác đã gửi BKS — không bỏ chọn được");
  if (m.item.sheetId) {
    const live = sheetType === "BCH" ? await prisma.bchKpiSheet.findUnique({ where: { id: m.item.sheetId } }) : await prisma.essaySheet.findUnique({ where: { id: m.item.sheetId } });
    if (live) await (sheetType === "BCH" ? withdrawBch(actor, live.id, !!b.force) : withdrawEssay(actor, live.id, !!b.force)); // đã gửi BKS → báo lỗi; đã nhập số liệu → hỏi xác nhận (force)
  }
  // Bỏ dòng của mình + dòng BTH của người chấm kiêm nhiệm khác có phần phiếu KPI vừa bị xoá cùng
  const all = await prisma.nomination.findMany({ where: { userId: b.userId, list: { periodId: b.periodId } }, select: { id: true, sheetId: true } });
  const ids = all.filter((x) => x.sheetId).map((x) => x.sheetId!);
  const alive = new Set([...(await prisma.bchKpiSheet.findMany({ where: { id: { in: ids } }, select: { id: true } })), ...(await prisma.essaySheet.findMany({ where: { id: { in: ids } }, select: { id: true } }))].map((x) => x.id));
  await prisma.nomination.deleteMany({ where: { id: { in: all.filter((x) => x.id === m.item!.id || (x.sheetId && !alive.has(x.sheetId))).map((x) => x.id) } } });
  await audit({ actorId: actor.id, action: "nomination.removed", entityType: "Nomination", entityId: m.item.id, before: { userId: b.userId } });
  return { id: null, sheetId: null };
}

async function loadItem(id: string) {
  const it = await prisma.nomination.findUnique({ where: { id }, include: { list: { include: { period: true } } } });
  if (!it) throw notFound("Không tìm thấy đề xuất");
  return it;
}

/** Cấp 1 lưu dòng BTH / phiếu đề xuất (khi BTH chưa gửi hoặc bị trả lại) */
export async function saveNomination(actor: Actor, id: string, input: unknown) {
  const it = await loadItem(id);
  if (it.list.proposerId !== actor.id) throw forbidden();
  if (!editable(it.list.status) || !listWorkable(it.list.period, it.list.status)) throw invalid("BTH đã gửi BKS hoặc đợt không mở");
  const d = itemSchema.parse(input);
  const data = {
    ...(d.award ? { award: d.award } : {}), ...(d.awardOther !== undefined ? { awardOther: d.awardOther || null } : {}),
    ...(d.priority !== undefined ? { priority: d.priority } : {}), ...(d.form ? { form: d.form } : {}),
  };
  const ut = it.list.unitType as "SITE" | "BLOCK";
  if (d.rank !== undefined) {
    // Sắp lại cả BTH: rút người này ra rồi chèn vào hạng mới, ghi 1..N. Công trình: xếp chung mọi cụm; người ở cụm ĐÃ GỬI giữ nguyên hạng
    const scope = await scopeLists(it.list);
    const all = scope.flatMap((l) => l.items);
    const rk = rankOf(all);
    const order = all.map((x) => x.id).sort((a, b) => rk.get(a)! - rk.get(b)!);
    const locked = new Set(scope.filter((l) => !editable(l.status)).flatMap((l) => l.items.map((x) => x.id)));
    const slots = order.map((_, i) => i).filter((i) => !locked.has(order[i]));
    const moving = order.filter((x) => !locked.has(x) && x !== id);
    const at = slots.findIndex((i) => i + 1 >= d.rank!);
    moving.splice(at < 0 ? moving.length : at, 0, id);
    slots.forEach((slot, k) => { order[slot] = moving[k]; });
    await writeRanks(order);
  }
  if (d.award && d.award !== it.award) {
    const t = (await awardTitles()).find((x) => x.code === d.award);
    if (!t || !t.active) throw invalid("Danh hiệu không tồn tại hoặc đã ẩn");
    const short = !!(await prisma.user.findUnique({ where: { id: it.userId }, select: { tenureShort: true } }))?.tenureShort;
    if (!tenureOk(t, short)) throw invalid(`“${t.name}” ${t.tenure === "FULL" ? "chỉ dành cho CBNV đủ 6 tháng làm việc" : "chỉ dành cho CBNV chưa đủ 6 tháng làm việc"}`);
    const unitName = (ut === "SITE" ? await prisma.site.findUnique({ where: { id: it.list.unitId }, select: { name: true } }) : await prisma.block.findUnique({ where: { id: it.list.unitId }, select: { name: true } }))?.name;
    await prisma.$transaction(async (tx) => {
      await lockLimits(tx, it.list.periodId, ut);
      if (isOtherAward(d.award!)) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`nom-other:${it.list.periodId}:${it.list.proposerId}`}))`;
        const had = await otherPicks(tx, it.list.periodId, it.list.proposerId, it.userId);
        if (had.length) throw invalid(`Mỗi người đánh giá Cấp 1 chỉ đề xuất 1 người cho 1 giải khác — bạn đã chọn ${had.map((x) => x.name).join(", ")}. Đổi giải của người đó trước.`);
      }
      await ensureRoom(tx, { periodId: it.list.periodId, unitType: ut, unitId: it.list.unitId, unitName, proposerId: it.list.proposerId, userId: it.userId, award: d.award!, people: false, skipItemId: id });
      await tx.nomination.update({ where: { id }, data });
    });
  } else await prisma.nomination.update({ where: { id }, data });
  return { ok: true };
}

/** Cấp 1 gửi BTH cho BKS: mỗi người cần nội dung khen thưởng, lý do (mục II) và phiếu KPI đã gửi Cấp 2 */
export async function submitNominationList(actor: Actor, listId: string) {
  const l = await prisma.nominationList.findUnique({ where: { id: listId }, include: { items: true, period: true } });
  if (!l) throw notFound();
  if (l.proposerId !== actor.id) throw forbidden();
  if (!editable(l.status) || !listWorkable(l.period, l.status)) throw invalid("BTH đã gửi hoặc đợt không mở");
  if (!l.items.length) throw invalid("Chưa chọn CBNV nào để đề xuất");
  const us = await prisma.user.findMany({ where: { id: { in: l.items.map((i) => i.userId) } }, select: { id: true, fullName: true, tenureShort: true } });
  const names = new Map(us.map((u) => [u.id, u.fullName]));
  const short = new Set(us.filter((u) => u.tenureShort).map((u) => u.id));
  const bch = await prisma.bchKpiSheet.findMany({ where: { id: { in: l.items.filter((i) => i.sheetType === "BCH" && i.sheetId).map((i) => i.sheetId!) } }, select: { id: true, status: true } });
  const ess = await prisma.essaySheet.findMany({ where: { id: { in: l.items.filter((i) => i.sheetType === "ESSAY" && i.sheetId).map((i) => i.sheetId!) } }, select: { id: true, status: true } });
  const st = new Map([...bch, ...ess].map((x) => [x.id, x.status]));
  const miss: string[] = [];
  const titles = await awardTitles();
  for (const i of l.items) {
    const f = i.form as NominationForm | null;
    const why = [
      ...(!i.award ? ["chọn danh hiệu đề xuất"] : []),
      ...(titles.find((t) => t.code === i.award)?.needsText && !i.awardOther?.trim() ? ["ghi rõ nội dung khen thưởng"] : []),
      ...(i.award && !tenureOk(titles.find((t) => t.code === i.award), short.has(i.userId)) ? [short.has(i.userId) ? "chưa đủ 6 tháng — chọn danh hiệu khác" : "danh hiệu chỉ dành cho CBNV chưa đủ 6 tháng"] : []),
      ...(!f?.reason?.trim() ? ["phiếu đề xuất (mục II)"] : []),
      // Cá nhân Khối Phòng/Ban, CBNV chưa đủ 6 tháng: chỉ cần phiếu đề xuất (không có phiếu KPI)
      ...(i.sheetType === "BCH" && !short.has(i.userId) && (!i.sheetId || !SENT.has(st.get(i.sheetId) as EvalStatus)) ? ["phiếu KPI chưa gửi Cấp 2"] : []),
    ];
    if (why.length) miss.push(`${names.get(i.userId) ?? "—"}: ${why.join(", ")}`);
  }
  if (l.items.some((i) => isOtherAward(i.award))) {
    const had = await otherPicks(prisma, l.periodId, l.proposerId);
    if (had.length > 1) throw invalid(`Mỗi người đánh giá Cấp 1 chỉ đề xuất 1 người cho 1 giải khác — bạn đang chọn ${had.length} người: ${had.map((x) => x.name).join(", ")}. Giữ lại 1 người rồi gửi.`);
  }
  if (miss.length) throw invalid(`Chưa gửi được BTH — ${miss.join(" · ")}`);
  const unitName = (l.unitType === "SITE" ? await prisma.site.findUnique({ where: { id: l.unitId }, select: { name: true } }) : await prisma.block.findUnique({ where: { id: l.unitId }, select: { name: true } }))?.name ?? "Đơn vị";
  const over = await overLimits(l.periodId, l.unitType as "SITE" | "BLOCK", l.unitId, unitName, l.proposerId);
  if (over.length) throw invalid(`Vượt giới hạn BKS đặt — bỏ bớt người / đổi nội dung khen thưởng: ${over.join(" · ")}`);
  if (l.unitType === "SITE") await requirePdf("BTH_SITE", bthRef(l.periodId, l.proposerId), l.periodId);
  // Công trình: gửi = xác nhận thứ tự đang hiện → ghi hạng (BTH chưa từng xếp thì BKS thấy "—")
  if (l.unitType === "SITE") {
    const all = (await scopeLists(l)).flatMap((x) => x.items), rk = rankOf(all);
    if (all.some((x) => x.rank !== rk.get(x.id))) await writeRanks(all.map((x) => x.id).sort((p, q) => rk.get(p)! - rk.get(q)!));
  }
  await moveList(listId, l.status, { status: "SUBMITTED", submittedAt: new Date(), returnReason: null });
  await audit({ actorId: actor.id, action: "nomination.submitted", entityType: "NominationList", entityId: listId, after: { items: l.items.length } });
  return { ok: true };
}

/**
 * Duyệt BTH 2 cấp — ghi ý kiến + điều chỉnh ưu tiên (đổi so với mức trước thì bắt buộc lý do):
 *  - Chờ BKS (SUBMITTED): Cấp 2 ghi vào cột BKS.
 *  - Chờ Lãnh đạo (PENDING_FINAL): Cấp 3 ghi vào cột Lãnh đạo (so với ưu tiên sau BKS).
 */
export async function reviewNomination(actor: Actor, id: string, input: unknown) {
  if (!canReview(actor)) throw forbidden("Chỉ Ban Kiểm soát / Lãnh đạo duyệt BTH đề xuất");
  const it = await loadItem(id);
  assertReviewable(it.list.period);
  const d = reviewSchema.parse(input);
  if (it.list.status === "SUBMITTED") {
    if (!isLevel2(actor)) throw forbidden("BTH đang chờ Ban Kiểm soát (Cấp 2) duyệt");
    const pr = d.priority === undefined ? it.reviewPriority : d.priority;
    const changed = pr !== null && pr !== it.priority;
    const reason = changed ? (d.reason === undefined ? it.reviewReason : d.reason?.trim() || null) : null;
    if (changed && !reason) throw invalid("Điều chỉnh mức độ ưu tiên cần ghi lý do");
    await prisma.nomination.update({ where: { id }, data: { reviewNote: d.note === undefined ? it.reviewNote : d.note, reviewPriority: changed ? pr : null, reviewReason: reason, reviewedById: actor.id, reviewedAt: new Date() } });
    await audit({ actorId: actor.id, action: "nomination.reviewed", entityType: "Nomination", entityId: id, before: { note: it.reviewNote, priority: it.reviewPriority }, after: { note: d.note, priority: changed ? pr : null, reason } });
    return { ok: true };
  }
  if (it.list.status === "PENDING_FINAL") {
    if (!isLevel3(actor)) throw forbidden("BTH đang chờ Ban Lãnh đạo (Cấp 3) chốt");
    const base = it.reviewPriority ?? it.priority;
    const pr = d.priority === undefined ? it.finalPriority : d.priority;
    const changed = pr !== null && pr !== base;
    const reason = changed ? (d.reason === undefined ? it.finalReason : d.reason?.trim() || null) : null;
    if (changed && !reason) throw invalid("Điều chỉnh mức độ ưu tiên cần ghi lý do");
    await prisma.nomination.update({ where: { id }, data: { finalNote: d.note === undefined ? it.finalNote : d.note, finalPriority: changed ? pr : null, finalReason: reason, finalById: actor.id, finalAt: new Date() } });
    await audit({ actorId: actor.id, action: "nomination.finalReviewed", entityType: "Nomination", entityId: id, before: { note: it.finalNote, priority: it.finalPriority }, after: { note: d.note, priority: changed ? pr : null, reason } });
    return { ok: true };
  }
  throw invalid(it.list.status === "FINALIZED" ? "BTH đã được Lãnh đạo chốt" : "BTH chưa gửi hoặc đã trả lại");
}

/** Cấp 2 – BKS chuyển BTH lên Lãnh đạo: mọi người đã có ý kiến BKS */
export async function forwardNominationList(actor: Actor, listId: string) {
  if (!isLevel2(actor)) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) chuyển BTH lên Lãnh đạo");
  const l = await prisma.nominationList.findUnique({ where: { id: listId }, include: { period: true, items: { select: { reviewNote: true } } } });
  if (!l) throw notFound();
  assertReviewable(l.period);
  if (l.status !== "SUBMITTED") throw invalid("BTH không ở bước chờ BKS duyệt");
  const miss = l.items.filter((i) => !i.reviewNote).length;
  if (miss) throw invalid(`Còn ${miss} người chưa có ý kiến BKS — ghi ý kiến rồi mới chuyển Lãnh đạo`);
  await moveList(listId, "SUBMITTED", { status: "PENDING_FINAL", forwardedAt: new Date(), returnReason: null });
  await audit({ actorId: actor.id, action: "nomination.forwarded", entityType: "NominationList", entityId: listId, after: { items: l.items.length } });
  return { ok: true };
}

/**
 * BKS (Cấp 2) / quản trị đợt xoá người đã chọn khỏi BTH (để Cấp 1 đề xuất lại): xoá dòng BTH + phiếu đề xuất + xếp hạng + ý kiến 2 cấp.
 * BTH hết người → xoá luôn BTH; còn người → BTH về "Đang lập" để Cấp 1 gửi lại.
 * Công trình: người có phiếu KPI → xoá cùng phiếu KPI (purgeBchSheets, cả phần kiêm nhiệm); người chưa đủ 6 tháng không có phiếu KPI → chỉ xoá đề xuất.
 */
export async function purgeNominations(actor: Actor, ids: string[], reason: string) {
  if (!canPurgeNominations(actor)) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) hoặc quản trị đợt xoá đề xuất");
  if (!reason.trim()) throw invalid("Cần nhập lý do xoá");
  const found = await prisma.nomination.findMany({ where: { id: { in: ids }, list: { period: periodScope(actor) } }, include: { list: { include: { period: { select: { status: true } } } } } });
  if (!found.length) throw notFound("Không còn đề xuất nào để xoá");
  if (found.some((i) => i.list.period.status === PeriodStatus.PUBLISHED)) throw invalid("Đợt đã công bố — không xoá đề xuất được");
  const live = new Set((await prisma.bchKpiSheet.findMany({ where: { id: { in: found.flatMap((i) => (i.sheetType === "BCH" && i.sheetId ? [i.sheetId] : [])) } }, select: { id: true } })).map((x) => x.id));
  const kpi = found.filter((i) => i.sheetId && live.has(i.sheetId)), items = found.filter((i) => !kpi.includes(i));
  for (const pid of new Set(kpi.map((i) => i.list.periodId))) await purgeBchSheets(actor, pid, [...new Set(kpi.filter((i) => i.list.periodId === pid).map((i) => i.userId))], reason);
  const lists = [...new Set(items.map((i) => i.listId))];
  await prisma.$transaction(async (tx) => {
    await tx.nomination.deleteMany({ where: { id: { in: items.map((i) => i.id) } } });
    for (const lid of lists) {
      const left = await tx.nomination.count({ where: { listId: lid } });
      if (!left) await tx.nominationList.delete({ where: { id: lid } });
      else await tx.nominationList.update({ where: { id: lid }, data: { status: "DRAFT", returnReason: `BKS xoá ${items.filter((i) => i.listId === lid).length} người khỏi BTH: ${reason.trim()}`, forwardedAt: null, finalizedAt: null } });
    }
    for (const i of items) await audit({ actorId: actor.id, action: "nomination.purged", entityType: "Nomination", entityId: i.id, reason: reason.trim(),
      before: { userId: i.userId, listId: i.listId, listStatus: i.list.status, award: i.award, priority: i.priority, rank: i.rank, form: i.form, review: { note: i.reviewNote, priority: i.reviewPriority }, final: { note: i.finalNote, priority: i.finalPriority } } }, tx);
  });
  return { items: found.length, lists: new Set(found.map((i) => i.listId)).size };
}

/** Cấp 3 – Lãnh đạo chốt BTH: người chưa có ý kiến Lãnh đạo = theo ý kiến BKS */
export async function finalizeNominationList(actor: Actor, listId: string) {
  if (!isLevel3(actor)) throw forbidden("Chỉ Ban Lãnh đạo (Cấp 3) chốt BTH");
  const l = await prisma.nominationList.findUnique({ where: { id: listId }, include: { period: true, items: { select: { id: true, finalNote: true, reviewNote: true } } } });
  if (!l) throw notFound();
  assertReviewable(l.period);
  if (l.status !== "PENDING_FINAL") throw invalid("BTH không ở bước chờ Lãnh đạo chốt");
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await moveList(listId, "PENDING_FINAL", { status: "FINALIZED", finalizedAt: now, returnReason: null }, tx);
    for (const i of l.items.filter((x) => !x.finalNote)) await tx.nomination.update({ where: { id: i.id }, data: { finalNote: i.reviewNote, finalById: actor.id, finalAt: now } });
  });
  await audit({ actorId: actor.id, action: "nomination.finalized", entityType: "NominationList", entityId: listId, after: { items: l.items.length } });
  return { ok: true };
}

/** Trả lại (bắt buộc lý do): BKS → Cấp 1 (sửa BTH) · Lãnh đạo → BKS (xem lại ý kiến) */
export async function returnNominationList(actor: Actor, listId: string, reason: string) {
  if (!canReview(actor)) throw forbidden("Chỉ Ban Kiểm soát / Lãnh đạo trả lại BTH đề xuất");
  if (!reason.trim()) throw invalid("Cần ghi lý do trả lại");
  const l = await prisma.nominationList.findUnique({ where: { id: listId }, include: { period: true } });
  if (!l) throw notFound();
  assertReviewable(l.period);
  if (l.status === "SUBMITTED") {
    if (!isLevel2(actor)) throw forbidden("BTH đang chờ Ban Kiểm soát — Lãnh đạo chưa trả lại được");
    await moveList(listId, "SUBMITTED", { status: "RETURNED", returnReason: reason.trim() });
  } else if (l.status === "PENDING_FINAL") {
    if (!isLevel3(actor)) throw forbidden("BTH đang chờ Lãnh đạo chốt");
    await moveList(listId, "PENDING_FINAL", { status: "SUBMITTED", returnReason: `Lãnh đạo trả lại: ${reason.trim()}` });
  } else if (l.status === "FINALIZED") {
    // Mở lại BTH đã chốt nhầm: về bước Lãnh đạo, giữ nguyên ý kiến các cấp
    if (!isLevel3(actor)) throw forbidden("BTH đã chốt — chỉ Ban Lãnh đạo mở lại được");
    await moveList(listId, "FINALIZED", { status: "PENDING_FINAL", finalizedAt: null, returnReason: null });
  } else throw invalid("BTH chưa gửi");
  await audit({ actorId: actor.id, action: "nomination.returned", entityType: "NominationList", entityId: listId, after: { reason, from: l.status } });
  return { ok: true };
}

/** BTH của mọi đơn vị — cả đang lập (Cấp 1 chọn chưa xong) — BKS / Lãnh đạo xem; duyệt khi đã gửi; người xem toàn bộ chỉ xem — có điểm KPI Cấp 1 (Công trình) */
export async function nominationReviewBoard(actor: Actor, unitType: "SITE" | "BLOCK") {
  if (!canReview(actor) && !actor.seesAllResults) return [];
  const lists = await prisma.nominationList.findMany({ where: { unitType, period: periodScope(actor) }, include: { items: { orderBy: { createdAt: "asc" } }, period: { select: { id: true, name: true, isDemo: true, status: true } } }, orderBy: [{ submittedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }] });
  // BTH do chính mình lập (Lãnh đạo / BKS kiêm Cấp 1): đang lập / bị trả lại → chỉ ở khung đề xuất của mình (vai trò Cấp 1);
  // đã gửi BKS → hiện ở bảng duyệt như mọi BTH khác (vai trò Cấp 2 / Cấp 3 — mỗi cấp một chức năng)
  const vis = lists.filter((l) => l.proposerId !== actor.id || isSentList(l.status));
  const uids = vis.flatMap((l) => [l.proposerId, ...l.items.map((i) => i.userId)]);
  const users = new Map((await prisma.user.findMany({ where: { id: { in: uids } }, select: { id: true, fullName: true, titleText: true, tenureShort: true, position: { select: { name: true } }, grade: { select: { code: true } } } })).map((u) => [u.id, u]));
  const units = unitType === "SITE" ? await prisma.site.findMany({ where: { id: { in: vis.map((l) => l.unitId) } }, select: { id: true, name: true } }) : await prisma.block.findMany({ where: { id: { in: vis.map((l) => l.unitId) } }, select: { id: true, name: true } });
  const scores = await level1Scores(vis.flatMap((l) => l.items.filter((i) => i.sheetType === "BCH" && i.sheetId).map((i) => i.sheetId!)));
  // Kiêm nhiệm: người đề xuất = dòng BTH sớm nhất của người đó trong đợt (BKS / Lãnh đạo thấy; Cấp 1 không thấy)
  const firstBy = new Map<string, string>();
  for (const l of [...lists].flatMap((x) => x.items.map((i) => ({ i, l: x }))).sort((a, b) => +a.i.createdAt - +b.i.createdAt)) { const k = `${l.l.periodId}:${l.i.userId}`; if (!firstBy.has(k)) firstBy.set(k, l.l.proposerId); }
  const pnames = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(firstBy.values())] } }, select: { id: true, fullName: true } })).map((u) => [u.id, u.fullName]));
  const lv = new Map<string, Awaited<ReturnType<typeof limitView>>>();
  // 1 lần đọc trần + đã dùng mỗi đợt, rồi tính cho từng Cấp 1 (không đọc lại CSDL theo từng người)
  const viewers = new Map(await Promise.all([...new Set(vis.map((l) => l.periodId))].map(async (pid) => [pid, await limitViewer(pid, unitType)] as const)));
  for (const l of vis) {
    const k = `${l.periodId}|${l.proposerId}`;
    lv.set(k, (lv.get(k) ?? new Map()).set(l.unitId, viewers.get(l.periodId)!(l.unitId, l.proposerId)));
  }
  const { rank, ranked } = bthRanks(lists);
  const pdfs = unitType === "SITE" ? await activeAttachments("BTH_SITE", vis.map((l) => bthRef(l.periodId, l.proposerId))) : null;
  return vis.map((l) => ({
    pdf: pdfs?.get(bthRef(l.periodId, l.proposerId)) ?? null,
    id: l.id, limit: lv.get(`${l.periodId}|${l.proposerId}`)?.get(l.unitId) ?? null, periodId: l.periodId, status: l.status, returnReason: l.returnReason, submittedAt: l.submittedAt, period: l.period.name,
    published: l.period.status === PeriodStatus.PUBLISHED, unit: units.find((x) => x.id === l.unitId)?.name ?? "—", proposer: users.get(l.proposerId)?.fullName ?? "—",
    items: l.items.map((i) => ({ i, r: rank.get(i.id)! })).sort((a, b) => a.r - b.r).map(({ i, r }) => {
      const u = users.get(i.userId);
      const by = firstBy.get(`${l.periodId}:${i.userId}`);
      return { proposedBy: by && by !== l.proposerId ? pnames.get(by) ?? "—" : null, short: !!u?.tenureShort, id: i.id, name: u?.fullName ?? "—", position: u?.titleText || u?.position.name || "", grade: u?.grade.code || "", award: i.award, awardOther: i.awardOther, priority: i.priority, rank: ranked.has(i.id) ? r : null, sheetId: i.sheetId, sheetType: i.sheetType, kpi: i.sheetType === "BCH" && i.sheetId ? scores.get(i.sheetId) ?? null : null, review: { note: i.reviewNote, priority: i.reviewPriority, reason: i.reviewReason }, final: { note: i.finalNote, priority: i.finalPriority, reason: i.finalReason } };
    }),
  }));
}

/** Phiếu đề xuất 1 người: Cấp 1 (người đề xuất) sửa; BKS / Lãnh đạo / người xem toàn bộ xem */
export async function getNomination(actor: Actor, id: string) {
  const it = await loadItem(id);
  const mine = it.list.proposerId === actor.id;
  if (!mine && !canReview(actor) && !actor.seesAllResults) throw forbidden("Bạn không có quyền xem phiếu đề xuất này");
  // Đọc song song (1 lượt chờ CSDL thay vì 5 lượt nối tiếp)
  const [u, unit, peers, kpi] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: it.userId }, select: { fullName: true, titleText: true, tenureShort: true, position: { select: { name: true } }, grade: { select: { code: true } } } }),
    it.list.unitType === "SITE" ? prisma.site.findUnique({ where: { id: it.list.unitId }, select: { name: true } }) : prisma.block.findUnique({ where: { id: it.list.unitId }, select: { name: true } }),
    prisma.nomination.findMany({ where: { listId: it.listId }, orderBy: { createdAt: "asc" }, select: { id: true, userId: true } }).then(async (ps) => {
      const pn = new Map((await prisma.user.findMany({ where: { id: { in: ps.map((x) => x.userId) } }, select: { id: true, fullName: true, titleText: true, position: { select: { name: true } } } })).map((x) => [x.id, x]));
      return ps.map((x) => ({ id: x.id, name: pn.get(x.userId)?.fullName ?? "—", position: pn.get(x.userId)?.titleText || pn.get(x.userId)?.position.name || "" }));
    }),
    it.sheetType === "BCH" && it.sheetId ? level1Scores([it.sheetId]).then((m) => m.get(it.sheetId!) ?? null) : Promise.resolve(null),
  ]);
  return {
    id: it.id, listId: it.listId, listStatus: it.list.status, returnReason: it.list.returnReason, period: { id: it.list.periodId, name: it.list.period.name },
    unitType: it.list.unitType, unit: unit?.name ?? "—",
    person: { name: u.fullName, position: u.titleText || u.position.name, grade: u.grade.code, short: u.tenureShort },
    award: it.award, awardOther: it.awardOther, priority: it.priority, form: formSchema.parse(it.form ?? {}),
    sheetId: it.sheetId, sheetType: it.sheetType, kpi,
    review: { note: it.reviewNote, priority: it.reviewPriority, reason: it.reviewReason },
    canEdit: mine && editable(it.list.status) && listWorkable(it.list.period, it.list.status),
    /** Người khác đang giữ suất giải khác của Cấp 1 này (chỉ người lập BTH thấy) */
    otherBy: mine ? (await otherPicks(prisma, it.list.periodId, it.list.proposerId, it.userId)).map((x) => x.name).join(", ") || null : null,
    peers,
  };
}

/** Việc của tôi: Cấp 1 — BTH bị trả lại · Cấp 2 (BKS) — BTH chờ duyệt · Cấp 3 (Lãnh đạo) — BTH chờ chốt (kể cả BTH mình lập: mỗi cấp một chức năng) */
export async function myNominationTasks(actor: Actor) {
  const or: Prisma.NominationListWhereInput[] = [{ proposerId: actor.id, status: "RETURNED" }];
  if (isLevel2(actor)) or.push({ status: "SUBMITTED" });
  if (isLevel3(actor)) or.push({ status: "PENDING_FINAL" });
  const lists = await prisma.nominationList.findMany({ where: { OR: or, items: { some: {} }, period: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, ...periodScope(actor) } }, select: { id: true, status: true, unitType: true, unitId: true, proposerId: true } });
  const sites = new Map((await prisma.site.findMany({ where: { id: { in: lists.filter((l) => l.unitType === "SITE").map((l) => l.unitId) } }, select: { id: true, name: true } })).map((x) => [x.id, x.name]));
  const blocks = new Map((await prisma.block.findMany({ where: { id: { in: lists.filter((l) => l.unitType === "BLOCK").map((l) => l.unitId) } }, select: { id: true, name: true } })).map((x) => [x.id, x.name]));
  return lists.map((l) => ({ id: l.id, unitType: l.unitType as "SITE" | "BLOCK", status: l.status, returned: l.status === "RETURNED", name: (l.unitType === "SITE" ? sites : blocks).get(l.unitId) ?? "—" }));
}

/** Xoá đề xuất: Ban Kiểm soát (Cấp 2) hoặc quản trị mục Đợt xét */
export const canPurgeNominations = (a: Actor) => isLevel2(a) || canAdmin(a, "dot-xet");
export type PurgeRow = { key: string; ids: string[]; sheet: { periodId: string; userId: string } | null; name: string; position: string; grade: string; short: boolean; unit: string; proposer: string; award: string; /** bước của BTH; SHEET = chỉ còn phiếu KPI */ status: string; hasKpi: boolean; href: string | null };

/** Mọi đề xuất cá nhân của các đợt chưa công bố (mỗi dòng BTH 1 dòng) + phiếu KPI cá nhân không còn dòng đề xuất nào */
export async function purgeRows(actor: Actor): Promise<PurgeRow[]> {
  if (!canPurgeNominations(actor)) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) hoặc quản trị đợt xoá đề xuất");
  const period = { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, ...periodScope(actor) };
  const [lists, sheets, titles] = await Promise.all([
    prisma.nominationList.findMany({ where: { period }, include: { items: true, period: { select: { name: true } } } }),
    prisma.bchKpiSheet.findMany({ where: { period }, select: { id: true, periodId: true, userId: true, siteId: true, assessorId: true, period: { select: { name: true } } } }),
    awardTitles(),
  ]);
  const has = new Set(lists.flatMap((l) => l.items.map((i) => `${l.periodId}:${i.userId}`)));
  const lone = new Map<string, typeof sheets>();
  for (const s of sheets) { const k = `${s.periodId}:${s.userId}`; if (!has.has(k)) lone.set(k, [...(lone.get(k) ?? []), s]); }
  const uids = [...new Set([...lists.flatMap((l) => [l.proposerId, ...l.items.map((i) => i.userId)]), ...[...lone.values()].flat().flatMap((s) => [s.userId, s.assessorId])])];
  const [users, sites, blocks] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: uids } }, select: { id: true, fullName: true, titleText: true, tenureShort: true, position: { select: { name: true } }, grade: { select: { code: true } } } }),
    prisma.site.findMany({ select: { id: true, name: true } }), prisma.block.findMany({ select: { id: true, name: true } }),
  ]);
  const U = new Map(users.map((u) => [u.id, u])), unit = new Map([...sites, ...blocks].map((x) => [x.id, x.name])), live = new Set(sheets.map((s) => s.id));
  const many = new Set([...lists, ...sheets].map((x) => x.periodId)).size > 1;
  const who = (id: string) => { const u = U.get(id); return { name: u?.fullName ?? "Tài khoản đã xoá", position: u?.titleText || u?.position.name || "", grade: u?.grade.code ?? "", short: !!u?.tenureShort }; };
  const place = (id: string | null, p: string) => `${(id && unit.get(id)) || "—"}${many ? ` · ${p}` : ""}`;
  const rows: PurgeRow[] = lists.flatMap((l) => l.items.map((i) => ({ key: i.id, ids: [i.id], sheet: null, ...who(i.userId), unit: place(l.unitId, l.period.name), proposer: who(l.proposerId).name,
    award: i.award ? titles.find((t) => t.code === i.award)?.name ?? i.award : "", status: l.status, hasKpi: !!i.sheetId && live.has(i.sheetId), href: `/de-xuat/${i.id}` })));
  for (const [k, ss] of lone) rows.push({ key: k, ids: [], sheet: { periodId: ss[0].periodId, userId: ss[0].userId }, ...who(ss[0].userId), unit: place(ss[0].siteId, ss[0].period.name), proposer: [...new Set(ss.map((s) => who(s.assessorId).name))].join(", "), award: "", status: "SHEET", hasKpi: true, href: `/kpi-bch/${ss[0].id}` });
  return rows.sort((a, b) => a.proposer.localeCompare(b.proposer, "vi") || a.name.localeCompare(b.name, "vi"));
}
