import { cache } from "react";
import { isSimPeriod, SIM_PREFIX } from "@/lib/demo";
import Decimal from "decimal.js";
import { VoteMode, VoteStatus, VoteTargetType, type Prisma, type VoteCampaign } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { loginId } from "@/lib/email";
import { isLevel2, isLevel3 } from "@/lib/levels";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { assertAdmin, canAdmin, type Actor } from "@/lib/auth";
import { matchesGradePosition } from "./access";

/**
 * Bình chọn phòng/ban/khối của cấp BĐH – BTGĐ.
 *  - Thang điểm, thể lệ, đơn vị, đối tượng bầu: cấu hình theo cuộc bình chọn (khóa khi đã mở).
 *  - Mỗi người đủ điều kiện gửi đúng 1 phiếu, không sửa sau khi gửi.
 *  - Quản trị chỉ thấy số người đã/chưa bầu; điểm & xếp hạng chỉ hiện ở /bks sau khi ĐÓNG bình chọn.
 */

export const VOTE_STATUS: Record<VoteStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Đang cấu hình", cls: "bg-slate-100 text-slate-700" },
  OPEN: { label: "Đang bình chọn", cls: "bg-emerald-100 text-emerald-800" },
  CLOSED: { label: "Đã đóng", cls: "bg-blue-100 text-blue-800" },
};

export const voteConfigSchema = z.object({
  name: z.string().trim().min(3).max(200),
  rules: z.string().trim().max(5000).nullable().optional(),
  /** SCORE: đánh giá theo thang điểm · GRADE: xếp loại Xuất sắc (2) / Tốt (1) / Không đánh giá (0) */
  mode: z.nativeEnum(VoteMode).default(VoteMode.SCORE),
  scoreMin: z.number().min(0).max(100000),
  scoreMax: z.number().min(0).max(100000),
  decimals: z.number().int().min(0).max(2),
  targetTypes: z.array(z.nativeEnum(VoteTargetType)).min(1, "Chọn ít nhất một loại đơn vị được bình chọn"),
  departmentIds: z.array(z.string()).default([]),
  blockIds: z.array(z.string()).default([]),
  requireAll: z.boolean(),
  minTargets: z.number().int().min(1).max(1000),
  excludeOwnUnit: z.boolean(),
  voterGradeIds: z.array(z.string()).default([]),
  voterPositionIds: z.array(z.string()).default([]),
  /** Người bình chọn chỉ định đích danh — chỉ nhận tài khoản đánh giá đang hoạt động */
  voterUserIds: z.array(z.string()).max(500).default([]),
});
export type VoteConfig = z.infer<typeof voteConfigSchema>;

export const ballotSchema = z.object({
  entries: z
    .array(
      z.object({
        targetType: z.nativeEnum(VoteTargetType),
        targetId: z.string().min(1),
        score: z.union([z.number(), z.string()]),
        comment: z.string().trim().max(1000).nullable().optional(),
      }),
    )
    .max(2000),
});

// ───────── Quản trị ─────────

export async function createCampaign(admin: Actor, periodId: string, name?: string) {
  assertAdmin(admin);
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound("Không tìm thấy đợt xét");
  if (await prisma.voteCampaign.findUnique({ where: { periodId } })) throw conflict("Đợt xét này đã có cuộc bình chọn");
  const c = await prisma.voteCampaign.create({
    data: {
      periodId,
      name: name?.trim() || "Bình chọn phòng/ban/khối",
      targetTypes: [VoteTargetType.DEPARTMENT, VoteTargetType.BLOCK],
    },
  });
  await audit({ actorId: admin.id, action: "vote.created", entityType: "VoteCampaign", entityId: c.id, after: { periodId, name: c.name } });
  return c;
}

