import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { forbidden, invalid } from "@/lib/errors";
import { assertAdmin, resetBksPolicyCache, type Actor } from "@/lib/auth";

/** Các màn hình mở theo cấp bậc / chức vụ */
export const POLICY_KEYS = { BKS: "BKS", TOAN_CONG_TY: "TOAN_CONG_TY" } as const;
export type PolicyKey = (typeof POLICY_KEYS)[keyof typeof POLICY_KEYS];

export const policyInputSchema = z.object({
  gradeIds: z.array(z.string()).max(500).default([]),
  positionIds: z.array(z.string()).max(500).default([]),
  reason: z.string().trim().max(500).optional(),
});

export async function getPolicy(key: PolicyKey) {
  const p = await prisma.accessPolicy.findUnique({ where: { key } });
  return { gradeIds: p?.gradeIds ?? [], positionIds: p?.positionIds ?? [], updatedAt: p?.updatedAt ?? null };
}

/** Khớp nếu cấp bậc HOẶC chức vụ của người dùng nằm trong danh sách. Danh sách rỗng = không ai. */
export function matchesGradePosition(
  rule: { gradeIds: string[]; positionIds: string[] },
  u: { gradeId: string; positionId: string },
) {
  return rule.gradeIds.includes(u.gradeId) || rule.positionIds.includes(u.positionId);
}

/** Người dùng có được mở màn hình theo chính sách không (đọc cấp bậc/chức vụ hiện hành từ CSDL) */
export async function canOpen(actor: Pick<Actor, "id">, key: PolicyKey) {
  const [p, u] = await Promise.all([
    prisma.accessPolicy.findUnique({ where: { key } }),
    prisma.user.findUnique({ where: { id: actor.id }, select: { gradeId: true, positionId: true, active: true, roles: { select: { role: true } } } }),
  ]);
  if (!u || !u.active) return false;
  if (u.roles.some((r) => r.role === Role.BOARD)) return true; // HĐQT luôn mở được
  if (!p) return false;
  return matchesGradePosition(p, u);
}

export async function assertCanOpen(actor: Pick<Actor, "id">, key: PolicyKey) {
  if (!(await canOpen(actor, key))) throw forbidden("Màn hình chỉ mở cho cấp bậc / chức vụ được phân quyền");
}

export async function savePolicy(admin: Actor, key: PolicyKey, input: z.infer<typeof policyInputSchema>) {
  assertAdmin(admin);
  const [grades, positions] = await Promise.all([
    prisma.grade.count({ where: { id: { in: input.gradeIds } } }),
    prisma.position.count({ where: { id: { in: input.positionIds } } }),
  ]);
  const gradeIds = [...new Set(input.gradeIds)];
  const positionIds = [...new Set(input.positionIds)];
  if (grades !== gradeIds.length || positions !== positionIds.length) throw invalid("Cấp bậc hoặc chức vụ không tồn tại");
  const before = await prisma.accessPolicy.findUnique({ where: { key } });
  resetBksPolicyCache();
  await prisma.accessPolicy.upsert({
    where: { key },
    create: { key, gradeIds, positionIds, updatedById: admin.id },
    update: { gradeIds, positionIds, updatedById: admin.id },
  });
  await audit({
    actorId: admin.id,
    action: "access_policy.saved",
    entityType: "AccessPolicy",
    entityId: key,
    before: before ? { gradeIds: before.gradeIds, positionIds: before.positionIds } : null,
    after: { gradeIds, positionIds },
    reason: input.reason ?? null,
  });
}

/** Quy trình mới: chỉ BKS (theo phân quyền xem BKS), HĐQT và chủ hệ thống được xem Tổng quan / Báo cáo / màn hình tổng */
export async function canSeeOverview(actor: Pick<Actor, "id" | "isOwner"> & { roles?: Set<Role> }) {
  if (actor.isOwner || actor.roles?.has(Role.INSPECTOR) || actor.roles?.has(Role.BOARD)) return true; // Cấp 2 – BKS, HĐQT
  return canOpen(actor, POLICY_KEYS.BKS);
}

/** Trang mặc định của người không xem tổng quan: đại diện → Đề xuất & đánh giá; người có phiếu KPI → danh sách phiếu */
export async function homeFor(actor: Pick<Actor, "id" | "isOwner">) {
  if (await canSeeOverview(actor)) return "/tong-quan";
  if (await prisma.unitRep.count({ where: { userId: actor.id } })) return "/de-xuat";
  if (await prisma.bchKpiSheet.count({ where: { OR: [{ assessorId: actor.id }, { reviewerId: actor.id }, { approverId: actor.id }] } })) return "/kpi-bch";
  if (await prisma.siteKpiSheet.count({ where: { OR: [{ preparerId: actor.id }, { checkerId: actor.id }, { finalizerId: actor.id }] } })) return "/kpi-cum";
  return "/huong-dan";
}