export async function updateCampaign(admin: Actor, id: string, version: number, cfg: Omit<VoteConfig, "mode" | "voterUserIds"> & { mode?: VoteMode; voterUserIds?: string[] }) {
  const input: VoteConfig = { ...cfg, mode: cfg.mode ?? VoteMode.SCORE, voterUserIds: cfg.voterUserIds ?? [] };
  assertAdmin(admin);
  const c = await prisma.voteCampaign.findUnique({ where: { id } });
  if (!c) throw notFound("Không tìm thấy cuộc bình chọn");
  if (c.status !== VoteStatus.DRAFT) throw invalid("Chỉ sửa cấu hình khi bình chọn đang ở trạng thái cấu hình (chưa mở)");
  // Xếp loại: thang cố định 0 (không đánh giá) – 1 (Tốt) – 2 (Xuất sắc), số nguyên
  if (input.mode === VoteMode.GRADE) Object.assign(input, { scoreMin: 0, scoreMax: 2, decimals: 0 });
  if (input.scoreMax <= input.scoreMin) throw invalid("Điểm tối đa phải lớn hơn điểm tối thiểu");
  const demo = await campaignDemo(c);
  const [d, b, g, ps, us] = await Promise.all([
    prisma.department.count({ where: { id: { in: input.departmentIds } } }),
    prisma.block.count({ where: { id: { in: input.blockIds } } }),
    prisma.grade.count({ where: { id: { in: input.voterGradeIds } } }),
    prisma.position.count({ where: { id: { in: input.voterPositionIds } } }),
    prisma.user.count({ where: { id: { in: [...new Set(input.voterUserIds)] }, ...ACTIVE_ACCOUNT(demo) } }),
  ]);
  const uniq = (x: string[]) => [...new Set(x)];
  const data = {
    ...input,
    rules: input.rules || null,
    targetTypes: uniq(input.targetTypes) as VoteTargetType[],
    departmentIds: uniq(input.departmentIds),
    blockIds: uniq(input.blockIds),
    voterGradeIds: uniq(input.voterGradeIds),
    voterPositionIds: uniq(input.voterPositionIds),
    voterUserIds: uniq(input.voterUserIds),
  };
  if (d !== data.departmentIds.length || b !== data.blockIds.length || g !== data.voterGradeIds.length || ps !== data.voterPositionIds.length)
    throw invalid("Có đơn vị, cấp bậc hoặc chức vụ không tồn tại");
  if (us !== data.voterUserIds.length) throw invalid("Người bình chọn phải là tài khoản đang hoạt động");
  const r = await prisma.voteCampaign.updateMany({ where: { id, version, status: VoteStatus.DRAFT }, data: { ...data, version: { increment: 1 } } });
  if (r.count === 0) throw conflict();
  await audit({ actorId: admin.id, action: "vote.config_saved", entityType: "VoteCampaign", entityId: id, before: pickConfig(c), after: data });
}

function pickConfig(c: VoteCampaign) {
  const { name, rules, mode, scoreMin, scoreMax, decimals, targetTypes, departmentIds, blockIds, requireAll, minTargets, excludeOwnUnit, voterGradeIds, voterPositionIds, voterUserIds } = c;
  return { name, rules, mode, scoreMin: scoreMin.toString(), scoreMax: scoreMax.toString(), decimals, targetTypes, departmentIds, blockIds, requireAll, minTargets, excludeOwnUnit, voterGradeIds, voterPositionIds, voterUserIds };
}

/** Chỉ TÀI KHOẢN ĐÁNH GIÁ (đăng nhập được) mới bình chọn — CBNV được đánh giá không có tài khoản không bao giờ là người bầu */
export const ACTIVE_ACCOUNT = (demo: boolean): Prisma.UserWhereInput => ({ active: true, deletedAt: null, isDemo: demo });
/** Cấp bậc Ban Điều hành: mã 2A–2D (Ban GĐ điều hành, GĐ dự án, QLDA, Chỉ huy trưởng…) hoặc tên nhóm có "Ban Điều hành" */
export const BDH_GRADE: Prisma.GradeWhereInput = { OR: [{ code: { in: ["2A", "2B", "2C", "2D"] } }, { name: { contains: "Ban Điều hành", mode: "insensitive" } }] };
/**
 * Dòng dưới họ tên ở góc phải: Ban Điều hành → CHỨC VỤ (vd "Giám đốc Dự án"); người không giữ vai trò nào → chức vụ thay cho "CBNV".
 * null = giữ tên vai trò (BKS, Ban Lãnh đạo, quản trị, Cấp 1 không thuộc Ban Điều hành).
 */
export async function displayPosition(actor: Actor): Promise<string | null> {
  if (actor.isOwner || isLevel2(actor) || isLevel3(actor)) return null;
  const u = await prisma.user.findUnique({ where: { id: actor.id }, select: { titleText: true, position: { select: { name: true } } } });
  const title = u?.titleText?.trim() || u?.position.name || null;
  if (![...actor.roles].some((r) => r !== "EMPLOYEE")) return title;
  return (await prisma.user.count({ where: { id: actor.id, grade: BDH_GRADE } })) ? title : null;
}
/** Danh sách chọn người bình chọn: Ban Điều hành thuộc công trình (gồm cả CBNV chưa đủ 6 tháng) — không bắt buộc tài khoản đánh giá */
export const SITE_EXEC = (demo: boolean): Prisma.UserWhereInput => ({
  AND: [ACTIVE_ACCOUNT(demo), { grade: BDH_GRADE },
    { OR: [{ siteId: { not: null } }, { projects: { some: {} } }, { location: { type: "CLUSTER" } }, { department: { name: { contains: "Ban chỉ huy", mode: "insensitive" } } }] }],
});

/** Thêm đích danh 1 CBNV bất kỳ đang hoạt động vào danh sách bình chọn (phát sinh theo yêu cầu) — làm được cả khi đang bình chọn (không huỷ phiếu đã gửi). Chỉ mở quyền bình chọn, không đổi diện đánh giá / người chấm của người đó. */
export async function addVoter(admin: Actor, id: string, userId: string) {
  assertAdmin(admin);
  const c = await prisma.voteCampaign.findUnique({ where: { id } });
  if (!c) throw notFound("Không tìm thấy cuộc bình chọn");
  if (c.status === VoteStatus.CLOSED) throw invalid("Bình chọn đã đóng — mở lại trước khi thêm người");
  if (c.voterUserIds.includes(userId)) throw invalid("Người này đã có trong danh sách bình chọn");
  const u = await prisma.user.findFirst({ where: { id: userId, ...ACTIVE_ACCOUNT(await campaignDemo(c)) }, select: { fullName: true } });
  if (!u) throw invalid("Người bình chọn phải là tài khoản đang hoạt động");
  const r = await prisma.voteCampaign.updateMany({ where: { id, version: c.version, status: c.status }, data: { voterUserIds: { push: userId }, version: { increment: 1 } } });
  if (!r.count) throw conflict();
  await audit({ actorId: admin.id, action: "vote.voter_added", entityType: "VoteCampaign", entityId: id, after: { userId, name: u.fullName, status: c.status } });
}

/** Điều kiện người bầu: chỉ định đích danh, hoặc (cấu hình cũ) cấp bậc / chức vụ — luôn phải là tài khoản đánh giá */
export function voterWhere(c: Pick<VoteCampaign, "voterGradeIds" | "voterPositionIds" | "voterUserIds">, demo = false): Prisma.UserWhereInput {
  return { ...ACTIVE_ACCOUNT(demo), OR: [{ id: { in: c.voterUserIds } }, { evaluator: true, gradeId: { in: c.voterGradeIds } }, { evaluator: true, positionId: { in: c.voterPositionIds } }] };
}

/** Người dùng có thuộc đối tượng bình chọn của cuộc này */
function isVoter(c: Pick<VoteCampaign, "voterGradeIds" | "voterPositionIds" | "voterUserIds">, u: { id: string; evaluator: boolean; deletedAt: Date | null; active: boolean; gradeId: string; positionId: string }) {
  if (!u.active || u.deletedAt) return false;
  return c.voterUserIds.includes(u.id) || (u.evaluator && matchesGradePosition({ gradeIds: c.voterGradeIds, positionIds: c.voterPositionIds }, u));
}

/** Đợt của cuộc bình chọn là mô phỏng? (người bầu / đơn vị phải cùng loại dữ liệu) */
export async function campaignDemo(c: Pick<VoteCampaign, "periodId">) {
  const p = await prisma.period.findUnique({ where: { id: c.periodId }, select: { isDemo: true, code: true } });
  return p ? isSimPeriod(p) : false;
}

/** Danh sách đơn vị được bình chọn theo cấu hình */
export async function campaignTargets(c: Pick<VoteCampaign, "targetTypes" | "departmentIds" | "blockIds" | "periodId">) {
  const demo = await campaignDemo(c);
  const [depts, blocks] = await Promise.all([
    c.targetTypes.includes(VoteTargetType.DEPARTMENT)
      ? prisma.department.findMany({
          where: { active: true, isDirect: false, isDemo: demo, ...(c.departmentIds.length ? { id: { in: c.departmentIds } } : {}) },
          include: { block: true },
          orderBy: [{ block: { name: "asc" } }, { name: "asc" }],
        })
      : [],
    c.targetTypes.includes(VoteTargetType.BLOCK)
      ? prisma.block.findMany({ where: { active: true, isDemo: demo, ...(c.blockIds.length ? { id: { in: c.blockIds } } : {}) }, orderBy: { name: "asc" } })
      : [],
  ]);
  return [
    ...blocks.map((b) => ({ targetType: VoteTargetType.BLOCK, targetId: b.id, code: b.code, name: b.name, group: null as string | null, blockId: b.id })),
    ...depts.map((d) => ({ targetType: VoteTargetType.DEPARTMENT, targetId: d.id, code: d.code, name: d.name, group: d.block.name as string | null, blockId: d.blockId })),
  ];
}
export type VoteTarget = Awaited<ReturnType<typeof campaignTargets>>[number];

export async function campaignAction(admin: Actor, id: string, action: "open" | "close" | "reopen" | "draft", reason?: string) {
  assertAdmin(admin);
  return prisma.$transaction(async (tx) => {
    const c = await tx.voteCampaign.findUnique({ where: { id }, include: { _count: { select: { ballots: true } } } });
    if (!c) throw notFound("Không tìm thấy cuộc bình chọn");
    if (action !== "close" && c.periodId && (await tx.period.findUnique({ where: { id: c.periodId }, select: { status: true } }))?.status === "PUBLISHED") throw invalid("Đợt đã công bố — không mở / điều chỉnh bình chọn được (sẽ làm đổi kết quả đã công bố)");
    let data: Prisma.VoteCampaignUpdateManyMutationInput;
    if (action === "open") {
      if (c.status !== VoteStatus.DRAFT) throw invalid("Chỉ mở được bình chọn đang cấu hình");
      if (new Decimal(c.scoreMax.toString()).lte(c.scoreMin.toString())) throw invalid("Thang điểm chưa hợp lệ");
      const voters = await tx.user.count({ where: voterWhere(c, await campaignDemo(c)) });
      if (!voters) throw invalid("Chưa có người bình chọn — chọn đích danh tài khoản được bình chọn");
      const targets = await campaignTargets(c);
      if (!targets.length) throw invalid("Chưa có đơn vị nào để bình chọn");
      if (c.mode === VoteMode.GRADE && targets.length < 2) throw invalid("Xếp loại cần ít nhất 2 đơn vị (1 Xuất sắc + 1 Tốt)");
      if (c.mode !== VoteMode.GRADE && !c.requireAll && c.minTargets > targets.length) throw invalid(`Số đơn vị tối thiểu (${c.minTargets}) lớn hơn số đơn vị được bình chọn (${targets.length})`);
      data = { status: VoteStatus.OPEN, openedAt: new Date(), closedAt: null };
    } else if (action === "close") {
      if (c.status !== VoteStatus.OPEN) throw invalid("Bình chọn không ở trạng thái đang mở");
      data = { status: VoteStatus.CLOSED, closedAt: new Date() };
    } else if (action === "reopen") {
      if (c.status !== VoteStatus.CLOSED) throw invalid("Chỉ mở lại được bình chọn đã đóng");
      if (!reason?.trim()) throw invalid("Cần nêu lý do mở lại");
      data = { status: VoteStatus.OPEN, closedAt: null };
    } else {
      // Điều chỉnh: đưa về cấu hình (từ Đang mở hoặc Đã đóng). Đã có phiếu → phải nêu lý do, phiếu cũ bị hủy để bình chọn lại theo cấu hình mới
      if (c.status === VoteStatus.DRAFT) throw invalid("Bình chọn đang ở trạng thái cấu hình");
      if (c._count.ballots > 0) {
        if (!reason?.trim()) throw invalid(`Đã có ${c._count.ballots} phiếu — cần nêu lý do điều chỉnh (phiếu cũ sẽ bị hủy)`);
        await tx.voteBallot.deleteMany({ where: { campaignId: id } });
      }
      data = { status: VoteStatus.DRAFT, openedAt: null, closedAt: null };
    }
    const r = await tx.voteCampaign.updateMany({ where: { id, version: c.version }, data: { ...data, version: { increment: 1 } } });
    if (r.count === 0) throw conflict();
    await audit({ actorId: admin.id, action: `vote.${action}`, entityType: "VoteCampaign", entityId: id, before: { status: c.status, ballots: c._count.ballots }, after: { status: data.status, ...(action === "draft" ? { ballots: 0 } : {}) }, reason: reason ?? null }, tx);
  });
}

/** Xóa cuộc bình chọn (mọi trạng thái) cùng toàn bộ phiếu — bắt buộc nêu lý do, ghi nhật ký. Sau khi xóa có thể Tạo bình chọn mới cho đợt. */
export async function deleteCampaign(admin: Actor, id: string, reason: string) {
  assertAdmin(admin);
  if (!reason.trim()) throw invalid("Cần nêu lý do xóa bình chọn");
  return prisma.$transaction(async (tx) => {
    const c = await tx.voteCampaign.findUnique({ where: { id }, include: { _count: { select: { ballots: true } } } });
    if (!c) throw notFound("Không tìm thấy cuộc bình chọn");
    await tx.voteCampaign.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "vote.deleted", entityType: "VoteCampaign", entityId: id, before: { name: c.name, periodId: c.periodId, status: c.status, ballots: c._count.ballots }, after: null, reason }, tx);
  });
}

/** Tiến độ tham gia — KHÔNG chứa điểm (quản trị được xem) */
export async function participation(campaignId: string) {
  const c = await prisma.voteCampaign.findUnique({ where: { id: campaignId } });
  if (!c) throw notFound("Không tìm thấy cuộc bình chọn");
  const [eligible, ballots] = await Promise.all([
    prisma.user.findMany({
      where: voterWhere(c, await campaignDemo(c)),
      select: { id: true, code: true, email: true, fullName: true, titleText: true, department: { select: { name: true } }, grade: { select: { code: true } }, position: { select: { name: true } } },
      orderBy: { code: "asc" },
      take: 2000,
    }),
    prisma.voteBallot.findMany({ where: { campaignId }, select: { voterId: true, submittedAt: true, snapshot: true } }),
  ]);
  const voted = new Map(ballots.map((b) => [b.voterId, b.submittedAt]));
  const rows = eligible.map((u) => ({
    id: u.id, code: u.email ? loginId(u.email) : null, fullName: u.fullName, department: u.department.name, grade: u.grade.code, position: u.titleText || u.position.name,
    submittedAt: voted.get(u.id) ?? null,
  }));
  // Người đã bầu nhưng nay không còn đủ điều kiện (đổi cấp bậc...) vẫn được tính phiếu
  const extra = ballots.filter((b) => !eligible.some((u) => u.id === b.voterId)).length;
  return { eligible: rows.length, voted: ballots.length, extraVoters: extra, rows };
}

// ───────── Người bình chọn ─────────

async function voterProfile(userId: string) {
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, code: true, fullName: true, active: true, isDemo: true, evaluator: true, deletedAt: true, gradeId: true, positionId: true, departmentId: true,
      grade: { select: { code: true } }, position: { select: { name: true } }, department: { select: { name: true, blockId: true } } },
  });
}

const isOwnUnit = (t: Pick<VoteTarget, "targetType" | "targetId">, u: { departmentId: string; department: { blockId: string } }) =>
  (t.targetType === VoteTargetType.DEPARTMENT && t.targetId === u.departmentId) || (t.targetType === VoteTargetType.BLOCK && t.targetId === u.department.blockId);

/** Các cuộc bình chọn ĐANG MỞ mà người dùng đủ điều kiện, kèm trạng thái đã gửi */
/** Mọi cuộc bình chọn có tên người dùng — 1 lần truy vấn / request (dùng chung cho chuông thông báo, menu, trang Bình chọn) */
const myCampaigns = cache(async (actorId: string) => {
  const u = await voterProfile(actorId);
  if (!u.active || u.deletedAt) return [];
  return prisma.voteCampaign.findMany({
    where: { period: u.isDemo ? { isDemo: true, code: { startsWith: SIM_PREFIX } } : { NOT: { isDemo: true, code: { startsWith: SIM_PREFIX } } }, OR: [{ voterUserIds: { has: u.id } }, ...(u.evaluator ? [{ voterGradeIds: { has: u.gradeId } }, { voterPositionIds: { has: u.positionId } }] : [])] },
    select: { id: true, name: true, status: true, openedAt: true, createdAt: true, period: { select: { name: true, status: true } }, ballots: { where: { voterId: actorId }, select: { submittedAt: true } } },
    orderBy: { createdAt: "desc" },
  });
});

/** Cuộc bình chọn đang mở có tên mình (mới mở trước) */
export async function myVotes(actor: Actor) {
  return (await myCampaigns(actor.id)).filter((c) => c.status === VoteStatus.OPEN)
    .sort((a, b) => +(b.openedAt ?? 0) - +(a.openedAt ?? 0))
    .map((c) => ({ id: c.id, name: c.name, period: c.period.name, submittedAt: c.ballots[0]?.submittedAt ?? null }));
}

/** Mọi cuộc bình chọn có tên mình (kể cả chưa mở / đã đóng) — trang Bình chọn báo đúng trạng thái */
export async function myVoteList(actor: Actor) {
  return (await myCampaigns(actor.id)).filter((c) => c.period.status !== "PUBLISHED" || c.status !== VoteStatus.DRAFT)
    .map((c) => ({ id: c.id, name: c.name, period: c.period.name, status: c.status, submittedAt: c.ballots[0]?.submittedAt ?? null }));
}

/** Dữ liệu mẫu phiếu cho người bầu */
export async function ballotForm(actor: Actor, campaignId: string) {
  const c = await prisma.voteCampaign.findUnique({ where: { id: campaignId }, include: { period: { select: { name: true } } } });
  if (!c || c.status === VoteStatus.DRAFT) throw notFound("Không tìm thấy cuộc bình chọn");
  const u = await voterProfile(actor.id);
  if (u.isDemo !== (await campaignDemo(c)) || !isVoter(c, u))
    throw forbidden("Bạn không thuộc đối tượng bình chọn của cuộc này");
  const ballot = await prisma.voteBallot.findUnique({ where: { campaignId_voterId: { campaignId, voterId: actor.id } }, include: { entries: true } });
  const targets = (await campaignTargets(c)).map((t) => ({ ...t, own: isOwnUnit(t, u) }));
  return {
    campaign: {
      id: c.id, name: c.name, period: c.period.name, status: c.status, rules: c.rules, mode: c.mode,
      scoreMin: c.scoreMin.toString(), scoreMax: c.scoreMax.toString(), decimals: c.decimals,
      requireAll: c.requireAll, minTargets: c.minTargets, excludeOwnUnit: c.excludeOwnUnit,
    },
    targets: targets.filter((t) => !(c.excludeOwnUnit && t.own)),
    // Người bầu được xem lại phiếu của chính mình
    ballot: ballot && {
      submittedAt: ballot.submittedAt,
      entries: ballot.entries.map((e) => ({ targetType: e.targetType, targetId: e.targetId, score: e.score.toString(), comment: e.comment })),
    },
  };
}

export async function submitBallot(actor: Actor, campaignId: string, input: z.infer<typeof ballotSchema>) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.voteCampaign.findUnique({ where: { id: campaignId } });
    if (!c || c.status === VoteStatus.DRAFT) throw notFound("Không tìm thấy cuộc bình chọn");
    if (c.status !== VoteStatus.OPEN) throw invalid("Bình chọn đã đóng");
    if (c.periodId && (await tx.period.findUnique({ where: { id: c.periodId }, select: { paused: true } }))?.paused) throw invalid("Đợt xét đang tạm dừng — chưa gửi được phiếu bình chọn");
    const u = await voterProfile(actor.id);
    if (u.isDemo !== (await campaignDemo(c)) || !isVoter(c, u))
      throw forbidden("Bạn không thuộc đối tượng bình chọn của cuộc này");
    if (await tx.voteBallot.findUnique({ where: { campaignId_voterId: { campaignId, voterId: actor.id } } }))
      throw conflict("Bạn đã gửi phiếu bình chọn — mỗi người chỉ bình chọn một lần");

    const targets = (await campaignTargets(c)).filter((t) => !(c.excludeOwnUnit && isOwnUnit(t, u)));
    const key = (t: { targetType: VoteTargetType; targetId: string }) => `${t.targetType}:${t.targetId}`;
    const allowed = new Map(targets.map((t) => [key(t), t]));
    const min = new Decimal(c.scoreMin.toString());
    const max = new Decimal(c.scoreMax.toString());
    const seen = new Set<string>();
    const errors: string[] = [];
    const rows: { targetType: VoteTargetType; targetId: string; score: string; comment: string | null }[] = [];
    for (const e of input.entries) {
      const t = allowed.get(key(e));
      if (!t) {
        errors.push(c.excludeOwnUnit && isOwnUnit(e, u) ? "Không được bình chọn đơn vị của chính mình" : "Đơn vị không thuộc danh sách bình chọn");
        continue;
      }
      if (seen.has(key(e))) { errors.push(`${t.name}: bị nhập trùng`); continue; }
      seen.add(key(e));
      let d: Decimal;
      try { d = new Decimal(String(e.score).trim().replace(",", ".")); } catch { errors.push(`${t.name}: điểm không phải số`); continue; }
      if (!d.isFinite()) { errors.push(`${t.name}: điểm không phải số`); continue; }
      if (d.lt(min) || d.gt(max)) { errors.push(`${t.name}: điểm phải từ ${min} đến ${max}`); continue; }
      if (d.decimalPlaces() > c.decimals) { errors.push(`${t.name}: tối đa ${c.decimals} chữ số thập phân`); continue; }
      rows.push({ targetType: e.targetType, targetId: e.targetId, score: d.toFixed(2), comment: e.comment || null });
    }
    if (c.mode === VoteMode.GRADE) {
      // Xếp loại: mỗi người chọn đúng 1 đơn vị Xuất sắc và 1 đơn vị Tốt (khác nhau); đơn vị khác không đánh giá
      const xs = rows.filter((r) => Number(r.score) === 2).length, tot = rows.filter((r) => Number(r.score) === 1).length;
      if (xs !== 1) errors.push(xs ? "Chỉ chọn 1 đơn vị Xuất sắc" : "Chưa chọn đơn vị Xuất sắc");
      if (tot !== 1) errors.push(tot ? "Chỉ chọn 1 đơn vị Tốt" : "Chưa chọn đơn vị Tốt");
      for (let i = rows.length - 1; i >= 0; i--) if (Number(rows[i].score) === 0) rows.splice(i, 1); // chỉ lưu 2 lựa chọn
    } else if (c.requireAll) {
      const missing = targets.filter((t) => !seen.has(key(t)));
      if (missing.length) errors.push(`Chưa chấm: ${missing.map((m) => m.name).join(", ")}`);
    } else if (rows.length < c.minTargets) errors.push(`Cần chấm tối thiểu ${c.minTargets} đơn vị`);
    if (errors.length) throw invalid("Phiếu bình chọn chưa hợp lệ", errors);

    const ballot = await tx.voteBallot.create({
      data: {
        campaignId, voterId: actor.id,
        snapshot: { code: u.code, fullName: u.fullName, grade: u.grade.code, position: u.position.name, department: u.department.name },
        entries: { create: rows },
      },
    });
    // Nhật ký: ghi nhận đã bầu, không ghi lựa chọn: chỉ Ban Lãnh đạo và quản trị xem được từng phiếu (ballotDetails)
    await audit({ actorId: actor.id, action: "vote.ballot_submitted", entityType: "VoteCampaign", entityId: campaignId, after: { ballotId: ballot.id, entries: rows.length } }, tx);
    return { ballotId: ballot.id, submittedAt: ballot.submittedAt };
  });
}

// ───────── Kết quả & xếp hạng (chỉ /bks, sau khi đóng) ─────────

export type RankRow = { targetType: VoteTargetType; targetId: string; name: string; group: string | null; votes: number; avg: string | null; min: string | null; max: string | null; rank: number | null };

/** Xếp hạng theo điểm trung bình giảm dần; bằng điểm thì đồng hạng (1, 2, 2, 4). Đơn vị chưa có phiếu: không xếp hạng. */
export function rankTargets(targets: Omit<RankRow, "votes" | "avg" | "min" | "max" | "rank">[], scores: Map<string, Decimal[]>): RankRow[] {
  const rows = targets.map((t) => {
    const s = scores.get(`${t.targetType}:${t.targetId}`) ?? [];
    const avg = s.length ? Decimal.sum(...s).div(s.length).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : null;
    return {
      ...t, votes: s.length, avg, min: s.length ? Decimal.min(...s) : null, max: s.length ? Decimal.max(...s) : null,
    };
  });
  const out: RankRow[] = [];
  for (const type of [VoteTargetType.BLOCK, VoteTargetType.DEPARTMENT]) {
    const list = rows.filter((r) => r.targetType === type).sort((a, b) => {
      if (a.avg && b.avg) return b.avg.cmp(a.avg) || b.votes - a.votes || a.name.localeCompare(b.name, "vi");
      if (a.avg) return -1;
      if (b.avg) return 1;
      return a.name.localeCompare(b.name, "vi");
    });
    list.forEach((r, i) => {
      const prev = out[out.length - 1];
      const rank = !r.avg ? null : i > 0 && prev?.avg && prev.avg === r.avg.toFixed(2) ? prev.rank : i + 1;
      out.push({ targetType: r.targetType, targetId: r.targetId, name: r.name, group: r.group, votes: r.votes,
        avg: r.avg?.toFixed(2) ?? null, min: r.min?.toFixed(2) ?? null, max: r.max?.toFixed(2) ?? null, rank });
    });
  }
  return out;
}

export async function voteResults(actor: Actor, campaignId: string) {
  if (!actor.seesAllResults) throw forbidden("Kết quả bình chọn dành cho BKS, Ban Lãnh đạo, HĐQT và người xem báo cáo");
  const c = await prisma.voteCampaign.findUnique({ where: { id: campaignId } });
  if (!c) throw notFound("Không tìm thấy cuộc bình chọn");
  // Xếp loại (Xuất sắc / Tốt): BKS / Lãnh đạo xem số phiếu tạm tính khi đang bình chọn; thang điểm: chỉ sau khi đóng
  if (c.status === VoteStatus.DRAFT || (c.status !== VoteStatus.CLOSED && c.mode !== VoteMode.GRADE)) throw forbidden("Kết quả chỉ công bố sau khi đóng bình chọn");
  const entries = await prisma.voteEntry.findMany({ where: { ballot: { campaignId } }, select: { targetType: true, targetId: true, score: true } });
  const scores = new Map<string, Decimal[]>();
  for (const e of entries) {
    const k = `${e.targetType}:${e.targetId}`;
    if (!scores.has(k)) scores.set(k, []);
    scores.get(k)!.push(new Decimal(e.score.toString()));
  }
  const targets = await campaignTargets(c);
  // Đơn vị đã có phiếu nhưng nay ngừng hoạt động vẫn phải hiện
  const known = new Set(targets.map((t) => `${t.targetType}:${t.targetId}`));
  const orphanIds = [...scores.keys()].filter((k) => !known.has(k));
  const extra: Omit<RankRow, "votes" | "avg" | "min" | "max" | "rank">[] = [];
  if (orphanIds.length) {
    const ids = (t: string) => orphanIds.filter((k) => k.startsWith(t + ":")).map((k) => k.slice(t.length + 1));
    const [ds, bs] = await Promise.all([
      prisma.department.findMany({ where: { id: { in: ids("DEPARTMENT") } }, include: { block: true } }),
      prisma.block.findMany({ where: { id: { in: ids("BLOCK") } } }),
    ]);
    ds.forEach((d) => extra.push({ targetType: VoteTargetType.DEPARTMENT, targetId: d.id, name: d.name, group: d.block.name }));
    bs.forEach((b) => extra.push({ targetType: VoteTargetType.BLOCK, targetId: b.id, name: b.name, group: null }));
  }
  const ballots = await prisma.voteBallot.count({ where: { campaignId } });
  // Xếp loại: số phiếu Xuất sắc / Tốt và tỷ lệ (Xuất sắc + Tốt) ÷ tổng phiếu
  const grade = (k: string) => { const s = scores.get(k) ?? []; const xs = s.filter((x) => x.eq(2)).length, tot = s.filter((x) => x.eq(1)).length; return { xs, tot, ratio: ballots ? Math.round(Math.min(1, (xs + tot) / ballots) * 10000) / 10000 : null }; };
  const rows = rankTargets([...targets, ...extra], scores).map((r) => ({ ...r, ...(c.mode === VoteMode.GRADE ? grade(`${r.targetType}:${r.targetId}`) : {}) }));
  return { campaign: { id: c.id, name: c.name, mode: c.mode, status: c.status, closedAt: c.closedAt, scoreMin: c.scoreMin.toString(), scoreMax: c.scoreMax.toString() }, ballots, rows };
}

/**
 * Bảng tổng hợp bình chọn xếp loại của đợt (Giải Tập thể Khối Phòng/Ban năm 2026): số phiếu Xuất sắc / Tốt từng Khối,
 * không quy đổi điểm — Lãnh đạo chốt. Đang bình chọn: số tạm tính. null = đợt chưa mở bình chọn xếp loại.
 */
export async function blockVoteTally(periodId: string) {
  const c = await prisma.voteCampaign.findUnique({ where: { periodId } });
  if (!c || c.mode !== VoteMode.GRADE || c.status === VoteStatus.DRAFT) return null;
  const [ballots, voters, groups, targets] = await Promise.all([
    prisma.voteBallot.count({ where: { campaignId: c.id } }),
    prisma.user.count({ where: voterWhere(c, await campaignDemo(c)) }),
    prisma.voteEntry.groupBy({ by: ["targetType", "targetId", "score"], where: { ballot: { campaignId: c.id } }, _count: true }),
    campaignTargets(c),
  ]);
  const cnt = new Map<string, { xs: number; tot: number }>();
  for (const g of groups) {
    const k = `${g.targetType}:${g.targetId}`, v = cnt.get(k) ?? { xs: 0, tot: 0 };
    if (Number(g.score) === 2) v.xs += g._count; else if (Number(g.score) === 1) v.tot += g._count;
    cnt.set(k, v);
  }
  const rows = targets.map((t) => ({ id: t.targetId, type: t.targetType, name: t.name, code: t.code, ...(cnt.get(`${t.targetType}:${t.targetId}`) ?? { xs: 0, tot: 0 }) }))
    .map((x) => ({ ...x, total: x.xs + x.tot }))
    .sort((a, b) => b.xs - a.xs || b.tot - a.tot || a.name.localeCompare(b.name, "vi"));
  return { campaignId: c.id, name: c.name, status: c.status as "OPEN" | "CLOSED", ballots, voters, rows, xs: rows.reduce((t, x) => t + x.xs, 0), tot: rows.reduce((t, x) => t + x.tot, 0) };
}

/** Ai xem được từng người đã bầu cho đơn vị nào: Ban Lãnh đạo (Cấp 3), chủ hệ thống và quản trị mục Bình chọn. BKS, HĐQT, người khác chỉ thấy số phiếu */
export const canSeeBallots = (a: Actor) => isLevel3(a) || canAdmin(a, "binh-chon");
/** Chi tiết phiếu bình chọn xếp loại: từng người chọn Xuất sắc / Tốt cho đơn vị nào. null = không có quyền hoặc đợt không có bình chọn xếp loại */
export async function ballotDetails(actor: Actor, periodId: string) {
  if (!canSeeBallots(actor)) return null;
  const c = await prisma.voteCampaign.findUnique({ where: { periodId } });
  if (!c || c.mode !== VoteMode.GRADE || c.status === VoteStatus.DRAFT || (await campaignDemo(c)) !== !!actor.isDemo) return null;
  const ballots = await prisma.voteBallot.findMany({ where: { campaignId: c.id }, select: { id: true, voterId: true, submittedAt: true, snapshot: true, entries: { select: { targetType: true, targetId: true, score: true, comment: true } } } });
  const ids = (t: VoteTargetType) => [...new Set(ballots.flatMap((b) => b.entries.filter((e) => e.targetType === t).map((e) => e.targetId)))];
  const [ds, bs, us] = await Promise.all([
    prisma.department.findMany({ where: { id: { in: ids(VoteTargetType.DEPARTMENT) } }, select: { id: true, name: true } }),
    prisma.block.findMany({ where: { id: { in: ids(VoteTargetType.BLOCK) } }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { id: { in: ballots.map((b) => b.voterId) } }, select: { id: true, titleText: true, position: { select: { name: true } } } }),
  ]);
  const unit = new Map([...ds, ...bs].map((x) => [x.id, x.name])), title = new Map(us.map((u) => [u.id, u.titleText || u.position.name]));
  return ballots.map((b) => {
    const snap = b.snapshot as { fullName?: string; position?: string } | null;
    const at = (lv: number) => { const e = b.entries.find((x) => Number(x.score) === lv); return e ? { id: e.targetId, name: unit.get(e.targetId) ?? "Đơn vị đã xoá", comment: e.comment } : null; };
    return { id: b.id, name: snap?.fullName ?? "—", title: title.get(b.voterId) ?? snap?.position ?? "", submittedAt: b.submittedAt, xs: at(2), tot: at(1) };
  }).sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

/**
 * Số phiếu bình chọn (kiểu xếp loại, đã đóng) theo Khối của đợt — cho Tiêu chí 3 phiếu KPI Khối:
 * Xuất sắc, Tốt, tổng phiếu = số người tham gia bình chọn. null = đợt không có bình chọn xếp loại đã đóng.
 */
export async function blockVoteCounts(periodId: string, db: Pick<Prisma.TransactionClient, "voteCampaign" | "voteBallot" | "voteEntry"> = prisma) {
  const c = await db.voteCampaign.findUnique({ where: { periodId } });
  if (!c || c.mode !== VoteMode.GRADE || c.status !== VoteStatus.CLOSED) return null;
  const total = await db.voteBallot.count({ where: { campaignId: c.id } });
  const rows = await db.voteEntry.groupBy({ by: ["targetId", "score"], where: { ballot: { campaignId: c.id }, targetType: VoteTargetType.BLOCK }, _count: true });
  const out = new Map<string, { xs: number; tot: number; total: number }>();
  for (const r of rows) {
    const v = out.get(r.targetId) ?? { xs: 0, tot: 0, total };
    if (Number(r.score) === 2) v.xs += r._count; else if (Number(r.score) === 1) v.tot += r._count;
    out.set(r.targetId, v);
  }
  return { get: (blockId: string) => out.get(blockId) ?? { xs: 0, tot: 0, total } };
}
